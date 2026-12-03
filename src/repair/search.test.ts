import { describe, it, expect } from 'vitest';
import { ALPHABET } from '../codec/base32.ts';
import {
  generateCandidates,
  MIN_SYMBOLS,
  repairSearch,
  toRepair,
  type RawCandidate,
  type ParseOutcome,
} from './search.ts';

/** 10-symbol fixture, all symbols distinct, all in the Crockford alphabet. */
const FIXTURE = '01234ABCDE';

function alphaIndex(ch: string): number {
  const i = ALPHABET.indexOf(ch);
  expect(i).toBeGreaterThanOrEqual(0);
  return i;
}

function substitutions(cs: RawCandidate[]): RawCandidate[] {
  return cs.filter((c) => c.kind === 'substitution');
}

function transpositions(cs: RawCandidate[]): RawCandidate[] {
  return cs.filter((c) => c.kind === 'transposition');
}

describe('candidate generation', () => {
  it('generates a substitution candidate with position, from and to', () => {
    const cs = generateCandidates(FIXTURE);
    const hit = cs.find(
      (c) => c.kind === 'substitution' && c.index === 3 && c.to === 'X'
    );
    expect(hit).toBeDefined();
    expect(hit!.from).toBe('3');
    expect(hit!.symbols).toBe('012X4ABCDE');
  });

  it('enumerates substitutions in position order, then symbol ascending (FR6)', () => {
    const cs = substitutions(generateCandidates(FIXTURE));
    expect(cs.length).toBe(FIXTURE.length * 31);
    for (let i = 1; i < cs.length; i++) {
      const prev = cs[i - 1];
      const cur = cs[i];
      const prevKey = prev.index * 32 + alphaIndex(prev.to);
      const curKey = cur.index * 32 + alphaIndex(cur.to);
      expect(curKey).toBeGreaterThan(prevKey);
    }
    expect(cs[0].index).toBe(0);
    expect(cs[0].to).toBe('1'); // first alphabet symbol after '0'
    expect(cs[0].symbols).toBe('11234ABCDE');
  });

  it('generates transposition candidates for adjacent distinct pairs', () => {
    const cs = generateCandidates(FIXTURE);
    const ts = transpositions(cs);
    expect(ts.length).toBe(9); // all adjacent pairs distinct
    expect(ts[0].index).toBe(0);
    expect(ts[0].from).toBe('01');
    expect(ts[0].to).toBe('10');
    expect(ts[0].symbols).toBe('10234ABCDE');
    // transpositions come after every substitution, positions ascending
    const firstSub = substitutions(cs)[0];
    expect(cs.indexOf(firstSub)).toBe(0);
    for (let i = 1; i < ts.length; i++) {
      expect(ts[i].index).toBeGreaterThan(ts[i - 1].index);
    }
  });

  it('skips transposition of equal adjacent symbols (FR7)', () => {
    const input = '011234ABCD'; // pair (1,2) is '11'
    const ts = transpositions(generateCandidates(input));
    expect(ts.some((c) => c.index === 1)).toBe(false);
    expect(ts.length).toBe(8); // the other 8 adjacent pairs
  });

  it('deduplicates: every candidate string is unique and differs from the input (FR7)', () => {
    for (const input of [FIXTURE, 'AAAAAAAAAA', 'AABBAABBCC']) {
      const cs = generateCandidates(input);
      const strings = new Set(cs.map((c) => c.symbols));
      expect(strings.size).toBe(cs.length);
      expect(cs.some((c) => c.symbols === input)).toBe(false);
    }
  });

  it('produces no candidates for inputs shorter than the minimum codegram (FR1, FR9)', () => {
    expect(generateCandidates('')).toEqual([]);
    expect(generateCandidates('ABC')).toEqual([]);
    expect(generateCandidates('ABCD')).toEqual([]);
    expect(MIN_SYMBOLS).toBe(5);
    expect(generateCandidates('ABCDE').length).toBeGreaterThan(0);
  });
});


// --- Task 2 & 3 tests ---

type Msg = { key: string };

/** Stub tryParse: accepts only the given symbol strings. */
function stubParse(accept: Set<string>): (symbols: string[]) => ParseOutcome<Msg> {
  return (syms: string[]) => {
    const s = syms.join('');
    return accept.has(s) ? { ok: true, message: { key: s } } : { ok: false };
  };
}

describe('repairSearch – validity filtering (task 2)', () => {
  it('keeps only candidates that pass tryParse', () => {
    // 10-symbol input whose only single-char mutation that maps to a
    // known string is replacing index 0 '0' with 'A' -> 'A1234ABCDE'.
    const input = '01234ABCDE';
    const repaired = 'A1234ABCDE';
    const tryParse = stubParse(new Set([repaired]));
    const result = repairSearch(input, tryParse);
    expect(result.length).toBe(1);
    expect(result[0].index).toBe(0);
    expect(result[0].from).toBe('0');
    expect(result[0].to).toBe('A');
    expect(result[0].kind).toBe('substitution');
    expect(result[0].message).toEqual({ key: repaired });
  });

  it('returns empty when no candidate passes', () => {
    const input = '01234ABCDE';
    const result = repairSearch(input, () => ({ ok: false }));
    expect(result).toEqual([]);
  });

  it('preserves generation order across multiple passing candidates', () => {
    // Accept two specific candidates and check they come back in
    // substitution-order (position/symbol ascending).
    const input = '01234ABCDE';
    const a = '11234ABCDE'; // index 0, to '1' (first sub candidate)
    const b = '21234ABCDE'; // index 0, to '2'
    const tryParse = stubParse(new Set([a, b]));
    const result = repairSearch(input, tryParse);
    expect(result.length).toBe(2);
    expect(result[0].symbols).toBe(a);
    expect(result[1].symbols).toBe(b);
  });

  it('never throws for empty or non-alphabet input (FR9)', () => {
    expect(() => repairSearch('', () => ({ ok: true, message: { key: 'x' } }))).not.toThrow();
    expect(() => repairSearch('😀😀😀😀😀', () => ({ ok: true, message: { key: 'x' } }))).not.toThrow();
    expect(() => repairSearch('ABC', () => ({ ok: true, message: { key: 'x' } }))).not.toThrow();
  });

  it('never throws even if tryParse throws (FR9)', () => {
    const input = '01234ABCDE';
    const throwing: (syms: string[]) => ParseOutcome<Msg> = () => { throw new Error('bang'); };
    expect(() => repairSearch(input, throwing)).not.toThrow();
    expect(repairSearch(input, throwing)).toEqual([]);
  });
});

describe('outcome classification + toRepair (task 3)', () => {
  it('toRepair strips the symbols field', () => {
    const input = '01234ABCDE';
    const repaired = 'A1234ABCDE';
    const tryParse = stubParse(new Set([repaired]));
    const candidates = repairSearch(input, tryParse);
    const r = toRepair(candidates[0]);
    expect('symbols' in r).toBe(false);
    expect(r).toEqual({ index: 0, from: '0', to: 'A', kind: 'substitution', message: { key: repaired } });
  });

  it('zero candidates -> empty list (FR5)', () => {
    const result = repairSearch('01234ABCDE', () => ({ ok: false }));
    expect(result).toHaveLength(0);
  });

  it('one candidate (FR3)', () => {
    const input = '01234ABCDE';
    const repaired = 'A1234ABCDE';
    const tryParse = stubParse(new Set([repaired]));
    const result = repairSearch(input, tryParse);
    expect(result).toHaveLength(1);
    expect(toRepair(result[0]).kind).toBe('substitution');
  });

  it('>1 candidates -> all listed in order (FR4)', () => {
    const input = '01234ABCDE';
    const a = '11234ABCDE';
    const b = '21234ABCDE';
    const c = '31234ABCDE';
    const tryParse = stubParse(new Set([a, b, c]));
    const result = repairSearch(input, tryParse);
    expect(result.length).toBeGreaterThanOrEqual(3);
    expect(result.map((r) => r.symbols).slice(0, 3)).toEqual([a, b, c]);
  });

  it('no exception for non-symbol strings (FR9)', () => {
    const r = repairSearch('!!!!!!!!!!!!', () => ({ ok: true, message: { key: 'x' } }));
    expect(Array.isArray(r)).toBe(true);
  });
});
