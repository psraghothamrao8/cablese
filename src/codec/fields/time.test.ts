import { describe, it, expect } from 'vitest';
import { BitWriter, BitReader } from '../bits.ts';
import { isErr, isErrOf } from '../errors.ts';
import { encodeTime, decodeTime } from './time.ts';

describe('time codec (FR8)', () => {
  it('writes 3 bits day then 7 bits quarter-hour', () => {
    const w = new BitWriter();
    expect(encodeTime({ day: 2, minutes: 945 }, w)).toBeNull();
    // 945 / 15 = 63 = 0111111
    expect(w.bits()).toEqual([0, 1, 0, 0, 1, 1, 1, 1, 1, 1]);
    expect(w.length).toBe(10);
  });

  it('all 8 x 96 (day, quarter-hour) pairs round trip', () => {
    for (let day = 0; day < 8; day++) {
      for (let qh = 0; qh < 96; qh++) {
        const minutes = qh * 15;
        const w = new BitWriter();
        encodeTime({ day, minutes }, w);
        const d = decodeTime(new BitReader(w.bits()));
        if (isErr(d)) throw new Error(`decode failed for ${day}/${minutes}`);
        expect(d.value.day).toBe(day);
        expect(d.value.minutes).toBe(minutes);
        expect(d.bits).toBe(10);
      }
    }
  });

  it('rejects minutes that are not a multiple of 15', () => {
    const w = new BitWriter();
    expect(isErrOf(encodeTime({ day: 0, minutes: 7 }, w), 'value')).toBe(true);
    expect(w.length).toBe(0);
  });

  it('rejects out-of-range day and minutes', () => {
    for (const v of [
      { day: 8, minutes: 0 },
      { day: -1, minutes: 0 },
      { day: 0, minutes: 1440 },
      { day: 0, minutes: -15 },
    ]) {
      const w = new BitWriter();
      expect(isErrOf(encodeTime(v, w), 'value')).toBe(true);
      expect(w.length).toBe(0);
    }
  });
});
