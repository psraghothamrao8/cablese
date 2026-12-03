import { describe, it, expect } from 'vitest';
import { encodeBits, decode, normalise, groups } from './base32.ts';
import { isErr, isErrOf } from './errors.ts';

describe('Crockford base-32 (FR18, FR19)', () => {
  it('alphabet has no I, L, O, U', () => {
    // every 5-bit value renders to a Crockford symbol; none is I, L, O or U
    for (let v = 0; v < 32; v++) {
      const bits = [0, 0, 0, 0, 0].map((_, i) => (v >> (4 - i)) & 1);
      const s = encodeBits(bits) as string;
      expect('ILOU'.includes(s)).toBe(false);
    }
  });

  it('multi-symbol rendering, no separators', () => {
    expect(encodeBits([0, 0, 0, 0, 0, 1, 0, 1, 0, 0])).toBe('0M');
  });

  it('groups of 5', () => {
    expect(groups('A3F7QK2M9P')).toEqual(['A3F7Q', 'K2M9P']);
    expect(groups('A3F7QK')).toEqual(['A3F7Q', 'K']);
  });

  it('normalisation: case, spaces, dashes, O->0, I/L->1', () => {
    expect(normalise('a3f7q')).toBe('A3F7Q');
    expect(normalise('a3 f7-q')).toBe('A3F7Q');
    expect(normalise('OIL')).toBe('011');
    expect(normalise('o1l')).toBe('011');
  });

  it('decoding accepts mangled input', () => {
    const bits = [0, 1, 1, 1, 1, 1, 0, 1, 0, 0]; // 'FM'
    const d = decode('f m');
    expect(isErr(d)).toBe(false);
    if (!isErr(d)) expect(d).toEqual(bits);
    const d2 = decode('F-M');
    if (!isErr(d2)) expect(d2).toEqual(bits);
  });

  it('rejects other characters with the offending index (FR19)', () => {
    const e = decode('A3#7Q');
    expect(isErrOf(e, 'bad_symbol')).toBe(true);
    if (isErr(e)) expect(e.at).toBe(2);
    const e2 = decode('A3 7Q?');
    expect(isErrOf(e2, 'bad_symbol')).toBe(true);
    if (isErr(e2)) expect(e2.at).toBe(5);
  });

  it('rejects a bit count that is not a multiple of 5', () => {
    expect(isErr(encodeBits([1, 0, 1]))).toBe(true);
  });

  it('round trip over known vectors', () => {
    for (const s of ['0', '0M', 'A3F7Q', 'ZZZZZ']) {
      const bits = decode(s);
      if (isErr(bits)) throw new Error(`decode failed for ${s}`);
      expect(encodeBits(bits)).toBe(s);
    }
  });
});
