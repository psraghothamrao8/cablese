import fc from 'fast-check';
import { describe, it, expect } from 'vitest';
import { BitWriter, BitReader } from '../bits.ts';
import { isErr } from '../errors.ts';
import { encodeFlags, decodeFlags } from './flags.ts';

/** FR5 property: every selection of n flags round trips in n bits. */
describe('P-flags round trip', () => {
  it('random selections round trip', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 16 }),
        fc.array(fc.boolean()),
        (n, seedBits) => {
          const sel = Array.from({ length: n }, (_, i) => seedBits[i % Math.max(1, seedBits.length)] ?? false);
          const w = new BitWriter();
          if (isErr(encodeFlags({ n }, sel, w))) return false;
          if (w.length !== n) return false;
          const d = decodeFlags({ n }, new BitReader(w.bits()));
          if (isErr(d)) return false;
          return d.value.every((b, i) => b === sel[i]);
        }
      )
    );
    expect(true).toBe(true);
  });
});
