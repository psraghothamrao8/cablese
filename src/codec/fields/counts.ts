import { BitWriter, BitReader, type WriteResult } from '../bits.ts';
import { err, isErr } from '../errors.ts';
import { bitWidth, type DecodeResult } from './common.ts';

/** Counts field: presence bit per option, then the count of each present option. */
export interface CountsSpec {
  n: number;
  max: number;
}

export interface CountsValue {
  present: boolean[];
  counts: number[];
}

/** Bits holding one count 0..max (ceil(log2(max + 1))). */
export function countBitsWidth(max: number): number {
  return bitWidth(max + 1);
}

/** Worst-case width: n presence bits plus a count per present option. */
export function countsWidth(spec: CountsSpec): number {
  return spec.n + spec.n * countBitsWidth(spec.max);
}

export function encodeCounts(spec: CountsSpec, value: CountsValue, w: BitWriter): WriteResult {
  if (!Number.isInteger(spec.n) || spec.n < 1) {
    return err('value', `counts needs at least 1 option, got ${spec.n}`);
  }
  if (!Number.isInteger(spec.max) || spec.max < 0) {
    return err('value', `counts max must be >= 0, got ${spec.max}`);
  }
  if (value.present.length !== spec.n || value.counts.length !== spec.n) {
    return err('value', `counts arrays must have ${spec.n} entries`);
  }
  for (const b of value.present) {
    if (typeof b !== 'boolean') return err('value', 'presence entries must be booleans');
  }
  const cw = countBitsWidth(spec.max);
  // validate all counts before writing anything
  for (let i = 0; i < spec.n; i++) {
    if (!value.present[i]) continue;
    const c = value.counts[i];
    if (!Number.isInteger(c) || c < 0 || c > spec.max) {
      return err('value', `count ${c} outside 0..${spec.max} for option ${i}`);
    }
  }
  for (let i = 0; i < spec.n; i++) {
    const pe = w.write(value.present[i] ? 1 : 0, 1);
    if (pe) return pe;
  }
  for (let i = 0; i < spec.n; i++) {
    if (!value.present[i]) continue;
    const c = value.counts[i];
    if (cw > 0) {
      const ce = w.write(c, cw);
      if (ce) return ce;
    }
  }
  return null;
}

export function decodeCounts(spec: CountsSpec, r: BitReader): DecodeResult<CountsValue> {
  if (!Number.isInteger(spec.n) || spec.n < 1) {
    return err('value', `counts needs at least 1 option, got ${spec.n}`);
  }
  if (!Number.isInteger(spec.max) || spec.max < 0) {
    return err('value', `counts max must be >= 0, got ${spec.max}`);
  }
  const start = r.position;
  const presence = r.readBits(spec.n);
  if (isErr(presence)) return presence;
  const present = presence.map((b) => b === 1);
  const cw = countBitsWidth(spec.max);
  const counts: number[] = present.map(() => 0);
  for (let i = 0; i < spec.n; i++) {
    if (!present[i]) continue;
    if (cw === 0) continue;
    const c = r.read(cw);
    if (isErr(c)) return c;
    if (c > spec.max) {
      return err('parse', `count ${c} outside 0..${spec.max} for option ${i}`, start);
    }
    counts[i] = c;
  }
  return { value: { present, counts }, bits: r.position - start };
}
