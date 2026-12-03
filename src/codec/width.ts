import { err, type Err } from './errors.ts';
import { bitWidth } from './fields/common.ts';
import { countsWidth } from './fields/counts.ts';
import { intWidth } from './fields/int.ts';
import { POSITION_BITS } from './fields/position.ts';
import { TIME_BITS } from './fields/time.ts';

/** Field specs for the width table (FR13). */
export type FieldSpec =
  | { type: 'enum'; n: number }
  | { type: 'flags'; n: number }
  | { type: 'counts'; n: number; max: number }
  | { type: 'int'; min: number; max: number; step?: number }
  | { type: 'time' }
  | { type: 'position' }
  | { type: 'text'; maxChars: number };

/** Bits per char token worst case: single-char word tokens cost 9 bits. */
export const TEXT_WORST_PER_CHAR = 9;
/** End token: 1 flag bit + 6-bit code. */
export const TEXT_END_BITS = 7;

/**
 * Worst-case bit width of a field value (presence bit excluded; the
 * caller adds 1 for optional fields).
 */
export function worstCaseWidth(spec: FieldSpec): number {
  switch (spec.type) {
    case 'enum':
      return bitWidth(spec.n);
    case 'flags':
      return spec.n;
    case 'counts':
      return countsWidth({ n: spec.n, max: spec.max });
    case 'int':
      return intWidth({ min: spec.min, max: spec.max, step: spec.step });
    case 'time':
      return TIME_BITS;
    case 'position':
      return POSITION_BITS;
    case 'text':
      return spec.maxChars * TEXT_WORST_PER_CHAR + TEXT_END_BITS;
  }
}

/** Full envelope bound: header + fields (plus presence bits) + CRC + padding. */
export function envelopeBound(
  fieldSpecs: readonly { spec: FieldSpec; optional: boolean }[]
): number | Err {
  let total = 4 + 5 + 16; // version + template + CRC
  for (const f of fieldSpecs) {
    const w = worstCaseWidth(f.spec);
    if (w < 0) return err('value', 'invalid field spec');
    total += w + (f.optional ? 1 : 0);
  }
  while (total % 5 !== 0) total++;
  return total;
}
