import { err, type Err } from './errors.ts';

/** Crockford base-32 alphabet (no I, L, O, U) (FR18). */
export const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

const LOOKUP: Record<string, number> = {};
for (let i = 0; i < ALPHABET.length; i++) LOOKUP[ALPHABET[i]] = i;
// Crockford confusable map (FR19)
LOOKUP['O'] = 0;
LOOKUP['I'] = 1;
LOOKUP['L'] = 1;

/** Strip spaces and dashes, uppercase, fold O -> 0, I/L -> 1 (FR19). */
export function normalise(s: string): string {
  let out = '';
  for (const ch of s) {
    if (ch === ' ' || ch === '-') continue;
    const upper = ch.toUpperCase();
    out += upper;
  }
  return out.replace(/O/g, '0').replace(/[IL]/g, '1');
}

/** Render a bitstream (length a multiple of 5) as Crockford symbols. */
export function encodeBits(bits: readonly number[]): string | Err {
  if (bits.length % 5 !== 0) {
    return err('width', `bit count ${bits.length} is not a multiple of 5`);
  }
  let out = '';
  for (let i = 0; i < bits.length; i += 5) {
    let v = 0;
    for (let k = 0; k < 5; k++) {
      const b = bits[i + k];
      if (b !== 0 && b !== 1) return err('value', `bit ${b} is not 0 or 1`);
      v = (v << 1) | b;
    }
    out += ALPHABET[v];
  }
  return out;
}

/**
 * Parse a compact string (any case, spaces, dashes, O -> 0, I/L -> 1)
 * into bits. Any other character is a `bad_symbol` error with the
 * offending index (FR19).
 */
export function decode(s: string): number[] | Err {
  const bits: number[] = [];
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === ' ' || ch === '-') continue;
    const upper = ch.toUpperCase();
    const v = LOOKUP[upper];
    if (v === undefined) {
      return err('bad_symbol', `character '${ch}' is not in the Crockford alphabet`, i);
    }
    for (let b = 4; b >= 0; b--) bits.push((v >> b) & 1);
  }
  return bits;
}

/** Split a compact string into groups of `size` (default 5). */
export function groups(s: string, size = 5): string[] {
  const out: string[] = [];
  for (let i = 0; i < s.length; i += size) out.push(s.slice(i, i + size));
  return out;
}
