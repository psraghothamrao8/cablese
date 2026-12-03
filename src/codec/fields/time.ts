import { BitWriter, BitReader, type WriteResult } from '../bits.ts';
import { err, isErr } from '../errors.ts';
import type { DecodeResult } from './common.ts';

/** Time of day with a day offset: 3 bits day, 7 bits quarter-hour (FR8). */
export interface TimeValue {
  day: number;
  minutes: number;
}

export const TIME_BITS = 10;

export function encodeTime(value: TimeValue, w: BitWriter): WriteResult {
  const { day, minutes } = value;
  if (!Number.isInteger(day) || day < 0 || day > 7) {
    return err('value', `day ${day} outside 0..7`);
  }
  if (!Number.isInteger(minutes) || minutes < 0 || minutes > 1425) {
    return err('value', `minutes ${minutes} outside 0..1425`);
  }
  if (minutes % 15 !== 0) {
    return err('value', `minutes ${minutes} is not a multiple of 15`);
  }
  const de = w.write(day, 3);
  if (de) return de;
  return w.write(minutes / 15, 7);
}

export function decodeTime(r: BitReader): DecodeResult<TimeValue> {
  const start = r.position;
  const day = r.read(3);
  if (isErr(day)) return day;
  const qh = r.read(7);
  if (isErr(qh)) return qh;
  if (qh > 95) {
    return err('parse', `quarter-hour ${qh} outside 0..95`, start);
  }
  return { value: { day, minutes: qh * 15 }, bits: r.position - start };
}
