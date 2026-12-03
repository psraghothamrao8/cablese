import { BitWriter, BitReader, type WriteResult } from '../bits.ts';
import { err, isErr } from '../errors.ts';
import type { DecodeResult } from './common.ts';

/** Position: lat 21 bits scaled to [-90, 90], lon 22 bits to [-180, 180] (FR9). */
export interface PositionValue {
  lat: number;
  lon: number;
}

export const POSITION_BITS = 43;
const LAT_BITS = 21;
const LON_BITS = 22;
const LAT_MAX_INDEX = 2 ** 21 - 1;
const LON_MAX_INDEX = 2 ** 22 - 1;

export function encodePosition(value: PositionValue, w: BitWriter): WriteResult {
  const { lat, lon } = value;
  if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
    return err('value', `latitude ${lat} outside -90..90`);
  }
  if (!Number.isFinite(lon) || lon < -180 || lon > 180) {
    return err('value', `longitude ${lon} outside -180..180`);
  }
  const latIndex = Math.round(((lat + 90) / 180) * LAT_MAX_INDEX);
  const lonIndex = Math.round(((lon + 180) / 360) * LON_MAX_INDEX);
  const le = w.write(latIndex, LAT_BITS);
  if (le) return le;
  return w.write(lonIndex, LON_BITS);
}

export function decodePosition(r: BitReader): DecodeResult<PositionValue> {
  const start = r.position;
  const latIndex = r.read(LAT_BITS);
  if (isErr(latIndex)) return latIndex;
  const lonIndex = r.read(LON_BITS);
  if (isErr(lonIndex)) return lonIndex;
  const lat = (latIndex / LAT_MAX_INDEX) * 180 - 90;
  const lon = (lonIndex / LON_MAX_INDEX) * 360 - 180;
  return { value: { lat, lon }, bits: r.position - start };
}
