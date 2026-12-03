import fc from 'fast-check';
import { describe, it, expect } from 'vitest';
import { BitWriter, BitReader } from './bits.ts';
import { isErr } from './errors.ts';

/** P1: random widths 1..32 and values within width round trip. */
describe('P1 bit round trip', () => {
  it('write then read with the same widths returns the original values', () => {
    const widthArb = fc.integer({ min: 1, max: 32 });
    const entryArb = widthArb.chain((width) =>
      fc.record({
        width: fc.constant(width),
        value: fc.integer({ min: 0, max: width === 32 ? 0x7fffffff : (1 << width) - 1 }),
      })
    );
    const entriesArb = fc.array(entryArb, { minLength: 1, maxLength: 50 });

    fc.assert(
      fc.property(entriesArb, (entries) => {
        const w = new BitWriter();
        for (const e of entries) {
          if (isErr(w.write(e.value, e.width))) return false;
        }
        const r = new BitReader(w.bits());
        for (const e of entries) {
          const v = r.read(e.width);
          if (isErr(v) || v !== e.value) return false;
        }
        return r.remaining === 0;
      })
    );
  });

  it('bits() is MSB-first concatenation of each value', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 7 }),
        fc.integer({ min: 0, max: 1 }),
        (a, b) => {
          const w = new BitWriter();
          w.write(a, 3);
          w.write(b, 1);
          const bits = w.bits();
          const expected = [a >> 2, (a >> 1) & 1, a & 1, b];
          return bits.every((x, i) => x === expected[i]);
        }
      )
    );
    expect(true).toBe(true);
  });
});
