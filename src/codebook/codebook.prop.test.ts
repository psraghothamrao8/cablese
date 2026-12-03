import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { decode, encode, listTemplates, templateBound, validate } from './index.ts';
import { messageArb, messageArbFor } from './arbitraries.ts';

describe('codebook-v1 correctness properties', () => {
  it('P3 round trip: decode(encode(m).compact) returns m for every template', () => {
    fc.assert(
      fc.property(messageArb, (m) => {
        expect(validate(m)).toEqual([]);
        const r = decode(encode(m).compact);
        expect(r.ok).toBe(true);
        if (r.ok) {
          expect(r.repaired).toBeUndefined();
          expect(r.message).toEqual(m);
        }
      }),
      { numRuns: 300 }
    );
  });

  it('P2 compact and spoken renderings decode to the same message', () => {
    fc.assert(
      fc.property(messageArb, (m) => {
        const e = encode(m);
        const a = decode(e.compact);
        const b = decode(e.spoken.join(' '));
        expect(b).toEqual(a);
      }),
      { numRuns: 150 }
    );
  });

  it('compact input tolerates case, spaces, dashes and O/I/L look-alikes', () => {
    fc.assert(
      fc.property(messageArb, (m) => {
        const e = encode(m);
        const messy = e.compactGroups.join(' - ').toLowerCase().replace(/0/g, 'o').replace(/1/g, 'l');
        const r = decode(messy);
        expect(r.ok && r.message).toEqual(m);
      }),
      { numRuns: 100 }
    );
  });

  it('P4 decode never throws and always returns a typed result', () => {
    fc.assert(
      fc.property(fc.string({ maxLength: 60 }), (s) => {
        const r = decode(s);
        expect(typeof r.ok).toBe('boolean');
        if (!r.ok) expect(Array.isArray(r.repairs)).toBe(true);
      }),
      { numRuns: 500 }
    );
  });

  it('P6 encoded length never exceeds the template bound', () => {
    for (const t of listTemplates()) {
      const bound = templateBound(t);
      fc.assert(
        fc.property(messageArbFor(t), (m) => {
          const e = encode(m);
          expect(e.compact.length * 5).toBeLessThanOrEqual(bound);
          expect(e.bits).toBeLessThanOrEqual(bound);
        }),
        { numRuns: 60 }
      );
    }
  });

  it('spans cover the payload in order without gaps', () => {
    fc.assert(
      fc.property(messageArb, (m) => {
        const e = encode(m);
        let at = 0;
        for (const s of e.spans) {
          expect(s.start).toBe(at);
          at = s.end;
        }
        expect(at).toBe(e.bits);
      }),
      { numRuns: 100 }
    );
  });
});
