import { describe, it, expect } from 'vitest';
import { BitWriter, BitReader } from '../bits.ts';
import { isErr } from '../errors.ts';
import { encodeFlags, decodeFlags } from './flags.ts';

describe('flags codec (FR5)', () => {
  it('writes exactly one bit per option, in declaration order', () => {
    const w = new BitWriter();
    expect(encodeFlags({ n: 4 }, [true, false, true, false], w)).toBeNull();
    expect(w.bits()).toEqual([1, 0, 1, 0]);
    expect(w.length).toBe(4);
  });

  it('multi-select round trip', () => {
    const n = 6;
    const sel = [true, true, false, false, true, true];
    const w = new BitWriter();
    encodeFlags({ n }, sel, w);
    const d = decodeFlags({ n }, new BitReader(w.bits()));
    expect(isErr(d)).toBe(false);
    if (!isErr(d)) expect(d.value).toEqual(sel);
  });

  it('all clear and all set round trip', () => {
    for (const sel of [
      [false, false, false],
      [true, true, true],
    ]) {
      const w = new BitWriter();
      encodeFlags({ n: sel.length }, sel, w);
      const d = decodeFlags({ n: sel.length }, new BitReader(w.bits()));
      if (!isErr(d)) expect(d.value).toEqual(sel);
      else expect.fail('decode failed');
    }
  });

  it('rejects a selection of the wrong length', () => {
    const w = new BitWriter();
    expect(isErr(encodeFlags({ n: 3 }, [true], w))).toBe(true);
    expect(w.length).toBe(0);
  });
});
