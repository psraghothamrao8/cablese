import fc from 'fast-check';
import { describe, it, expect } from 'vitest';
import { BitWriter, type WriteResult } from './bits.ts';
import { isErr } from './errors.ts';
import { worstCaseWidth, type FieldSpec } from './width.ts';
import { encodeEnum, enumWidth } from './fields/enum.ts';
import { encodeFlags } from './fields/flags.ts';
import { encodeCounts } from './fields/counts.ts';
import { encodeInt } from './fields/int.ts';
import { encodeTime } from './fields/time.ts';
import { encodePosition } from './fields/position.ts';
import { encodeText } from './fields/text.ts';

const WORDS = ['a', 'the'];

function actualBits(spec: FieldSpec, value: unknown): number | null {
  const w = new BitWriter();
  let e: WriteResult = null;
  switch (spec.type) {
    case 'enum':
      e = encodeEnum({ n: spec.n }, value as number, w);
      break;
    case 'flags':
      e = encodeFlags({ n: spec.n }, value as boolean[], w);
      break;
    case 'counts':
      e = encodeCounts({ n: spec.n, max: spec.max }, value as { present: boolean[]; counts: number[] }, w);
      break;
    case 'int':
      e = encodeInt({ min: spec.min, max: spec.max, step: spec.step }, value as number, w);
      break;
    case 'time':
      e = encodeTime(value as { day: number; minutes: number }, w);
      break;
    case 'position':
      e = encodePosition(value as { lat: number; lon: number }, w);
      break;
    case 'text':
      e = encodeText(value as string, WORDS, w);
      break;
  }
  if (e !== null) return null;
  return w.length;
}

/** P6/FR13: the worst-case width formula matches brute-force bit counting. */
describe('P-width formula', () => {
  it('enum: max actual bits over all indices equals the formula', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 32 }), (n) => {
        let max = 0;
        for (let i = 0; i < n; i++) {
          const w = new BitWriter();
          if (isErr(encodeEnum({ n }, i, w))) return false;
          max = Math.max(max, w.length);
        }
        return max === enumWidth(n) && enumWidth(n) === worstCaseWidth({ type: 'enum', n });
      })
    );
  });

  it('flags: max actual bits over all selections equals n (n <= 12)', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 12 }), (n) => {
        let max = 0;
        for (let mask = 0; mask < 2 ** n; mask++) {
          const sel = Array.from({ length: n }, (_, i) => ((mask >> i) & 1) === 1);
          const w = new BitWriter();
          if (isErr(encodeFlags({ n }, sel, w))) return false;
          max = Math.max(max, w.length);
        }
        return max === n && n === worstCaseWidth({ type: 'flags', n });
      })
    );
  });

  it('counts: worst case (all present, max count) equals the formula', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 4 }), fc.integer({ min: 0, max: 15 }), (n, max) => {
        const value = {
          present: Array.from({ length: n }, () => true),
          counts: Array.from({ length: n }, () => max),
        };
        const w = new BitWriter();
        if (isErr(encodeCounts({ n, max }, value, w))) return false;
        return w.length === worstCaseWidth({ type: 'counts', n, max });
      })
    );
  });

  it('int: max actual bits over the grid equals the formula', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: -500, max: 500 }),
        fc.integer({ min: 0, max: 300 }),
        fc.oneof(fc.constant(1), fc.integer({ min: 2, max: 10 })),
        (min, span, step) => {
          const spec = { min, max: min + span, step };
          const count = Math.floor((spec.max - spec.min) / step) + 1;
          const bound = worstCaseWidth({ type: 'int', min: spec.min, max: spec.max, step });
          if (bound > 32) return true;
          let max = 0;
          for (let k = 0; k < count; k++) {
            const w = new BitWriter();
            if (isErr(encodeInt(spec, spec.min + k * step, w))) return false;
            max = Math.max(max, w.length);
          }
          return max === bound;
        }
      )
    );
  });

  it('time and position are constant-width', () => {
    const wt = new BitWriter();
    encodeTime({ day: 3, minutes: 600 }, wt);
    expect(wt.length).toBe(worstCaseWidth({ type: 'time' }));
    const wp = new BitWriter();
    encodePosition({ lat: 12, lon: 34 }, wp);
    expect(wp.length).toBe(worstCaseWidth({ type: 'position' }));
  });

  it('text: worst case is 9 bits per char (single-char words) plus the end token', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 12 }), (maxChars) => {
        const bound = worstCaseWidth({ type: 'text', maxChars });
        // every char a single-char word token (9 bits) plus the end token
        let max = 0;
        const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
        for (let i = 0; i < chars.length; i++) {
          const s = chars[i].repeat(maxChars);
          const bits = actualBits({ type: 'text', maxChars }, s);
          if (bits === null) return false;
          max = Math.max(max, bits);
        }
        return max === bound;
      })
    );
  });
});
