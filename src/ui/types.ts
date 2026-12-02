// Shapes of codebook/v1.json as the UI sees them.
export type Lang = 'en' | 'es' | 'fr' | 'hi';
export type Labels = Record<Lang, string>;

export interface Option { key: string; label: Labels }
export interface Field {
  key: string;
  type: 'enum' | 'flags' | 'counts' | 'int' | 'time' | 'position' | 'text';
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

export type FieldValue =
  | string
  | string[]
  | number
  | Record<string, number>
  | { day: number; minutes: number }
  | { lat: number; lon: number };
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
export type DecodeResult =
  | { ok: true; message: Message; version: number; repaired?: Repair }
  | { ok: false; error: string; detail: string; at?: number; repairs: Repair[] };
export interface Rendered { title: string; lines: { label: string; value: string; verbatim?: boolean }[] }
