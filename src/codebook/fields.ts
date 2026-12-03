// Message value <-> codec-core field codecs, one switch per field type.
import { BitReader, BitWriter, type WriteResult } from '../codec/bits.ts';
import { err, isErr, type Err } from '../codec/errors.ts';
import { encodeEnum, decodeEnum } from '../codec/fields/enum.ts';
import { encodeFlags, decodeFlags } from '../codec/fields/flags.ts';
import { encodeCounts, decodeCounts } from '../codec/fields/counts.ts';
import { encodeInt, decodeInt } from '../codec/fields/int.ts';
import { encodeTime, decodeTime } from '../codec/fields/time.ts';
import { encodePosition, decodePosition } from '../codec/fields/position.ts';
import { encodeText, decodeText } from '../codec/fields/text.ts';
import type { FieldSpec } from '../codec/width.ts';
import { WORDS } from './load.ts';
import type { Field, FieldValue, PositionValue, TimeValue } from './types.ts';

export function fieldSpec(f: Field): FieldSpec {
  switch (f.type) {
    case 'enum': return { type: 'enum', n: f.options!.length };
    case 'flags': return { type: 'flags', n: f.options!.length };
    case 'counts': return { type: 'counts', n: f.options!.length, max: f.max! };
    case 'int': return { type: 'int', min: f.min!, max: f.max!, step: f.step };
    case 'time': return { type: 'time' };
    case 'position': return { type: 'position' };
    case 'text': return { type: 'text', maxChars: f.maxChars! };
  }
}

const round5 = (x: number) => Math.round(x * 1e5) / 1e5;

export function encodeField(f: Field, v: FieldValue, w: BitWriter): WriteResult {
  const opts = f.options ?? [];
  switch (f.type) {
    case 'enum':
      return encodeEnum({ n: opts.length }, opts.findIndex((o) => o.key === v), w);
    case 'flags': {
      const set = new Set(v as string[]);
      return encodeFlags({ n: opts.length }, opts.map((o) => set.has(o.key)), w);
    }
    case 'counts': {
      const rec = v as Record<string, number>;
      const present = opts.map((o) => Object.prototype.hasOwnProperty.call(rec, o.key));
      const counts = opts.map((o) => rec[o.key] ?? 0);
      return encodeCounts({ n: opts.length, max: f.max! }, { present, counts }, w);
    }
    case 'int':
      return encodeInt({ min: f.min!, max: f.max!, step: f.step }, v as number, w);
    case 'time':
      return encodeTime(v as TimeValue, w);
    case 'position':
      return encodePosition(v as PositionValue, w);
    case 'text':
      return encodeText(v as string, WORDS, w);
  }
}

export function decodeField(f: Field, r: BitReader): FieldValue | Err {
  const opts = f.options ?? [];
  switch (f.type) {
    case 'enum': {
      const d = decodeEnum({ n: opts.length }, r);
      if (isErr(d)) return d;
      if (d.value >= opts.length) return err('parse', `${f.key}: option ${d.value} out of range`);
      return opts[d.value].key;
    }
    case 'flags': {
      const d = decodeFlags({ n: opts.length }, r);
      if (isErr(d)) return d;
      return opts.filter((_, i) => d.value[i]).map((o) => o.key);
    }
    case 'counts': {
      const d = decodeCounts({ n: opts.length, max: f.max! }, r);
      if (isErr(d)) return d;
      const rec: Record<string, number> = {};
      opts.forEach((o, i) => { if (d.value.present[i]) rec[o.key] = d.value.counts[i]; });
      return rec;
    }
    case 'int': {
      const d = decodeInt({ min: f.min!, max: f.max!, step: f.step }, r);
      return isErr(d) ? d : d.value;
    }
    case 'time': {
      const d = decodeTime(r);
      return isErr(d) ? d : d.value;
    }
    case 'position': {
      const d = decodePosition(r);
      return isErr(d) ? d : { lat: round5(d.value.lat), lon: round5(d.value.lon) };
    }
    case 'text': {
      const d = decodeText(r, WORDS);
      return isErr(d) ? d : d.value;
    }
  }
}
