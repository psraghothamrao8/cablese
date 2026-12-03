// fast-check generators for valid Messages, one per template (test support).
import fc from 'fast-check';
import { ALPHABET } from '../codec/fields/text.ts';
import { CODEBOOK } from './load.ts';
import type { Field, FieldValue, Message, Template } from './types.ts';

const round5 = (x: number) => Math.round(x * 1e5) / 1e5;
const LAT_MAX = 2 ** 21 - 1;
const LON_MAX = 2 ** 22 - 1;
const TEXT_CHARS = [...ALPHABET];

export function fieldArb(f: Field): fc.Arbitrary<FieldValue> {
  const keys = (f.options ?? []).map((o) => o.key);
  switch (f.type) {
    case 'enum':
      return fc.constantFrom(...keys);
    case 'flags':
      return fc.array(fc.boolean(), { minLength: keys.length, maxLength: keys.length }).map((bs) => keys.filter((_, i) => bs[i]));
    case 'counts':
      return fc
        .array(fc.option(fc.integer({ min: 0, max: f.max! }), { nil: undefined }), { minLength: keys.length, maxLength: keys.length })
        .map((ns) => Object.fromEntries(keys.flatMap((k, i) => (ns[i] === undefined ? [] : [[k, ns[i] as number]]))));
    case 'int': {
      const step = f.step ?? 1;
      return fc.integer({ min: 0, max: Math.floor((f.max! - f.min!) / step) }).map((i) => f.min! + i * step);
    }
    case 'time':
      return fc.record({ day: fc.integer({ min: 0, max: 7 }), minutes: fc.integer({ min: 0, max: 95 }).map((q) => q * 15) });
    case 'position':
      return fc.record({
        lat: fc.integer({ min: 0, max: LAT_MAX }).map((i) => round5((i / LAT_MAX) * 180 - 90)),
        lon: fc.integer({ min: 0, max: LON_MAX }).map((i) => round5((i / LON_MAX) * 360 - 180)),
      });
    case 'text':
      return fc.array(fc.constantFrom(...TEXT_CHARS), { maxLength: f.maxChars! }).map((cs) => cs.join(''));
  }
}

export function messageArbFor(t: Template): fc.Arbitrary<Message> {
  const parts: Record<string, fc.Arbitrary<FieldValue | undefined>> = {};
  for (const f of t.fields) parts[f.key] = f.optional ? fc.option(fieldArb(f), { nil: undefined }) : fieldArb(f);
  return fc.record(parts).map((vals) => ({
    template: t.key,
    values: Object.fromEntries(Object.entries(vals).filter(([, v]) => v !== undefined)) as Record<string, FieldValue>,
  }));
}

export const messageArb: fc.Arbitrary<Message> = fc.oneof(...CODEBOOK.templates.map(messageArbFor));
