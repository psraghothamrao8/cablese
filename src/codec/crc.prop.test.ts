import fc from 'fast-check';
import { describe, it, expect } from 'vitest';
import { crc16Bits, crc16Bytes, bitsOfByte } from './crc.ts';

describe('CRC properties (FR15)', () => {
  it('bit-wise CRC over expanded bytes equals the byte-wise CRC-16/CCITT-FALSE', () => {
    fc.assert(
      fc.property(fc.array(fc.integer({ min: 0, max: 255 }), { maxLength: 64 }), (bytes) => {
        const bits = bytes.flatMap((b) => bitsOfByte(b));
        return crc16Bits(bits) === crc16Bytes(bytes);
      })
    );
  });

  it('flipping any single bit changes the CRC', () => {
    fc.assert(
      fc.property(
        fc.array(fc.integer({ min: 0, max: 255 }), { minLength: 1, maxLength: 32 }),
        fc.integer({ min: 0, max: 255 * 8 - 1 }),
        (bytes, pos) => {
          const bits = bytes.flatMap((b) => bitsOfByte(b));
          if (pos >= bits.length) return true;
          const before = crc16Bits(bits);
          const after = crc16Bits(bits.map((b, i) => (i === pos ? 1 - b : b)));
          return before !== after;
        }
      )
    );
    expect(true).toBe(true);
  });
});
