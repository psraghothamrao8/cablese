import fc from 'fast-check';
import { describe, it, expect } from 'vitest';
import { BitWriter, BitReader } from '../bits.ts';
import { isErr } from '../errors.ts';
import { encodeInt, decodeInt, intWidth } from './int.ts';

/** FR7 property: random values within [min, max] on the step grid round trip. */
describe('P-int round trip', () => {
  it('values on the step grid round trip', () => {
    const specArb = fc
      .record({
        min: fc.integer({ min: -1000, max: 1000 }),
        span: fc.integer({ min: 0, max: 500 }),
        step: fc.oneof(fc.constant(1), fc.integer({ min: 2, max: 25 })),
      })
      .map((s) => ({ ...s, max: s.min + s.span }));

    fc.assert(
      fc.property(specArb, (spec) => {
        const count = Math.floor((spec.max - spec.min) / spec.step) + 1;
        const width = intWidth(spec);
        if (width > 32) return true; // out of codec range, codebook won't allow
        for (let k = 0; k < count; k++) {
          const v = spec.min + k * spec.step;
          const w = new BitWriter();
          if (isErr(encodeInt(spec, v, w))) return false;
          if (w.length !== width) return false;
          const d = decodeInt(spec, new BitReader(w.bits()));
          if (isErr(d) || d.value !== v) return false;
        }
        return true;
      })
    );
    expect(true).toBe(true);
  });
});
