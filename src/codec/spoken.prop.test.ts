import fc from 'fast-check';
import { describe, it } from 'vitest';
import { renderWords, parseSpoken } from './spoken.ts';
import { encodeBits, decode as base32Decode } from './base32.ts';
import { isErr } from './errors.ts';

const bitsArb = fc
  .array(fc.constantFrom(0, 1), { maxLength: 250 })
  .map((a) => a.slice(0, Math.floor(a.length / 5) * 5));

/** P3 at the group level: compact group <-> spoken word carry the same bits (FR21). */
describe('P3 spoken/compact bit equivalence', () => {
  it('parseSpoken(renderWords(bits)) returns the same bits', () => {
    fc.assert(
      fc.property(bitsArb, (bits) => {
        const words = renderWords(bits);
        if (isErr(words)) return false;
        const parsed = parseSpoken(words.join(' '));
        if (isErr(parsed)) return false;
        return parsed.length === bits.length && parsed.every((b, i) => b === bits[i]);
      })
    );
  });

  it('case-insensitive spoken renderings decode to the same bits', () => {
    fc.assert(
      fc.property(bitsArb, fc.integer({ min: 0, max: 2 }), (bits, mode) => {
        const words = renderWords(bits);
        if (isErr(words)) return false;
        const text =
          mode === 0
            ? words.join(' ').toUpperCase()
            : mode === 1
              ? words.join(' ').toLowerCase()
              : words.map((wd, i) => (i % 2 === 0 ? wd.toUpperCase() : wd.toLowerCase())).join(' ');
        const parsed = parseSpoken(text);
        if (isErr(parsed)) return false;
        return parsed.length === bits.length && parsed.every((b, i) => b === bits[i]);
      })
    );
  });

  it('compact and spoken renderings decode to identical bits (FR21)', () => {
    fc.assert(
      fc.property(bitsArb, (bits) => {
        const compact = encodeBits(bits);
        if (isErr(compact)) return false;
        const words = renderWords(bits);
        if (isErr(words)) return false;
        const spokenBits = parseSpoken(words.join(' '));
        const compactBits = base32Decode(compact);
        if (isErr(spokenBits) || isErr(compactBits)) return false;
        if (spokenBits.length !== compactBits.length) return false;
        return spokenBits.every((b, i) => b === compactBits[i]);
      })
    );
  });

  it('decode of arbitrary text never throws (P4, symbol level)', () => {
    fc.assert(
      fc.property(fc.string({ maxLength: 30 }), (s) => {
        const r = parseSpoken(s);
        return isErr(r) || r.length % 5 === 0;
      })
    );
  });
});
