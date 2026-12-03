import { BitWriter, BitReader, type WriteResult } from './bits.ts';
import { crc16Bits } from './crc.ts';
import { err, isErr, type Err } from './errors.ts';

export interface Packed {
  /** Full padded bitstream: header, fields, CRC, zero padding to a multiple of 5. */
  bits: number[];
}

export interface Unpacked<T> {
  version: number;
  templateId: number;
  value: T;
}

/** Minimum length: 4 (version) + 5 (template) + 16 (CRC). */
export const MIN_BITS = 25;

/**
 * Pack a codegram (FR14, FR15, FR17): version, template id, field bits in
 * declaration order, CRC-16/CCITT-FALSE over all previous bits, zero
 * padding to a whole number of 5-bit symbols.
 */
export function pack(
  version: number,
  templateId: number,
  writeFields: (w: BitWriter) => WriteResult
): Packed | Err {
  if (!Number.isInteger(version) || version < 0 || version > 15) {
    return err('value', `codebook version ${version} outside 0..15`);
  }
  if (!Number.isInteger(templateId) || templateId < 0 || templateId > 31) {
    return err('value', `template id ${templateId} outside 0..31`);
  }
  const w = new BitWriter();
  const ve = w.write(version, 4);
  if (ve) return ve;
  const te = w.write(templateId, 5);
  if (te) return te;
  const fe = writeFields(w);
  if (fe) return fe;
  const payload = w.bits();
  const crc = crc16Bits(payload);
  const ce = w.write(crc, 16);
  if (ce) return ce;
  while (w.length % 5 !== 0) {
    const pe = w.write(0, 1);
    if (pe) return pe;
  }
  return { bits: w.bits() };
}

/**
 * Unpack a padded bitstream (FR16, FR17): length check, header, field
 * decode, then CRC. Truncation is reported before anything else; a CRC
 * mismatch is reported instead of field-level results. The raw version
 * and template id are returned so the caller (codebook layer) can reject
 * unknown ones. Padding bits are ignored.
 */
export function unpack<T>(
  bits: readonly number[],
  readFields: (r: BitReader) => T | Err
): Unpacked<T> | Err {
  if (bits.length < MIN_BITS) {
    return err('truncated', `need >= ${MIN_BITS} bits, got ${bits.length}`, 0);
  }
  const r = new BitReader(bits);
  const version = r.read(4);
  if (isErr(version)) return version;
  const templateId = r.read(5);
  if (isErr(templateId)) return templateId;
  const value = readFields(r);
  if (isErr(value)) return value;
  const crcStart = r.position;
  if (r.remaining < 16) {
    return err('truncated', `missing CRC bits at ${crcStart}`, crcStart);
  }
  const crc = r.read(16);
  if (isErr(crc)) return crc;
  const payload = bits.slice(0, crcStart);
  const computed = crc16Bits(payload);
  if (computed !== crc) {
    return err('crc', `CRC mismatch: read ${crc}, computed ${computed}`, crcStart);
  }
  return { version, templateId, value };
}
