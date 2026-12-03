// Public types of the codec API (docs/CODEC_API.md). Shapes match src/ui/types.ts.
export type Lang = 'en' | 'es' | 'fr' | 'hi';
export type Labels = Record<Lang, string>;

export interface Option { key: string; label: Labels }
export type FieldType = 'enum' | 'flags' | 'counts' | 'int' | 'time' | 'position' | 'text';
export interface Field {
  key: string;
  type: FieldType;
  label: Labels;
  optional?: boolean;
  options?: Option[];
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  maxChars?: number;
}
export interface Template { id: number; key: string; title: Labels; summary: Labels; fields: Field[] }

export type TimeValue = { day: number; minutes: number };
export type PositionValue = { lat: number; lon: number };
export type FieldValue = string | string[] | number | Record<string, number> | TimeValue | PositionValue;
export interface Message { template: string; values: Record<string, FieldValue> }

export interface BitSpan { field: string; start: number; end: number }
export interface Encoded {
  bits: number;
  compact: string;
  compactGroups: string[];
  spoken: string[];
  spans: BitSpan[];
  charsPerGroup: number;
}
export interface Repair { index: number; from: string; to: string; kind: 'substitution' | 'transposition'; message: Message }
export type DecodeError = 'empty' | 'bad_symbol' | 'unknown_version' | 'unknown_template' | 'crc' | 'truncated';
export type DecodeResult =
  | { ok: true; message: Message; version: number; repaired?: Repair }
  | { ok: false; error: DecodeError; detail: string; at?: number; repairs: Repair[] };
export interface Rendered { title: string; lines: { label: string; value: string; verbatim?: boolean }[] }

export interface Codebook {
  version: number;
  languages: Lang[];
  ui: Record<string, Labels>;
  templates: Template[];
}
