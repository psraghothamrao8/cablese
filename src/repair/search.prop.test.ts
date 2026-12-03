import fc from 'fast-check';
import { describe, it } from 'vitest';
import { ALPHABET, encodeBits, decode as base32Decode } from '../codec/base32.ts';
import { pack, unpack } from '../codec/envelope.ts';
import { encodeEnum, decodeEnum } from '../codec/fields/enum.ts';
import { encodeInt, decodeInt } from '../codec/fields/int.ts';
import { BitWriter, BitReader } from '../codec/bits.ts';
import { isErr } from '../codec/errors.ts';
import { generateCandidates, repairSearch, toRepair, type TryParse } from './search.ts';

/**
 * Property tests P5 / P5b / candidate-count bound.
 *
 * Valid codegrams are built with the real codec: a fixed template with
 * an enum (4 bits) and an int (6 bits) field, so the envelope is
 * 4 + 5 + 4 + 6 + 16 = 35 bits = 7 symbols with no padding.
 */

interface Msg {
  version: number;
  templateId: number;
  enumIndex: number;
  int: number;
}

const enumSpec = { n: 16 };
const intSpec = { min: 0, max: 63 };

const msgArb = fc.record({
  version: fc.integer({ min: 0, max: 15 }),
  templateId: fc.integer({ min: 0, max: 31 }),
  enumIndex: fc.integer({ min: 0, max: 15 }),
  int: fc.integer({ min: 0, max: 63 }),
});

function writeFields(m: Msg) {
  return (w: BitWriter) => {
    const e = encodeEnum(enumSpec, m.enumIndex, w);
    if (e) return e;
    return encodeInt(intSpec, m.int, w);
  };
}

function readFields(r: BitReader) {
  const d1 = decodeEnum(enumSpec, r);
  if (isErr(d1)) return d1;
  const d2 = decodeInt(intSpec, r);
  if (isErr(d2)) return d2;
  return { enumIndex: d1.value, int: d2.value };
}

/** Build the compact codegram for a valid message. */
function codegram(m: Msg): string {
  const p = pack(m.version, m.templateId, writeFields(m));
  if (isErr(p)) throw new Error('pack failed: ' + p.detail);
  const s = encodeBits(p.bits);
  if (isErr(s)) throw new Error('encodeBits failed');
  return s;
}

/** The direct decode path: symbols -> bits -> unpack. `null` means failure. */
function decodeMsg(symbols: string): Msg | null {
  const bits = base32Decode(symbols);
  if (isErr(bits)) return null;
  const u = unpack<{ enumIndex: number; int: number }>(bits, readFields);
  if (isErr(u)) return null;
  return { version: u.version, templateId: u.templateId, enumIndex: u.value.enumIndex, int: u.value.int };
}

function makeTryParse(): TryParse<Msg> {
  return (syms) => {
    const msg = decodeMsg(syms.join(''));
    return msg === null ? { ok: false } : { ok: true, message: msg };
  };
}

/** A different alphabet symbol than the one at `pos`. */
function otherSymbol(s: string, pos: number): string {
  return ALPHABET[(ALPHABET.indexOf(s[pos]) + 1) % 32];
}

describe('repair property tests', () => {
  it('P5: every single-character mutation fails CRC/parse or decodes to the identical message', () => {
    fc.assert(
      fc.property(msgArb, (m) => {
        const orig = codegram(m);
        const n = orig.length;

        // sanity: the original decodes
        if (decodeMsg(orig) === null) return false;

        // substitutions: must fail outright
        for (let i = 0; i < n; i++) {
          const sub = orig.slice(0, i) + otherSymbol(orig, i) + orig.slice(i + 1);
          if (sub === orig) return false;
          if (decodeMsg(sub) !== null) return false; // silent misread
        }

        // deletions: must fail outright
        for (let i = 0; i < n; i++) {
          const del = orig.slice(0, i) + orig.slice(i + 1);
          if (decodeMsg(del) !== null) return false;
        }

        // insertions: fail, or decode to the identical message
        for (let i = 0; i <= n; i++) {
          const ins = orig.slice(0, i) + 'X' + orig.slice(i);
          const r = decodeMsg(ins);
          if (r !== null && JSON.stringify(r) !== JSON.stringify(m)) return false;
        }

        // adjacent transpositions (equal pairs are a no-op): must fail
        for (let i = 0; i + 1 < n; i++) {
          if (orig[i] === orig[i + 1]) continue;
          const tr = orig.slice(0, i) + orig[i + 1] + orig[i] + orig.slice(i + 2);
          if (tr === orig) return false;
          if (decodeMsg(tr) !== null) return false;
        }

        return true;
      }),
      { numRuns: 100 }
    );
  });

  it('P5b: a substitution mutation whose repair is unique restores the original message', () => {
    fc.assert(
      fc.property(msgArb, fc.nat(1000), (m, seed) => {
        const orig = codegram(m);
        const p = seed % orig.length;
        const newSym = ALPHABET[(ALPHABET.indexOf(orig[p]) + 1 + (seed % 30)) % 32];
        const mutated = orig.slice(0, p) + newSym + orig.slice(p + 1);

        // precondition: the mutation broke the direct decode
        if (decodeMsg(mutated) !== null) return false;

        const candidates = repairSearch(mutated, makeTryParse());

        // the restoring candidate is always present
        const restorer = candidates.find((c) => c.symbols === orig);
        if (restorer === undefined) return false;

        // when the repair is unique, it must be the restorer and name
        // the mutation (index, from = garbled symbol, to = correct one)
        if (candidates.length === 1) {
          if (candidates[0].symbols !== orig) return false;
          if (candidates[0].index !== p) return false;
          if (candidates[0].from !== newSym) return false;
          if (candidates[0].to !== orig[p]) return false;
          if (candidates[0].kind !== 'substitution') return false;
          const repair = toRepair(candidates[0]);
          if (JSON.stringify(repair.message) !== JSON.stringify(m)) return false;
        }

        return true;
      }),
      { numRuns: 200 }
    );
  });

  it('FR1/FR6: candidate count is bounded by n*32 + n', () => {
    fc.assert(
      fc.property(
        fc.array(fc.constantFrom(...[...ALPHABET]), { minLength: 0, maxLength: 20 }),
        (chars) => {
          const input = chars.join('');
          const n = input.length;
          const cs = generateCandidates(input);
          if (cs.length > n * 32 + n) return false;
          // every candidate differs from the input by at most one edit
          for (const c of cs) {
            if (c.symbols === input) return false;
            if (c.symbols.length !== n) return false;
          }
          return true;
        }
      ),
      { numRuns: 300 }
    );
  });
});
