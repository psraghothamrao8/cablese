import { describe, it, expect } from 'vitest';
import { BitWriter, BitReader } from './bits.ts';
import { isErr, isErrOf } from './errors.ts';

describe('BitWriter / BitReader (FR1, FR2, FR3)', () => {
  it('writes values MSB-first (FR1)', () => {
    const w = new BitWriter();
    w.write(0b101, 3);
    w.write(0b01, 2);
    expect(w.bits()).toEqual([1, 0, 1, 0, 1]);
  });

  it('reads back what was written with the same widths (FR2)', () => {
    const w = new BitWriter();
    w.write(5, 3);
    w.write(1, 1);
    w.write(0x1a2b3, 21);
    const r = new BitReader(w.bits());
    expect(r.read(3)).toBe(5);
    expect(r.read(1)).toBe(1);
    expect(r.read(21)).toBe(0x1a2b3);
    expect(r.remaining).toBe(0);
  });

  it('reports truncation as a typed result, not an exception (FR2)', () => {
    const r = new BitReader([1, 0, 1]);
    expect(r.read(3)).toBe(5);
    const e = r.read(1);
    expect(isErr(e)).toBe(true);
    expect(isErrOf(e, 'truncated')).toBe(true);
  });

  it('rejects widths outside 1..32 before writing anything (FR3)', () => {
    const w = new BitWriter();
    expect(isErrOf(w.write(1, 0), 'width')).toBe(true);
    expect(isErrOf(w.write(1, 33), 'width')).toBe(true);
    expect(isErrOf(w.write(1, 4.5), 'width')).toBe(true);
    expect(w.length).toBe(0);
    expect(isErrOf(new BitReader([]).read(0), 'width')).toBe(true);
  });

  it('rejects values that do not fit the width', () => {
    const w = new BitWriter();
    expect(isErrOf(w.write(8, 3), 'value')).toBe(true);
    expect(isErrOf(w.write(-1, 3), 'value')).toBe(true);
    expect(w.length).toBe(0);
  });

  it('writeBits appends raw bits', () => {
    const w = new BitWriter();
    w.write(1, 1);
    w.writeBits([0, 1, 1]);
    expect(w.bits()).toEqual([1, 0, 1, 1]);
  });

  it('readBits returns the next n bits', () => {
    const r = new BitReader([1, 0, 1, 1, 0]);
    expect(r.readBits(3)).toEqual([1, 0, 1]);
    expect(r.remaining).toBe(2);
  });
});
