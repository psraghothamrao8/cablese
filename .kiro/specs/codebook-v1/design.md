# codebook-v1 — Design

## Modules

```
src/codebook/
  index.ts        the exact public API of docs/CODEC_API.md (only import
                  target for ui/ and mcp/)
  load.ts         parse + structurally validate v1.json and words-v1.json
  types.ts        Template, FieldDescriptor, CodebookData (internal)
  encode.ts       Message -> field bit writes, spans
  decode.ts       bits -> Message; DecodeResult assembly, error mapping
  render.ts       Message + lang -> title/lines, plainText
  arbitraries.ts  fast-check generators for valid Messages (test-support,
                  exported for other specs' property tests)
```

Internal modules; `index.ts` re-exports only the contract. No DOM, no
network (privacy.md, NFR1).

## Data model

`load.ts` turns the raw JSON into:

- `Template`: id, key, title/summary per language, fields in declaration
  order (order is load-bearing, docs/CODEBOOK_FORMAT.md).
- `FieldDescriptor` per field: key, type, optional, labels, and the
  type-specific payload (options with key+label, int min/max/step/unit,
  counts max, text maxChars). This is exactly the descriptor shape
  codec-core's field codecs consume.
- `Registry`: version (1), templates keyed by `key` and by `id`, word
  array (256 entries).

The registry is a module-level singleton built at import time (FR1);
startup throws only on a structurally invalid file (FR2).

## Field value mapping (Message <-> bits)

Per docs/CODEC_API.md, `FieldValue` is a union; each field type maps:

| type | value | encode | decode |
| --- | --- | --- | --- |
| enum | option key string | option index (FR4 codec-core) | index -> key |
| flags | string[] of option keys | one bit per option in declaration order | bits -> key array (declaration order) |
| counts | Record<optionKey, number> | presence bit per option, then value bits | Record with only present keys |
| int | number | step index | min + step * index |
| time | {day, minutes} | 3 + 7 bits | same shape |
| position | {lat, lon} | 21 + 22 bits scaled | cell centre (fixed point) |
| text | string | token stream | reassembled string |

Optional fields: presence bit written by the generic encode loop; absent
keys skipped entirely (FR9). Required fields always write their value.

## Encode flow (FR5, FR6)

1. `validate(m)` (FR4) — if non-empty, throw with the problems joined.
2. Compute worst-case width per field (codec-core `width.ts`) for the
   bound; this is also what the UI can show as "fits in one message".
3. `BitWriter`: version (4), template id (5); for each field in
   declaration order: presence bit if optional, then the field codec's
   encode; record the `BitSpan` (field key, start, end).
4. Append CRC-16, pad to a multiple of 5 (codec-core `envelope.pack`).
5. Render: `base32.ts` compact + groups, `spoken.ts` words. `spans`
   includes `#version` (bits 0..4), `#template` (4..9) and `#crc`
   (last 16 payload bits).

## Decode flow (FR7..FR11)

1. Detect rendering: if the input contains a hyphen inside a token or a
   recognised spoken syllable pattern, try `spoken.parse`; else
   `base32.normalise + decode`. Whitespace-only -> `empty` (FR8).
2. Bit count < 25 -> `truncated`. Read version; != 1 ->
   `unknown_version` (detail shows the number). Read template id; not in
   registry -> `unknown_template`.
3. CRC check. On failure, hand the symbol string to `src/repair/` (FR10,
   spec mutilation-repair). Unique candidate: re-run steps 4-5 on it,
   return `ok: true, repaired`. Several: `ok: false, 'crc'`, repairs
   listed. None: `ok: false, 'crc'`, empty repairs, detail says no repair
   found.
4. Field decode loop with the field codecs; any codec `Err` maps to
   `truncated` or a `detail` note (v1 templates cannot produce field parse
   errors in practice because every width is consumed greedily, but the
   path stays typed).
5. Assemble `Message` (template key, values with absent optional keys
   omitted, FR9; text reassembled per FR11).

Never throws: every branch returns the `DecodeResult` union (P4).

## Render flow (FR12, FR13)

- `render(m, lang)`: title line per language; per present field, `label:
  value` with the label from the field's lang entry and the value from
  option labels / int+unit / `HH:MM UTC` + `ui.dayPlus` / 5-decimal
  degrees / verbatim text with `ui.noteVerbatim`.
- `plainText(m, lang)`: title, then one `label: value` line per field,
  newline-joined; used for the character-count comparison in the UI.
  Time formatting: minutes -> `HH:MM`; day > 0 appends the `dayPlus`
  string; position prints `lat, lon` to 5 places.
- `arbitraries.ts` generates valid Messages per template: for each
  required field, a value from its domain (enum: any option; flags: any
  subset; counts: any sub-record of 0..max; int: random grid point; time:
  random (day, quarter-hour); position: random lat/lon; text: random
  encodable string up to maxChars), optional fields present with
  probability ~1/2.

## Error handling

- Only two throwing paths exist: import-time registry construction (FR1)
  and `encode` on an invalid Message (FR5). Everything else returns
  typed results.
- `validate` strings are user-facing and prefixed with the field key, so
  the UI can attach them to the right input.

## Testing strategy

- Fixed example tests per template from v1.json: encode a known checkin,
  sos, position, delay, supply, hazard and text message; decode the
  compact string; assert spans and values.
- Property tests (P7, P4, P6, P3) driven by `arbitraries.ts`; these are
  the acceptance gate for this spec.
- Language tests: render every template's fixed example in all four
  languages and snapshot the plain text (labels exist for all languages,
  FR12).
- Bound test: for each template, maximally-filled message (all optional
  present, longest text) stays within the computed bound (P6).
- Repair integration is stubbed until the mutilation-repair spec lands:
  `decode` initially returns `crc` with empty repairs; the integration
  task switches it on (FR10).
