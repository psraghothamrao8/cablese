import fc from 'fast-check';
import { describe, it } from 'vitest';
import { BitWriter, BitReader } from '../bits.ts';
import { isErr } from '../errors.ts';
import { encodeEnum, decodeEnum, enumWidth } from './enum.ts';/** FR4 property: for n in 1..32 and all indices, write/read round trips. */
describe('P-enum round trip', () => {
  it('every index of every n in 1..32 round trips', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 32 }), (n) => {
        for (let i = 0; i < n; i++) {
          const w = new BitWriter();
          if (isErr(encodeEnum({ n }, i, w))) return false;
          const d = decodeEnum({ n }, new BitReader(w.bits()));
          if (isErr(d) || d.value !== i || d.bits !== enumWidth(n)) return false;
        }
        return true;
      })
    );
  });
});
