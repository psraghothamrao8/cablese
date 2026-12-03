import fc from 'fast-check';
import { describe, it, expect } from 'vitest';
import { pack, unpack } from './envelope.ts';
import { encodeEnum, decodeEnum } from './fields/enum.ts';
import { encodeInt, decodeInt } from './fields/int.ts';
import { encodeBits, decode as base32Decode, groups } from './base32.ts';
import { renderWords, parseSpoken } from './spoken.ts';
import { envelopeBound } from './width.ts';
import { BitWriter, BitReader } from './bits.ts';
import { isErr } from './errors.ts';

interface Values {
  enumIndex: number;
  int: number;
}

const valuesArb = fc.record({
  version: fc.integer({ min: 0, max: 15 }),
  templateId: fc.integer({ min: 0, max: 31 }),
  enumIndex: fc.integer({ min: 0, max: 3 }),
  int: fc.integer({ min: 0, max: 7 }),
});

function writeValues(v: Values) {
  return (w: BitWriter) => {
    const e1 = encodeEnum({ n: 4 }, v.enumIndex, w);
    if (e1) return e1;
    return encodeInt({ min: 0, max: 7 }, v.int, w);
  };
}

function readValues(r: BitReader) {
  const d1 = decodeEnum({ n: 4 }, r);
  if (isErr(d1)) return d1;
  const d2 = decodeInt({ min: 0, max: 7 }, r);
  if (isErr(d2)) return d2;
  return { enumIndex: d1.value, int: d2.value } satisfies Values;
}

describe('P-envelope', () => {
  it('pack/unpack round trips random messages', () => {
    fc.assert(
      fc.property(valuesArb, (v) => {
        const p = pack(v.version, v.templateId, writeValues(v));
        if (isErr(p)) return false;
        const u = unpack<Values>(p.bits, readValues);
        if (isErr(u)) return false;
        return (
          u.version === v.version &&
          u.templateId === v.templateId &&
          u.value.enumIndex === v.enumIndex &&
          u.value.int === v.int
        );
      })
    );
  });

  it('packed length is a multiple of 5 and within the computed bound (P6 shape)', () => {
    fc.assert(
      fc.property(valuesArb, (v) => {
        const p = pack(v.version, v.templateId, writeValues(v));
        if (isErr(p)) return false;
        if (p.bits.length % 5 !== 0) return false;
        const bound = envelopeBound([
          { spec: { type: 'enum', n: 4 }, optional: false },
          { spec: { type: 'int', min: 0, max: 7 }, optional: false },
        ]);
        if (isErr(bound)) return false;
        return p.bits.length <= bound;
      })
    );
  });

  it('compact and spoken renderings decode to identical bits and messages (P3)', () => {
    fc.assert(
      fc.property(valuesArb, (v) => {
        const p = pack(v.version, v.templateId, writeValues(v));
        if (isErr(p)) return false;
        const compact = encodeBits(p.bits);
        if (isErr(compact)) return false;
        const words = renderWords(p.bits);
        if (isErr(words)) return false;
        const spokenBits = parseSpoken(words.join(' '));
        if (isErr(spokenBits)) return false;
        const compactBits = base32Decode(compact);
        if (isErr(compactBits)) return false;
        if (spokenBits.length !== compactBits.length) return false;
        if (!spokenBits.every((b, i) => b === compactBits[i])) return false;
        const u1 = unpack<Values>(compactBits, readValues);
        const u2 = unpack<Values>(spokenBits, readValues);
        if (isErr(u1) || isErr(u2)) return false;
        return u1.value.enumIndex === u2.value.enumIndex && u1.value.int === u2.value.int;
      })
    );
  });

  it('compact splits into groups of at most 5 symbols', () => {
    fc.assert(
      fc.property(valuesArb, (v) => {
        const p = pack(v.version, v.templateId, writeValues(v));
        if (isErr(p)) return false;
        const compact = encodeBits(p.bits);
        if (isErr(compact)) return false;
        const gs = groups(compact);
        if (gs.join('') !== compact) return false;
        for (let i = 0; i < gs.length - 1; i++) {
          if (gs[i].length !== 5) return false;
        }
        return gs[gs.length - 1].length >= 1 && gs[gs.length - 1].length <= 5;
      })
    );
    expect(true).toBe(true);
  });
});
