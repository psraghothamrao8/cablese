import fc from 'fast-check';
import { describe, it, expect } from 'vitest';
import { BitWriter, BitReader } from '../bits.ts';
import { isErr } from '../errors.ts';
import { encodePosition, decodePosition } from './position.ts';

const LAT_MAX_INDEX = 2 ** 21 - 1;
const LON_MAX_INDEX = 2 ** 22 - 1;
const LAT_STEP = 180 / LAT_MAX_INDEX;
const LON_STEP = 360 / LON_MAX_INDEX;

/** FR9 property: decode error <= one quantisation step; encode(decode) is a fixed point. */
describe('P-position quantisation', () => {
  it('random lat/lon round trips within one step and is a fixed point', () => {
    fc.assert(
      fc.property(
        fc.double({ min: -90, max: 90, noNaN: true }),
        fc.double({ min: -180, max: 180, noNaN: true }),
        (lat, lon) => {
          const w = new BitWriter();
          if (isErr(encodePosition({ lat, lon }, w))) return false;
          if (w.length !== 43) return false;
          const d = decodePosition(new BitReader(w.bits()));
          if (isErr(d)) return false;
          if (Math.abs(d.value.lat - lat) > LAT_STEP / 2 + 1e-9) return false;
          if (Math.abs(d.value.lon - lon) > LON_STEP / 2 + 1e-9) return false;
          const w2 = new BitWriter();
          if (isErr(encodePosition(d.value, w2))) return false;
          return w2.bits().every((b, i) => b === w.bits()[i]);
        }
      )
    );
    expect(true).toBe(true);
  });
});
