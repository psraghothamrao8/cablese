import { describe, it, expect } from 'vitest';
import { pack, unpack } from './envelope.ts';
import { BitWriter, BitReader } from './bits.ts';
import { encodeEnum, decodeEnum } from './fields/enum.ts';
import { encodeInt, decodeInt } from './fields/int.ts';
import { isErr, isErrOf } from './errors.ts';

function writeFields(w: BitWriter) {
  const e1 = encodeEnum({ n: 4 }, 2, w); // 2 bits
  if (e1) return e1;
  return encodeInt({ min: 0, max: 7 }, 5, w); // 3 bits
}

function readFields(r: BitReader) {
  const d1 = decodeEnum({ n: 4 }, r);
  if (isErr(d1)) return d1;
  const d2 = decodeInt({ min: 0, max: 7 }, r);
  if (isErr(d2)) return d2;
  return { enumIndex: d1.value, int: d2.value };
}

describe('envelope (FR14, FR15, FR16, FR17)', () => {
  it('hand-computed layout: [version 4][template 5][fields][CRC 16], padded to a multiple of 5', () => {
    const p = pack(1, 3, writeFields);
    if (isErr(p)) throw new Error('pack failed');
    // version 1 = 0001, template 3 = 00011, enum 2 = 10, int 5 = 101
    expect(p.bits.slice(0, 14)).toEqual([
      0, 0, 0, 1, 0, 0, 0, 1, 1, 1, 0, 1, 0, 1,
    ]);
    // 4 + 5 + 5 field bits + 16 CRC = 30, already a multiple of 5
    expect(p.bits.length).toBe(30);
  });

  it('pads with zero bits to a multiple of 5', () => {
    // one int field 0..1 (1 bit) -> 4 + 5 + 1 + 16 = 26 -> pad to 30
    const p = pack(0, 0, (w) => encodeInt({ min: 0, max: 1 }, 1, w));
    if (isErr(p)) throw new Error('pack failed');
    expect(p.bits.length).toBe(30);
  });

  it('unpack returns the same values', () => {
    const p = pack(2, 7, writeFields);
    if (isErr(p)) throw new Error('pack failed');
    const u = unpack(p.bits, readFields);
    if (isErr(u)) throw new Error('unpack failed');
    expect(u.version).toBe(2);
    expect(u.templateId).toBe(7);
    expect(u.value).toEqual({ enumIndex: 2, int: 5 });
  });

  it('ignores zero padding (FR17)', () => {
    const p = pack(2, 7, writeFields);
    if (isErr(p)) throw new Error('pack failed');
    // add extra zero padding symbols; unpack must still succeed
    const padded = [...p.bits, 0, 0, 0, 0, 0];
    const u = unpack(padded, readFields);
    if (isErr(u)) throw new Error('unpack failed');
    expect(u.value).toEqual({ enumIndex: 2, int: 5 });
  });

  it('truncated: fewer than 25 bits is rejected before anything else', () => {
    const u = unpack([1, 0, 1], readFields);
    expect(isErrOf(u, 'truncated')).toBe(true);
  });

  it('truncated: missing field or CRC bits', () => {
    const p = pack(2, 7, writeFields);
    if (isErr(p)) throw new Error('pack failed');
    // cut the last 10 bits (part of the CRC + padding)
    const u = unpack(p.bits.slice(0, p.bits.length - 10), readFields);
    expect(isErr(u)).toBe(true);
    if (isErr(u)) expect(u.code).toBe('truncated');
  });

  it('crc: flipping a payload bit that keeps the fields parseable fails the CRC', () => {
    const p = pack(2, 7, writeFields);
    if (isErr(p)) throw new Error('pack failed');
    // enum index 2 -> 3 stays valid for n = 4; flip the first enum bit (bit 9)
    const bits = p.bits.slice();
    bits[9] = 1 - bits[9];
    const u = unpack(bits, readFields);
    expect(isErrOf(u, 'crc')).toBe(true);
  });

  it('crc: flipping a CRC bit fails the CRC, not the fields', () => {
    const p = pack(2, 7, writeFields);
    if (isErr(p)) throw new Error('pack failed');
    const bits = p.bits.slice();
    bits[14] = 1 - bits[14]; // first CRC bit
    const u = unpack(bits, readFields);
    expect(isErrOf(u, 'crc')).toBe(true);
  });

  it('rejects invalid version and template id at pack time', () => {
    expect(isErrOf(pack(16, 0, writeFields), 'value')).toBe(true);
    expect(isErrOf(pack(0, 32, writeFields), 'value')).toBe(true);
    expect(isErrOf(pack(-1, 0, writeFields), 'value')).toBe(true);
  });

  it('returns the raw version so the caller can reject unknown codebook versions', () => {
    const p = pack(9, 7, writeFields);
    if (isErr(p)) throw new Error('pack failed');
    const u = unpack(p.bits, readFields);
    if (isErr(u)) throw new Error('unpack failed');
    expect(u.version).toBe(9); // the codebook layer compares this to its registry
  });
});
