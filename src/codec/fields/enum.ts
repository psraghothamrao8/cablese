import { BitWriter, BitReader, type WriteResult } from '../bits.ts';
import { err, isErr } from '../errors.ts';
import { bitWidth, type DecodeResult } from './common.ts';

/** Enum field: option count, codec values are option indices. */
export interface EnumSpec {
  n: number;
}

/** Width = ceil(log2(n)) bits, 0 when there is a single option. */
export function enumWidth(n: number): number {
  return bitWidth(n);
}

export function encodeEnum(spec: EnumSpec, index: number, w: BitWriter): WriteResult {
  if (!Number.isInteger(spec.n) || spec.n < 1) {
    return err('value', `enum needs at least 1 option, got ${spec.n}`);
  }
  if (!Number.isInteger(index) || index < 0 || index >= spec.n) {
    return err('value', `enum index ${index} outside 0..${spec.n - 1}`);
  }
  const width = enumWidth(spec.n);
  if (width === 0) return null;
  return w.write(index, width);
}

export function decodeEnum(spec: EnumSpec, r: BitReader): DecodeResult<number> {
  if (!Number.isInteger(spec.n) || spec.n < 1) {
    return err('value', `enum needs at least 1 option, got ${spec.n}`);
  }
  const width = enumWidth(spec.n);
  if (width === 0) return { value: 0, bits: 0 };
  const start = r.position;
  const index = r.read(width);
  if (isErr(index)) return index;
  if (index >= spec.n) {
    return err('parse', `enum index ${index} >= ${spec.n} options`, start);
  }
  return { value: index, bits: width };
}
