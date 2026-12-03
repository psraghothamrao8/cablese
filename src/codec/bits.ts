import { err, type Err } from './errors.ts';

export type WriteResult = Err | null;

/** Largest unsigned value that fits in `width` bits. */
export function maxValue(width: number): number {
  if (width === 32) return 0xffffffff;
  return (1 << width) - 1;
}

/**
 * MSB-first bit writer (FR1, FR3). Widths must be integers 1..32 and
 * values must fit; violations return a typed error without writing
 * anything.
 */
export class BitWriter {
  private buf: number[] = [];

  get length(): number {
    return this.buf.length;
  }

  bits(): number[] {
    return this.buf.slice();
  }

  write(value: number, width: number): WriteResult {
    if (!Number.isInteger(width) || width < 1 || width > 32) {
      return err('width', `width ${width} outside 1..32`);
    }
    if (!Number.isInteger(value) || value < 0 || value > maxValue(width)) {
      return err('value', `value ${value} does not fit in ${width} bits`);
    }
    for (let i = width - 1; i >= 0; i--) this.buf.push((value >>> i) & 1);
    return null;
  }

  /** Append raw bits (each 0 or 1). */
  writeBits(bits: readonly number[]): WriteResult {
    for (const b of bits) {
      if (b !== 0 && b !== 1) return err('value', `bit ${b} is not 0 or 1`);
      this.buf.push(b);
    }
    return null;
  }
}

/**
 * MSB-first bit reader (FR2). Reads beyond the available bits return a
 * typed `truncated` error instead of throwing.
 */
export class BitReader {
  private readonly bits: readonly number[];
  private pos = 0;

  constructor(bits: readonly number[]) {
    this.bits = bits;
  }

  get remaining(): number {
    return this.bits.length - this.pos;
  }

  get position(): number {
    return this.pos;
  }

  read(width: number): number | Err {
    if (!Number.isInteger(width) || width < 1 || width > 32) {
      return err('width', `width ${width} outside 1..32`);
    }
    if (this.remaining < width) {
      return err('truncated', `need ${width} bits, ${this.remaining} remain`, this.pos);
    }
    let v = 0;
    for (let i = 0; i < width; i++) v = (v << 1) | this.bits[this.pos++];
    return v >>> 0;
  }

  readBits(n: number): number[] | Err {
    if (!Number.isInteger(n) || n < 0) return err('width', `count ${n} invalid`);
    if (this.remaining < n) {
      return err('truncated', `need ${n} bits, ${this.remaining} remain`, this.pos);
    }
    const out = this.bits.slice(this.pos, this.pos + n);
    this.pos += n;
    return out;
  }
}
