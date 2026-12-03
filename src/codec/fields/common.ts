import { isErr, type Err } from '../errors.ts';

/** A decoded field value plus how many bits it consumed. */
export interface Decoded<T> {
  value: T;
  bits: number;
}

export type DecodeResult<T> = Decoded<T> | Err;

export function isDecodeErr<T>(r: DecodeResult<T>): r is Err {
  return isErr(r);
}

/** Bits needed to distinguish `count` distinct values (0 for count <= 1). */
export function bitWidth(count: number): number {
  if (!Number.isInteger(count) || count < 1) return -1;
  let w = 0;
  let v = count - 1;
  while (v > 0) {
    w++;
    v = Math.floor(v / 2);
  }
  return w;
}
