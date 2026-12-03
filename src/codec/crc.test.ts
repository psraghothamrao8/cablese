import { describe, it, expect } from 'vitest';
import { crc16Bits, crc16Bytes, bitsOfByte } from './crc.ts';
import { isErr } from './errors.ts';

describe('CRC-16/CCITT-FALSE (FR15)', () => {
  it('known answer: "123456789" -> 0x29B1 (byte algorithm)', () => {
    const bytes = Array.from('123456789').map((c) => c.charCodeAt(0));
    expect(crc16Bytes(bytes)).toBe(0x29b1);
  });

  it('bit-array vector: "123456789" as a 72-bit stream -> 0x29B1', () => {
    const bits = Array.from('123456789').flatMap((c) => bitsOfByte(c.charCodeAt(0)));
    expect(bits.length).toBe(72);
    expect(crc16Bits(bits)).toBe(0x29b1);
  });

  it('bit-array vector: single byte 0xA0 agrees with the byte algorithm', () => {
    const bits = bitsOfByte(0xa0);
    expect(crc16Bits(bits)).toBe(crc16Bytes([0xa0]));
  });

  it('empty input returns the init value 0xFFFF', () => {
    expect(crc16Bits([])).toBe(0xffff);
    expect(crc16Bytes([])).toBe(0xffff);
  });

  it('never returns an error for well-formed input', () => {
    expect(isErr(crc16Bits([1, 0, 1]))).toBe(false);
  });
});
