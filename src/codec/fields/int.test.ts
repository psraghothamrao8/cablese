import { describe, it, expect } from 'vitest';
import { BitWriter, BitReader } from '../bits.ts';
import { isErr, isErrOf } from '../errors.ts';
import { encodeInt, decodeInt, intWidth, type IntSpec } from './int.ts';

describe('int codec (FR7)', () => {
  it('step defaults to 1 and the width formula holds', () => {
    const spec: IntSpec = { min: 0, max: 7 };
    expect(intWidth(spec)).toBe(3);
    expect(intWidth({ min: 0, max: 8 })).toBe(4);
    expect(intWidth({ min: 10, max: 20, step: 5 })).toBe(2);
    expect(intWidth({ min: 0, max: 15, step: 5 })).toBe(2);
  });

  it('step index mapping round trip', () => {
    const spec: IntSpec = { min: 10, max: 25, step: 5 };
    for (const v of [10, 15, 20, 25]) {
      const w = new BitWriter();
      expect(encodeInt(spec, v, w)).toBeNull();
      const d = decodeInt(spec, new BitReader(w.bits()));
      expect(isErr(d)).toBe(false);
      if (!isErr(d)) expect(d.value).toBe(v);
    }
  });

  it('rejects out-of-range and off-grid values', () => {
    const spec: IntSpec = { min: 10, max: 25, step: 5 };
    for (const v of [5, 30, 12, 10.5]) {
      const w = new BitWriter();
      expect(isErrOf(encodeInt(spec, v, w), 'value')).toBe(true);
      expect(w.length).toBe(0);
    }
  });

  it('decoded index beyond the representable count is a parse error', () => {
    // min 0, max 5, step 5: 2 values, width 1. An index of 1 is valid (5);
    // use a spec where the top bit pattern is unused: 0..2, width 2, index 3 invalid
    const spec: IntSpec = { min: 0, max: 2 };
    const w = new BitWriter();
    w.write(3, 2);
    const e = decodeInt(spec, new BitReader(w.bits()));
    expect(isErrOf(e, 'parse')).toBe(true);
  });
});
