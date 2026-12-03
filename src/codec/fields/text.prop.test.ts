import fc from 'fast-check';
import { describe, it } from 'vitest';
import { BitWriter, BitReader } from '../bits.ts';
import { isErr } from '../errors.ts';
import { tokenise, tokenBits, encodeText, decodeText, ALPHABET } from './text.ts';

const WORDS = ['the', 'a', 'and', 'or', 'but', 'not', 'is', 'are', 'ok', 'delayed', 'route', 'safe'];

const charArb = fc.constantFrom(...ALPHABET.split(''));
const encodableArb = fc.string({ minLength: 0, maxLength: 40 }).chain((s) => {
  const filtered = Array.from(s).filter((c) => ALPHABET.includes(c));
  return fc.constant(filtered.join(''));
});

/** FR10/FR11 property: encodable strings round trip exactly. */
describe('P-text round trip', () => {
  it('random alphabet strings round trip verbatim', () => {
    fc.assert(
      fc.property(encodableArb, (s) => {
        const w = new BitWriter();
        if (isErr(encodeText(s, WORDS, w))) return false;
        const d = decodeText(new BitReader(w.bits()), WORDS);
        if (isErr(d)) return false;
        return d.value === s;
      })
    );
  });

  it('tokenised bit length matches the formula (9/word, 7/char, 7 end)', () => {
    fc.assert(
      fc.property(fc.array(charArb, { maxLength: 30 }), (chars) => {
        const s = chars.join('');
        const tokens = tokenise(s, WORDS);
        if (isErr(tokens)) return false;
        const expected = tokenBits(tokens);
        const w = new BitWriter();
        if (isErr(encodeText(s, WORDS, w))) return false;
        return w.length === expected;
      })
    );
  });

  it('uppercase input decodes to the lowercase canonical form', () => {
    fc.assert(
      fc.property(encodableArb, (s) => {
        const upper = Array.from(s)
          .map((c) => (/[a-z]/.test(c) ? c.toUpperCase() : c))
          .join('');
        const w = new BitWriter();
        if (isErr(encodeText(upper, WORDS, w))) return false;
        const d = decodeText(new BitReader(w.bits()), WORDS);
        if (isErr(d)) return false;
        return d.value === s;
      })
    );
  });
});
