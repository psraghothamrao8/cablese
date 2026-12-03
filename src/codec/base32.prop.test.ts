import fc from 'fast-check';
import { describe, it } from 'vitest';
import { encodeBits, decode } from './base32.ts';
import { isErr } from './errors.ts';

const bitsArb = fc
  .array(fc.constantFrom(0, 1), { maxLength: 250 })
  .map((a) => a.slice(0, Math.floor(a.length / 5) * 5));

/** P2: random bit streams of length multiple of 5 round trip. */
describe('P2 base-32 round trip', () => {
  it('decode(encode(bits)) returns the same bits', () => {
    fc.assert(
      fc.property(bitsArb, (bits) => {
        const s = encodeBits(bits);
        if (isErr(s)) return false;
        const d = decode(s);
        if (isErr(d)) return false;
        return d.length === bits.length && d.every((b, i) => b === bits[i]);
      })
    );
  });

  it('mangled renderings (case, spaces, dashes, O/I/L confusables) decode to the same bits', () => {
    const mangleArb = fc.array(fc.constantFrom('lower', 'space', 'dash', 'O0', 'I1', 'L1', 'none'), {
      minLength: 0,
      maxLength: 60,
    });
    fc.assert(
      fc.property(bitsArb, mangleArb, (bits, ops) => {
        const s = encodeBits(bits) as string;
        let mangled = '';
        for (let i = 0; i < s.length; i++) {
          const op = ops[i % Math.max(1, ops.length)] ?? 'none';
          let c = s[i];
          switch (op) {
            case 'lower':
              c = c.toLowerCase();
              break;
            case 'space':
              c = i % 2 === 0 ? c.toLowerCase() : c;
              mangled += c + ' ';
              continue;
            case 'dash':
              mangled += c.toLowerCase() + '-';
              continue;
            case 'O0':
              if (c === '0') c = 'O';
              break;
            case 'I1':
              if (c === '1') c = 'I';
              break;
            case 'L1':
              if (c === '1') c = 'L';
              break;
            default:
              break;
          }
          mangled += c;
        }
        const d = decode(mangled);
        if (isErr(d)) return false;
        return d.length === bits.length && d.every((b, i) => b === bits[i]);
      })
    );
  });

  it('round trip never throws for any random string (P4, symbol level)', () => {
    fc.assert(
      fc.property(fc.string({ maxLength: 30 }), (s) => {
        const d = decode(s);
        if (isErr(d)) {
          return d.code === 'bad_symbol' && typeof d.at === 'number';
        }
        return d.length % 5 === 0;
      })
    );
  });
});
