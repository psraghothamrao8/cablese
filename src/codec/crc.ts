/** CRC-16/CCITT-FALSE: poly 0x1021, init 0xFFFF, no reflection, no final xor (FR15). */

/** Expand a byte to its 8 bits, MSB first. */
export function bitsOfByte(byte: number): number[] {
  const bits: number[] = [];
  for (let i = 7; i >= 0; i--) bits.push((byte >>> i) & 1);
  return bits;
}

/** Reference byte-wise implementation. */
export function crc16Bytes(bytes: readonly number[]): number {
  let reg = 0xffff;
  for (const b of bytes) {
    reg ^= (b & 0xff) << 8;
    for (let i = 0; i < 8; i++) {
      if (reg & 0x8000) reg = ((reg << 1) ^ 0x1021) & 0xffff;
      else reg = (reg << 1) & 0xffff;
    }
  }
  return reg >>> 0;
}

/** Bit-wise CRC over an arbitrary bit stream, MSB-first. */
export function crc16Bits(bits: readonly number[]): number {
  let reg = 0xffff;
  for (const bit of bits) {
    const msb = (reg >> 15) & 1;
    reg = (reg << 1) & 0xffff;
    if ((msb ^ (bit & 1)) === 1) reg ^= 0x1021;
  }
  return reg >>> 0;
}
