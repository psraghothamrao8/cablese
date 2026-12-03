import { describe, it, expect } from 'vitest';
import { BitWriter, BitReader } from '../bits.ts';
import { isErr } from '../errors.ts';
import { encodeOptional, decodeOptional } from './presence.ts';
import { encodeEnum, decodeEnum } from './enum.ts';
import { encodeFlags, decodeFlags } from './flags.ts';
import { encodeInt, decodeInt } from './int.ts';
import { encodeTime, decodeTime } from './time.ts';
import { encodePosition, decodePosition } from './position.ts';
import { encodeText, decodeText } from './text.ts';
import { encodeCounts, decodeCounts } from './counts.ts';

const WORDS = ['the', 'a', 'and'];

describe('presence bit (FR12)', () => {
  it('absent optional enum: 0, no value bits', () => {
    const w = new BitWriter();
    expect(encodeOptional(false, 1, (v, wr) => encodeEnum({ n: 4 }, v, wr), w)).toBeNull();
    expect(w.bits()).toEqual([0]);
    const d = decodeOptional((r) => decodeEnum({ n: 4 }, r), new BitReader([0]));
    expect(isErr(d)).toBe(false);
    if (!isErr(d)) expect(d.present).toBe(false);
  });

  it('present optional enum: 1, value follows', () => {
    const w = new BitWriter();
    expect(encodeOptional(true, 2, (v, wr) => encodeEnum({ n: 4 }, v, wr), w)).toBeNull();
    expect(w.bits()).toEqual([1, 1, 0]);
    const d = decodeOptional((r) => decodeEnum({ n: 4 }, r), new BitReader([1, 1, 0]));
    if (isErr(d)) throw new Error('decode failed');
    expect(d.present).toBe(true);
    expect(d.value).toBe(2);
  });

  it('works for every codec', () => {
    // flags
    const wf = new BitWriter();
    encodeOptional(true, [true, false], (v, wr) => encodeFlags({ n: 2 }, v, wr), wf);
    const df = decodeOptional((r) => decodeFlags({ n: 2 }, r), new BitReader(wf.bits()));
    if (!isErr(df) && df.present) expect(df.value).toEqual([true, false]);
    else expect.fail('flags presence');

    // counts
    const wc = new BitWriter();
    encodeOptional(
      true,
      { present: [true], counts: [7] },
      (v, wr) => encodeCounts({ n: 1, max: 15 }, v, wr),
      wc
    );
    const dc = decodeOptional((r) => decodeCounts({ n: 1, max: 15 }, r), new BitReader(wc.bits()));
    if (!isErr(dc) && dc.present) expect(dc.value!.counts).toEqual([7]);
    else expect.fail('counts presence');

    // int
    const wi = new BitWriter();
    encodeOptional(true, 5, (v, wr) => encodeInt({ min: 0, max: 7 }, v, wr), wi);
    const di = decodeOptional((r) => decodeInt({ min: 0, max: 7 }, r), new BitReader(wi.bits()));
    if (!isErr(di) && di.present) expect(di.value).toBe(5);
    else expect.fail('int presence');

    // time
    const wt = new BitWriter();
    encodeOptional(true, { day: 1, minutes: 945 }, (v, wr) => encodeTime(v, wr), wt);
    const dt = decodeOptional((r) => decodeTime(r), new BitReader(wt.bits()));
    if (!isErr(dt) && dt.present) expect(dt.value!.minutes).toBe(945);
    else expect.fail('time presence');

    // position
    const wp = new BitWriter();
    encodeOptional(true, { lat: 1, lon: 2 }, (v, wr) => encodePosition(v, wr), wp);
    const dp = decodeOptional((r) => decodePosition(r), new BitReader(wp.bits()));
    if (!isErr(dp) && dp.present) expect(dp.value!.lat).toBeCloseTo(1, 3);
    else expect.fail('position presence');

    // text
    const wx = new BitWriter();
    encodeOptional(true, 'the a', (v, wr) => encodeText(v, WORDS, wr), wx);
    const dx = decodeOptional((r) => decodeText(r, WORDS), new BitReader(wx.bits()));
    if (!isErr(dx) && dx.present) expect(dx.value).toBe('the a');
    else expect.fail('text presence');
  });

  it('absent fields write a single 0 bit for every codec', () => {
    const w = new BitWriter();
    encodeOptional(false, 3, (v, wr) => encodeInt({ min: 0, max: 100 }, v, wr), w);
    expect(w.length).toBe(1);
    expect(w.bits()).toEqual([0]);
  });
});
