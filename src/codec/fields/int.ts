import { BitWriter, BitReader, type WriteResult } from '../bits.ts';
import { err, isErr } from '../errors.ts';
import { bitWidth, type DecodeResult } from './common.ts';

/** Int field with min, max and optional step (default 1). */
export interface IntSpec {
  min: number;
  max: number;
  step?: number;
}

/** Number of representable values on the step grid. */
export function intCount(spec: IntSpec): number {
  const step = spec.step ?? 1;
  return Math.floor((spec.max - spec.min) / step) + 1;
}

/** Width = ceil(log2(count)). */
export function intWidth(spec: IntSpec): number {
  return bitWidth(intCount(spec));
}

export function encodeInt(spec: IntSpec, value: number, w: BitWriter): WriteResult {
  const step = spec.step ?? 1;
  if (!Number.isFinite(step) || !Number.isInteger(step) || step < 1) {
    return err('value', `step must be a positive integer, got ${spec.step}`);
  }
  if (spec.max < spec.min) {
    return err('value', `max ${spec.max} below min ${spec.min}`);
  }
  if (!Number.isFinite(value) || value < spec.min || value > spec.max) {
    return err('value', `value ${value} outside ${spec.min}..${spec.max}`);
  }
  const offset = value - spec.min;
  if (offset % step !== 0) {
    return err('value', `value ${value} is not on the ${step}-step grid from ${spec.min}`);
  }
  const index = offset / step;
  const width = intWidth(spec);
  if (width > 32) {
    return err('value', `int range needs ${width} bits, more than 32`);
  }
  if (width === 0) return null;
  return w.write(index, width);
}

export function decodeInt(spec: IntSpec, r: BitReader): DecodeResult<number> {
  const step = spec.step ?? 1;
  if (!Number.isFinite(step) || !Number.isInteger(step) || step < 1) {
    return err('value', `step must be a positive integer, got ${spec.step}`);
  }
  if (spec.max < spec.min) {
    return err('value', `max ${spec.max} below min ${spec.min}`);
  }
  const count = intCount(spec);
  const width = intWidth(spec);
  const start = r.position;
  if (width === 0) return { value: spec.min, bits: 0 };
  if (width > 32) return err('value', `int range needs ${width} bits, more than 32`);
  const index = r.read(width);
  if (isErr(index)) return index;
  if (index >= count) {
    return err('parse', `int index ${index} beyond ${count} representable values`, start);
  }
  return { value: spec.min + index * step, bits: width };
}
