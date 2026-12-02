# Codec public API (contract between the codec and the UI / MCP server)

The UI (`src/ui/`) and the MCP server (`mcp/`) import only from `src/codebook/index.ts`. The codec-core, codebook-v1 and mutilation-repair specs must provide exactly these exports, so the UI can be built in parallel.

```ts
// src/codebook/index.ts
export type Lang = 'en' | 'es' | 'fr' | 'hi';

/** Values keyed by field key. Absent optional fields are simply missing.
 *  enum: option key (string)           flags: option keys (string[])
 *  counts: Record<optionKey, number>   int: number
 *  time: { day: number /*0..7*\/, minutes: number /*0..1425, multiple of 15*\/ }
 *  position: { lat: number, lon: number }   text: string */
export type FieldValue = string | string[] | number | Record<string, number> | { day: number; minutes: number } | { lat: number; lon: number };
export interface Message { template: string; values: Record<string, FieldValue> }

export interface BitSpan { field: string | '#version' | '#template' | '#crc'; start: number; end: number } // [start, end) in bits

export interface Encoded {
  bits: number;            // payload bits including CRC
  compact: string;         // Crockford base-32, no separators
  compactGroups: string[]; // compact split into groups of 5
  spoken: string[];        // pronounceable code words, same bits
  spans: BitSpan[];        // which bits carry which field (for hover highlighting)
  charsPerGroup: number;   // 5 for compact
}

export type DecodeResult =
  | { ok: true; message: Message; version: number; repaired?: Repair }
  | { ok: false; error: 'empty' | 'bad_symbol' | 'unknown_version' | 'unknown_template' | 'crc' | 'truncated'; detail: string; at?: number; repairs: Repair[] };

export interface Repair { index: number; from: string; to: string; kind: 'substitution' | 'transposition'; message: Message }

export function listTemplates(): Template[];             // from codebook/v1.json
export function encode(m: Message): Encoded;             // throws only on invalid Message (validate first)
export function validate(m: Message): string[];          // human-readable problems, empty if valid
export function decode(input: string): DecodeResult;     // accepts compact (any case, spaces, dashes, O->0, I/L->1) or spoken words; never throws
export function render(m: Message, lang: Lang): { title: string; lines: { label: string; value: string; verbatim?: boolean }[] };
export function plainText(m: Message, lang: Lang): string; // the report as a normal sentence-per-line text, used for the "plain English is N characters" comparison
```

Notes
- `decode` repairs automatically when exactly one single-character substitution or adjacent transposition makes the CRC pass and the payload parse; then `ok: true` with `repaired`. If several repairs are possible, `ok: false, error: 'crc'` with all candidates in `repairs`.
- `spans` lets the UI light up the code group(s) that carry a field: group g covers bits [g*25, g*25+25) in compact form.
