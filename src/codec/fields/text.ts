import { BitWriter, BitReader, type WriteResult } from '../bits.ts';
import { err, isErr, type Err } from '../errors.ts';
import type { DecodeResult } from './common.ts';

/**
 * Text token stream (FR10, FR11).
 *
 * Alphabet: 63 characters at 6-bit codes 0..62: a-z (0..25), space (26),
 * digits 0-9 (27..36), then 26 punctuation marks (37..62). Value 63 is
 * reserved as the end token, so the end token is unambiguous.
 */
export const ALPHABET =
  'abcdefghijklmnopqrstuvwxyz' + ' ' + '0123456789' + ",.'?!-;:/+@#$%&*()~_=<>[]{";

export const END_CODE = 63;
const END_TOKEN_BITS = 7; // 1 flag + 6-bit code
const CHAR_TOKEN_BITS = 7; // 1 flag + 6-bit code
const WORD_TOKEN_BITS = 9; // 1 flag + 8-bit word index

export type Token =
  | { kind: 'word'; index: number }
  | { kind: 'char'; code: number }
  | { kind: 'end' };

export function charCode(ch: string): number {
  if (ch.length !== 1) return -1;
  if (ch >= 'A' && ch <= 'Z') return ch.charCodeAt(0) - 65; // fold uppercase
  return ALPHABET.indexOf(ch);
}

/** True when (flag, code) is the end token. */
export function isEndToken(flag: number, code: number): boolean {
  return flag === 1 && code === END_CODE;
}

/** Bits written for a token list (9/word, 7/char, 7 for the end token). */
export function tokenBits(tokens: readonly Token[]): number {
  let total = 0;
  let hasEnd = false;
  for (const t of tokens) {
    if (t.kind === 'word') total += WORD_TOKEN_BITS;
    else total += CHAR_TOKEN_BITS; // char token or an explicit end token
    if (t.kind === 'end') hasEnd = true;
  }
  return total + (hasEnd ? 0 : END_TOKEN_BITS);
}

/**
 * Greedy wordlist matching (case-insensitive): the longest prefix of the
 * input that equals a wordlist entry becomes a word token; the next
 * character otherwise becomes a char token (FR11 folding applies).
 */
export function tokenise(input: string, words: readonly string[]): Err | Token[] {
  if (words.length > 256) {
    return err('value', `wordlist has ${words.length} entries, at most 256 supported`);
  }
  const lower = words.map((wd) => wd.toLowerCase());
  const indexByWord = new Map<string, number>();
  let maxLen = 0;
  for (let j = 0; j < lower.length; j++) {
    const wd = lower[j];
    if (wd.length > maxLen) maxLen = wd.length;
    for (const ch of wd) {
      if (charCode(ch) < 0) {
        return err('value', `wordlist entry '${wd}' contains unmappable character '${ch}'`);
      }
    }
    if (!indexByWord.has(wd)) indexByWord.set(wd, j);
  }
  const tokens: Token[] = [];
  let i = 0;
  const lowerInput = input.toLowerCase();
  while (i < input.length) {
    let matched = false;
    for (let len = maxLen; len >= 1; len--) {
      if (i + len > input.length) continue;
      const slice = lowerInput.slice(i, i + len);
      const idx = indexByWord.get(slice);
      if (idx !== undefined) {
        tokens.push({ kind: 'word', index: idx });
        i += len;
        matched = true;
        break;
      }
    }
    if (matched) continue;
    const ch = input[i];
    const code = charCode(ch);
    if (code < 0) {
      return err('value', `character '${ch}' (U+${ch.charCodeAt(0).toString(16)}) is not encodable`);
    }
    tokens.push({ kind: 'char', code });
    i++;
  }
  return tokens;
}

export function encodeText(value: string, words: readonly string[], w: BitWriter): WriteResult {
  const tokens = tokenise(value, words);
  if (isErr(tokens)) return tokens;
  for (const t of tokens) {
    if (t.kind === 'word') {
      const fe = w.write(0, 1);
      if (fe) return fe;
      const ie = w.write(t.index, 8);
      if (ie) return ie;
    } else if (t.kind === 'char') {
      const fe = w.write(1, 1);
      if (fe) return fe;
      const ce = w.write(t.code, 6);
      if (ce) return ce;
    }
  }
  // end token: flag 1, code 63
  const fe = w.write(1, 1);
  if (fe) return fe;
  return w.write(END_CODE, 6);
}

export function decodeText(r: BitReader, words: readonly string[]): DecodeResult<string> {
  const start = r.position;
  let out = '';
  for (;;) {
    const flag = r.read(1);
    if (isErr(flag)) return flag;
    if (flag === 0) {
      const index = r.read(8);
      if (isErr(index)) return index;
      if (index >= words.length) {
        return err('parse', `word index ${index} beyond ${words.length} entries`, start);
      }
      out += words[index];
    } else {
      const code = r.read(6);
      if (isErr(code)) return code;
      if (code === END_CODE) {
        return { value: out, bits: r.position - start };
      }
      out += ALPHABET[code];
    }
  }
}
