// Encode a Message to a codegram and parse a symbol string back (no repair here).
import { BitReader, type WriteResult } from '../codec/bits.ts';
import { decode as decodeBase32, encodeBits, groups } from '../codec/base32.ts';
import { pack, unpack, MIN_BITS } from '../codec/envelope.ts';
import { err, isErr, type Err } from '../codec/errors.ts';
import { renderWords } from '../codec/spoken.ts';
import { tokenise, charCode } from '../codec/fields/text.ts';
import { envelopeBound } from '../codec/width.ts';
import { CODEBOOK, TEMPLATES_BY_ID, TEMPLATES_BY_KEY, WORDS } from './load.ts';
import { decodeField, encodeField, fieldSpec } from './fields.ts';
import type { BitSpan, DecodeError, Encoded, Field, FieldValue, Message, Template } from './types.ts';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const isObj = (v: unknown): v is Record<string, any> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v);

function checkField(f: Field, value: FieldValue): string | null {
  const v = value as any;
  const opts = f.options ?? [];
  const keys = new Set(opts.map((o) => o.key));
  switch (f.type) {
    case 'enum':
      return typeof v === 'string' && keys.has(v) ? null : `${f.key}: choose one of ${[...keys].join(', ')}`;
    case 'flags': {
      if (!Array.isArray(v)) return `${f.key}: expected a list of options`;
      if (new Set(v).size !== v.length) return `${f.key}: an option is listed twice`;
      const bad = v.find((x) => !keys.has(x as string));
      return bad === undefined ? null : `${f.key}: unknown option ${String(bad)}`;
    }
    case 'counts': {
      if (!isObj(v)) return `${f.key}: expected item counts`;
      for (const [k, n] of Object.entries(v)) {
        if (!keys.has(k)) return `${f.key}: unknown item ${k}`;
        if (!isInt(n) || n < 0 || n > f.max!) return `${f.key}: ${k} must be a whole number from 0 to ${f.max}`;
      }
      return null;
    }
    case 'int': {
      const step = f.step ?? 1;
      if (!isInt(v) || v < f.min! || v > f.max!) return `${f.key}: must be a whole number from ${f.min} to ${f.max}`;
      return (v - f.min!) % step === 0 ? null : `${f.key}: must be a multiple of ${step} from ${f.min}`;
    }
    case 'time': {
      if (!isObj(v) || !isInt(v.day) || !isInt(v.minutes)) return `${f.key}: expected a day offset and minutes`;
      if (v.day < 0 || v.day > 7) return `${f.key}: day offset must be 0 to 7`;
      if (v.minutes < 0 || v.minutes > 1425 || v.minutes % 15 !== 0) return `${f.key}: time must be a quarter hour`;
      return null;
    }
    case 'position': {
      if (!isObj(v) || typeof v.lat !== 'number' || typeof v.lon !== 'number') return `${f.key}: expected latitude and longitude`;
      if (!Number.isFinite(v.lat) || v.lat < -90 || v.lat > 90) return `${f.key}: latitude must be between -90 and 90`;
      if (!Number.isFinite(v.lon) || v.lon < -180 || v.lon > 180) return `${f.key}: longitude must be between -180 and 180`;
      return null;
    }
    case 'text': {
      if (typeof v !== 'string') return `${f.key}: expected text`;
      if ([...v].length > f.maxChars!) return `${f.key}: at most ${f.maxChars} characters`;
      const bad = [...v].find((ch) => charCode(ch) < 0);
      if (bad !== undefined) return `${f.key}: the character "${bad}" cannot be sent`;
      return isErr(tokenise(v, WORDS)) ? `${f.key}: cannot be encoded` : null;
    }
  }
}

export function validate(m: Message): string[] {
  if (!isObj(m) || typeof m.template !== 'string' || !isObj(m.values)) return ['message: expected { template, values }'];
  const t = TEMPLATES_BY_KEY.get(m.template);
  if (!t) return [`template: unknown template ${m.template}`];
  const problems: string[] = [];
  const known = new Set(t.fields.map((f) => f.key));
  for (const k of Object.keys(m.values)) if (!known.has(k)) problems.push(`${k}: not a field of ${t.key}`);
  for (const f of t.fields) {
    const v = m.values[f.key];
    if (v === undefined) {
      if (!f.optional) problems.push(`${f.key}: required`);
      continue;
    }
    const p = checkField(f, v);
    if (p) problems.push(p);
  }
  return problems;
}

/** Worst-case packed length in bits for a template (P6 bound). */
export function templateBound(t: Template): number {
  const b = envelopeBound(t.fields.map((f) => ({ spec: fieldSpec(f), optional: !!f.optional })));
  if (isErr(b)) throw new Error(b.detail);
  return b;
}

export function encode(m: Message): Encoded {
  const problems = validate(m);
  if (problems.length) throw new Error(`invalid message: ${problems.join('; ')}`);
  const t = TEMPLATES_BY_KEY.get(m.template)!;
  const spans: BitSpan[] = [{ field: '#version', start: 0, end: 4 }, { field: '#template', start: 4, end: 9 }];
  let payloadEnd = 9;
  const packed = pack(CODEBOOK.version, t.id, (w): WriteResult => {
    for (const f of t.fields) {
      const v = m.values[f.key];
      const start = w.length;
      if (f.optional) {
        const pe = w.write(v === undefined ? 0 : 1, 1);
        if (pe) return pe;
      }
      if (v !== undefined) {
        const fe = encodeField(f, v, w);
        if (fe) return fe;
      }
      spans.push({ field: f.key, start, end: w.length });
    }
    payloadEnd = w.length;
    return null;
  });
  if (isErr(packed)) throw new Error(`encode failed: ${packed.detail}`);
  spans.push({ field: '#crc', start: payloadEnd, end: payloadEnd + 16 });
  const compact = encodeBits(packed.bits);
  const spoken = renderWords(packed.bits);
  if (isErr(compact) || isErr(spoken)) throw new Error('encode failed: rendering');
  return { bits: payloadEnd + 16, compact, compactGroups: groups(compact, 5), spoken, spans, charsPerGroup: 5 };
}

export type Parsed =
  | { ok: true; message: Message; version: number }
  | { ok: false; error: DecodeError; detail: string; at?: number };

function readBits(bits: readonly number[], from: number, n: number): number {
  let v = 0;
  for (let i = from; i < from + n; i++) v = (v << 1) | bits[i];
  return v;
}

const fail = (error: DecodeError, detail: string, at?: number): Parsed => ({ ok: false, error, detail, at });

function mapErr(e: Err): Parsed {
  if (e.code === 'truncated') return fail('truncated', e.detail, e.at);
  if (e.code === 'bad_symbol') return fail('bad_symbol', e.detail, e.at);
  return fail('crc', e.code === 'crc' ? 'the check digits do not match: the codegram was garbled in transit' : `the codegram does not parse (${e.detail})`, e.at);
}

/** Parse a normalised compact symbol string. Never throws. */
export function parseSymbols(symbols: string): Parsed {
  try {
    if (symbols.length === 0) return fail('empty', 'nothing to decode');
    const bits = decodeBase32(symbols);
    if (isErr(bits)) return mapErr(bits);
    if (bits.length < MIN_BITS) return fail('truncated', `a codegram has at least ${MIN_BITS / 5} symbols; got ${symbols.length}`);
    const version = readBits(bits, 0, 4);
    if (version !== CODEBOOK.version) return fail('unknown_version', `codebook version ${version} is not known to this app (it has version ${CODEBOOK.version})`, 0);
    const t = TEMPLATES_BY_ID.get(readBits(bits, 4, 5));
    if (!t) return fail('unknown_template', `template ${readBits(bits, 4, 5)} is not in codebook version ${version}`, 0);
    const res = unpack(bits, (r: BitReader) => {
      const values: Record<string, FieldValue> = {};
      for (const f of t.fields) {
        if (f.optional) {
          const p = r.read(1);
          if (isErr(p)) return p;
          if (p === 0) continue;
        }
        const v = decodeField(f, r);
        if (isErr(v)) return v;
        values[f.key] = v;
      }
      return values;
    });
    if (isErr(res)) return mapErr(res);
    return { ok: true, message: { template: t.key, values: res.value }, version };
  } catch (e) {
    return fail('crc', `the codegram does not parse (${(e as Error).message})`);
  }
}

export { err };
