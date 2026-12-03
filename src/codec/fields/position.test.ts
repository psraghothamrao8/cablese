import { describe, it, expect } from 'vitest';
import { BitWriter, BitReader } from '../bits.ts';
import { isErr, isErrOf } from '../errors.ts';
import { encodePosition, decodePosition, POSITION_BITS } from './position.ts';

describe('position codec (FR9)', () => {
  it('lat 21 bits, lon 22 bits, 43 total', () => {
    const w = new BitWriter();
    expect(encodePosition({ lat: 0, lon: 0 }, w)).toBeNull();
    expect(w.length).toBe(43);
  });

  it('fixed-point decode: encode(decode(x)) returns the same bits', () => {
    for (const p of [
      { lat: 0, lon: 0 },
      { lat: 90, lon: 180 },
      { lat: -90, lon: -180 },
      { lat: 46.5197, lon: 6.6323 },
    ]) {
      const w1 = new BitWriter();
      encodePosition(p, w1);
      const d = decodePosition(new BitReader(w1.bits()));
      expect(isErr(d)).toBe(false);
      if (!isErr(d)) {
        const w2 = new BitWriter();
        encodePosition(d.value, w2);
        expect(w2.bits()).toEqual(w1.bits());
      }
    }
  });

  it('decodes to fixed-point coordinates with bounded error', () => {
    const p = { lat: 46.5197, lon: 6.6323 };
    const w = new BitWriter();
    encodePosition(p, w);
    const d = decodePosition(new BitReader(w.bits()));
    if (isErr(d)) throw new Error('decode failed');
    const latStep = 180 / (2 ** 21 - 1);
    const lonStep = 360 / (2 ** 22 - 1);
    expect(Math.abs(d.value.lat - p.lat)).toBeLessThanOrEqual(latStep / 2 + 1e-12);
    expect(Math.abs(d.value.lon - p.lon)).toBeLessThanOrEqual(lonStep / 2 + 1e-12);
  });

  it('rejects out-of-range coordinates', () => {
    for (const p of [
      { lat: 90.1, lon: 0 },
      { lat: -90.5, lon: 0 },
      { lat: 0, lon: 180.5 },
      { lat: 0, lon: -181 },
    ]) {
      const w = new BitWriter();
      expect(isErrOf(encodePosition(p, w), 'value')).toBe(true);
      expect(w.length).toBe(0);
    }
  });

  it('exports the documented width', () => {
    expect(POSITION_BITS).toBe(43);
  });
});
