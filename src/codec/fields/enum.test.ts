import { describe, it, expect } from 'vitest';
import { BitWriter, BitReader } from '../bits.ts';
import { isErr, isErrOf } from '../errors.ts';
import { encodeEnum, decodeEnum, enumWidth } from './enum.ts';

describe('enum codec (FR4)', () => {
  it('width is ceil(log2(n))', () => {
    expect(enumWidth(1)).toBe(0);
    expect(enumWidth(2)).toBe(1);
    expect(enumWidth(3)).toBe(2);
    expect(enumWidth(5)).toBe(3);
    expect(enumWidth(32)).toBe(5);
  });

  it('index round trip', () => {
    for (const n of [1, 2, 3, 5, 8, 32]) {
      for (let i = 0; i < n; i++) {
        const w = new BitWriter();
        expect(encodeEnum({ n }, i, w)).toBeNull();
        const d = decodeEnum({ n }, new BitReader(w.bits()));
        expect(isErr(d)).toBe(false);
        if (!isErr(d)) {
          expect(d.value).toBe(i);
          expect(d.bits).toBe(enumWidth(n));
        }
      }
    }
  });

  it('decoded index >= n is a parse error', () => {
    // n = 3, width 2: indices 0..2 valid, 3 is out of range
    const w = new BitWriter();
    w.write(3, 2);
    const e = decodeEnum({ n: 3 }, new BitReader(w.bits()));
    expect(isErrOf(e, 'parse')).toBe(true);
  });

  it('encode rejects out-of-range indices', () => {
    const w = new BitWriter();
    expect(isErrOf(encodeEnum({ n: 3 }, 3, w), 'value')).toBe(true);
    expect(w.length).toBe(0);
  });
});
