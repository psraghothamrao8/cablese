import fc from 'fast-check';
import { describe, it, expect } from 'vitest';
import { BitWriter, BitReader } from '../bits.ts';
import { isErr } from '../errors.ts';
import { encodeTime, decodeTime } from './time.ts';

/** FR8 property: every (day, quarter-hour) pair round trips in 10 bits. */
describe('P-time round trip', () => {
  it('all valid pairs round trip', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 7 }),
        fc.integer({ min: 0, max: 95 }),
        (day, qh) => {
          const value = { day, minutes: qh * 15 };
          const w = new BitWriter();
          if (isErr(encodeTime(value, w))) return false;
          if (w.length !== 10) return false;
          const d = decodeTime(new BitReader(w.bits()));
          if (isErr(d)) return false;
          return d.value.day === day && d.value.minutes === qh * 15 && d.bits === 10;
        }
      )
    );
    expect(true).toBe(true);
  });
});
