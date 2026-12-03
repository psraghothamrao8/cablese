import { BitWriter, BitReader, type WriteResult } from '../bits.ts';
import { isErr, type Err } from '../errors.ts';
import type { DecodeResult } from './common.ts';

export interface OptionalDecoded<T> {
  present: boolean;
  value: T | undefined;
  bits: number;
}

/**
 * Optional fields (FR12): 1 presence bit first; 1 = present (value
 * follows), 0 = absent (no value bits).
 */
export function encodeOptional<T>(
  present: boolean,
  value: T | undefined,
  encodeValue: (value: T, w: BitWriter) => WriteResult,
  w: BitWriter
): WriteResult {
  const pe = w.write(present ? 1 : 0, 1);
  if (pe) return pe;
  if (!present) return null;
  return encodeValue(value as T, w);
}

export function decodeOptional<T>(
  decodeValue: (r: BitReader) => DecodeResult<T>,
  r: BitReader
): Err | OptionalDecoded<T> {
  const p = r.read(1);
  if (isErr(p)) return p;
  if (p === 0) return { present: false, value: undefined, bits: 1 };
  const d = decodeValue(r);
  if (isErr(d)) return d;
  return { present: true, value: d.value, bits: 1 + d.bits };
}
