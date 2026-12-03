import fc from 'fast-check';
import { describe, it, expect } from 'vitest';
import { BitWriter, BitReader } from '../bits.ts';
import { isErr } from '../errors.ts';
import { encodeCounts, decodeCounts } from './counts.ts';

const countValueArb = fc
  .integer({ min: 0, max: 15 })
  .chain((max) =>
    fc.record({
      max: fc.constant(max),
      n: fc.integer({ min: 1, max: 5 }),
      present: fc.array(fc.boolean()),
    })
  );

/** FR6 property: random present/count sets round trip. */
describe('P-counts round trip', () => {
  it('round trips for random n, max and selections', () => {
    fc.assert(
      fc.property(
        countValueArb,
        fc.array(fc.integer({ min: 0, max: 15 }), { maxLength: 5 }),
        (spec, seeds) => {
          const present = Array.from(
            { length: spec.n },
            (_, i) => spec.present[i % Math.max(1, spec.present.length)] ?? false
          );
          const counts = present.map(
            (p, i) => (p ? Math.min(seeds[i % Math.max(1, seeds.length)] ?? 0, spec.max) : 0)
          );
          const w = new BitWriter();
          if (isErr(encodeCounts({ n: spec.n, max: spec.max }, { present, counts }, w))) return false;
          const d = decodeCounts({ n: spec.n, max: spec.max }, new BitReader(w.bits()));
          if (isErr(d)) return false;
          return (
            d.value.present.every((p, i) => p === present[i]) &&
            d.value.counts.every((c, i) => c === (present[i] ? counts[i] : 0))
          );
        }
      )
    );
    expect(true).toBe(true);
  });
});
