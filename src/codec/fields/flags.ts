import { BitWriter, BitReader, type WriteResult } from '../bits.ts';
import { err, isErr } from '../errors.ts';
import type { DecodeResult } from './common.ts';

/** Flags field: one bit per option, 1 = selected (FR5). */
export interface FlagsSpec {
  n: number;
}

export function encodeFlags(spec: FlagsSpec, selection: boolean[], w: BitWriter): WriteResult {
  if (!Number.isInteger(spec.n) || spec.n < 1) {
    return err('value', `flags needs at least 1 option, got ${spec.n}`);
  }
  if (selection.length !== spec.n) {
    return err('value', `selection length ${selection.length} != ${spec.n} options`);
  }
  for (const b of selection) {
    if (typeof b !== 'boolean') return err('value', 'selection entries must be booleans');
  }
  return w.writeBits(selection.map((b) => (b ? 1 : 0)));
}

export function decodeFlags(spec: FlagsSpec, r: BitReader): DecodeResult<boolean[]> {
  if (!Number.isInteger(spec.n) || spec.n < 1) {
    return err('value', `flags needs at least 1 option, got ${spec.n}`);
  }
  const bits = r.readBits(spec.n);
  if (isErr(bits)) return bits;
  return { value: bits.map((b) => b === 1), bits: spec.n };
}
