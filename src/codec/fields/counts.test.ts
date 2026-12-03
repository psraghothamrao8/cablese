import { describe, it, expect } from 'vitest';
import { BitWriter, BitReader } from '../bits.ts';
import { isErr, isErrOf } from '../errors.ts';
import { encodeCounts, decodeCounts, countsWidth, countBitsWidth } from './counts.ts';

describe('counts codec (FR6)', () => {
  it('presence bits then 4 bits per present option (max 15)', () => {
    expect(countBitsWidth(15)).toBe(4);
    const w = new BitWriter();
    // two options, both present: 1, 2 then 3, 9
    expect(
      encodeCounts({ n: 2, max: 15 }, { present: [true, true], counts: [3, 9] }, w)
    ).toBeNull();
    expect(w.bits()).toEqual([1, 1, 0, 0, 1, 1, 1, 0, 0, 1]);
  });

  it('absent options carry only a 0 presence bit', () => {
    const w = new BitWriter();
    encodeCounts({ n: 2, max: 15 }, { present: [false, true], counts: [0, 7] }, w);
    expect(w.bits()).toEqual([0, 1, 0, 1, 1, 1]);
  });

  it('round trip over 0..max', () => {
    const max = 15;
    for (let c0 = 0; c0 <= 3; c0++) {
      for (let c1 = max - 1; c1 <= max; c1++) {
        const w = new BitWriter();
        const v = { present: [true, true], counts: [c0, c1] };
        expect(encodeCounts({ n: 2, max }, v, w)).toBeNull();
        const d = decodeCounts({ n: 2, max }, new BitReader(w.bits()));
        expect(isErr(d)).toBe(false);
        if (!isErr(d)) {
          expect(d.value.present).toEqual([true, true]);
          expect(d.value.counts).toEqual([c0, c1]);
        }
      }
    }
  });

  it('worst-case width is n presence bits + n count bits', () => {
    expect(countsWidth({ n: 3, max: 15 })).toBe(3 + 3 * 4);
  });

  it('rejects counts above max', () => {
    const w = new BitWriter();
    expect(isErrOf(encodeCounts({ n: 1, max: 15 }, { present: [true], counts: [16] }, w), 'value')).toBe(true);
    expect(w.length).toBe(0);
  });
});
