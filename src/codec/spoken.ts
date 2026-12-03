import { err, isErr, type Err } from './errors.ts';
import { encodeBits } from './base32.ts';

/**
 * Fixed syllabary (FR20): 32 two-letter syllables, one per 5-bit value.
 * Index = onsetIndex * 4 + vowelIndex over the 8 onsets x 4 vowels.
 */
const ONSETS = ['b', 'd', 'f', 'g', 'k', 'l', 'm', 'n'];
const VOWELS = ['a', 'e', 'i', 'o'];

export const SYLLABARY: string[] = ONSETS.flatMap((o) => VOWELS.map((v) => o + v));

const SYL_INDEX: Record<string, number> = {};
SYLLABARY.forEach((syl, i) => {
  SYL_INDEX[syl] = i;
});

/** Render one 5-bit value as a syllable. */
export function syllableOf(value: number): string {
  return SYLLABARY[value & 31];
}

/**
 * Render a packed bitstream (length a multiple of 5) as pronounceable
 * words: one word per 25-bit compact group, 5 hyphen-joined syllables.
 * The last word may hold fewer than 5 syllables when the symbol count is
 * not a multiple of 5; its syllable count is explicit, so parsing stays
 * unambiguous (FR20, FR21).
 */
export function renderWords(bits: readonly number[]): string[] | Err {
  if (bits.length % 5 !== 0) {
    return err('width', `bit count ${bits.length} is not a multiple of 5`);
  }
  const symbols: number[] = [];
  for (let i = 0; i < bits.length; i += 5) {
    let v = 0;
    for (let k = 0; k < 5; k++) {
      const b = bits[i + k];
      if (b !== 0 && b !== 1) return err('value', `bit ${b} is not 0 or 1`);
      v = (v << 1) | b;
    }
    symbols.push(v);
  }
  const words: string[] = [];
  for (let i = 0; i < symbols.length; i += 5) {
    const group = symbols.slice(i, i + 5);
    words.push(group.map((v) => syllableOf(v)).join('-'));
  }
  return words;
}

/**
 * Parse spoken text (words separated by whitespace, syllables
 * hyphen-joined, any capitalisation) back into bits. Unknown syllables
 * and words with more than 5 syllables are rejected (FR20).
 */
export function parseSpoken(text: string): number[] | Err {
  const bits: number[] = [];
  let i = 0;
  const n = text.length;
  const isSpace = (c: string) => c === ' ' || c === '\t' || c === '\n' || c === '\r';
  while (i < n) {
    if (isSpace(text[i])) {
      i++;
      continue;
    }
    let j = i;
    while (j < n && !isSpace(text[j])) j++;
    const word = text.slice(i, j);
    const parts = word.toLowerCase().split('-');
    const k = parts.length;
    if (k < 1 || k > 5) {
      return err('bad_symbol', `word '${word}' has ${k} syllables, expected 1..5`, i);
    }
    for (const part of parts) {
      const idx = SYL_INDEX[part];
      if (idx === undefined) {
        return err('bad_symbol', `unknown syllable '${part}'`, i);
      }
      for (let b = 4; b >= 0; b--) bits.push((idx >> b) & 1);
    }
    i = j;
  }
  return bits;
}

/** Render a spoken text back to its compact Crockford symbol string. */
export function spokenToCompact(text: string): string | Err {
  const bits = parseSpoken(text);
  if (isErr(bits)) return bits;
  return encodeBits(bits);
}
