import { describe, it, expect } from 'vitest';
import {
  ALPHABET,
  charCode,
  isEndToken,
  END_CODE,
} from './text.ts';
import { tokenise, tokenBits, encodeText, decodeText } from './text.ts';
import { BitWriter, BitReader } from '../bits.ts';
import { isErr, isErrOf } from '../errors.ts';

const WORDS = ['the', 'a', 'and', 'ok', 'delayed'];

describe('text alphabet (FR10, FR11)', () => {
  it('has 63 characters plus the end code 63', () => {
    expect(ALPHABET.length).toBe(63);
    expect(END_CODE).toBe(63);
  });

  it('contains letters, space, digits and 26 punctuation marks', () => {
    for (const ch of 'abcdxyz 0123456789') expect(charCode(ch)).toBeGreaterThanOrEqual(0);
    for (const ch of ",.'?!-;:/+@#$%&*()~_=<>[]{") expect(charCode(ch)).toBeGreaterThanOrEqual(0);
    expect(charCode('{')).toBe(62);
    expect(charCode('a')).toBe(0);
    expect(charCode('z')).toBe(25);
    expect(charCode(' ')).toBe(26);
    expect(charCode('0')).toBe(27);
    expect(charCode('9')).toBe(36);
    expect(charCode(',')).toBe(37);
  });

  it('uppercase folds to lowercase (FR11)', () => {
    expect(charCode('A')).toBe(charCode('a'));
    expect(charCode('Z')).toBe(charCode('z'));
  });

  it('unmappable characters are rejected with a named character', () => {
    const e = tokenise('caf\u00e9', WORDS);
    expect(isErr(e)).toBe(true);
    if (isErr(e)) {
      expect(e.code).toBe('value');
      expect(e.detail).toContain('\u00e9');
    }
    const e2 = tokenise('a|b', WORDS);
    expect(isErrOf(e2, 'value')).toBe(true);
    if (isErr(e2)) expect(e2.detail).toContain('|');
  });

  it('end token is flag 1 with value 63 and unambiguous', () => {
    expect(isEndToken(1, 63)).toBe(true);
    expect(isEndToken(1, 62)).toBe(false);
    expect(isEndToken(0, 63)).toBe(false);
  });
});

describe('text token stream (FR10)', () => {
  it('greedy wordlist matching: longest word prefix becomes a word token', () => {
    const tokens = tokenise('the a okdelayed', WORDS);
    expect(isErr(tokens)).toBe(false);
    if (!isErr(tokens)) {
      expect(tokens.map((t) => t.kind)).toEqual([
        'word', // the
        'char', // space
        'word', // a
        'char', // space
        'word', // ok
        'word', // delayed
      ]);
      const w0 = tokens[0];
      if (w0.kind === 'word') expect(WORDS[w0.index]).toBe('the');
    }
  });

  it('token bits: 9 per word, 7 per char, plus the 7-bit end token', () => {
    expect(tokenBits([])).toBe(7);
    expect(tokenBits([{ kind: 'word', index: 5 }])).toBe(9 + 7);
    expect(tokenBits([{ kind: 'char', code: 26 }])).toBe(7 + 7);
    expect(tokenBits([{ kind: 'end' }])).toBe(7);
    expect(
      tokenBits([{ kind: 'word', index: 5 }, { kind: 'char', code: 26 }])
    ).toBe(9 + 7 + 7);
  });

  it('round trips a mixed string', () => {
    const s = 'the ok, 12:30?';
    const w = new BitWriter();
    expect(encodeText(s, WORDS, w)).toBeNull();
    const d = decodeText(new BitReader(w.bits()), WORDS);
    expect(isErr(d)).toBe(false);
    if (!isErr(d)) expect(d.value).toBe(s);
  });

  it('uppercase input decodes to its canonical lowercase form', () => {
    const w = new BitWriter();
    encodeText('THE OK!', WORDS, w);
    const d = decodeText(new BitReader(w.bits()), WORDS);
    if (isErr(d)) throw new Error('decode failed');
    expect(d.value).toBe('the ok!');
  });

  it('truncated stream reports a typed truncation error', () => {
    const w = new BitWriter();
    encodeText('the ok', WORDS, w);
    const bits = w.bits();
    // drop the last 7 bits (the end token)
    const e = decodeText(new BitReader(bits.slice(0, bits.length - 7)), WORDS);
    expect(isErr(e)).toBe(true);
  });
});
