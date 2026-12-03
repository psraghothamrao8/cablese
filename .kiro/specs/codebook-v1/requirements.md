# codebook-v1 — Requirements

Load `codebook/v1.json` and expose the exact public API of
docs/CODEC_API.md from `src/codebook/index.ts`: `listTemplates`,
`validate`, `encode`, `decode`, `render`, `plainText`, for the four
languages en, es, fr, hi. The UI and the MCP server import only from this
module (docs/CODEC_API.md; structure.md).

Depends on: `codec-core` (bit layer, field codecs, envelope, renderings).
Feeds: `mutilation-repair` (decode path calls the repair search on CRC
failure), `mcp-server` (wraps this API).

## User stories

US1. As a hiker, I pick a template and fill fields, and the codegram is
produced from the published codebook so my counterpart's copy decodes it.

US2. As a recipient, the decoded report arrives in my language, because the
codebook carries labels in en, es, fr and hi.

US3. As a family member, I want to see how long the plain-language report
would have been, so the compression claim is visible and honest
(product.md: honest claims only).

US4. As a developer, I need one stable module boundary (`src/codebook/
index.ts`) so the UI and MCP server can be built in parallel.

## Functional requirements

### Loading

- **FR1 — Load.** WHEN the module initialises, THE SYSTEM SHALL load
  `codebook/v1.json` (bundled, no network; privacy.md) and
  `codebook/words-v1.json`, and SHALL reject a malformed file at startup
  with a precise error (this is the only throwing path in the module).
- **FR2 — Structural validation.** THE SYSTEM SHALL validate at load time:
  ids 1..31 unique, keys unique across templates and within a template,
  every field type known, enum/flags/counts options non-empty and keyed
  uniquely, int min <= max with (max-min) divisible by step when present,
  counts max >= 0, time absent of extra keys, labels present in all four
  languages.
- **FR3 — Version.** THE SYSTEM SHALL read `version` (4-bit range, 1..15)
  and `listTemplates` SHALL expose template id, key, titles, summaries and
  fields (keys, types, labels, options) as plain data for the UI.

### Encode path

- **FR4 — validate.** WHEN `validate(m)` is called, THE SYSTEM SHALL return
  a human-readable string array, empty when valid, covering: unknown
  template key, missing required fields, unknown enum/flags/counts option
  keys, duplicate flags entries, int values off the step grid or out of
  range, time minutes not a multiple of 15 or day > 7, position out of
  range, text with non-encodable characters or exceeding `maxChars`.
- **FR5 — encode.** WHEN `encode(m)` is called with a valid Message, THE
  SYSTEM SHALL return an `Encoded` (bits, compact, compactGroups, spoken,
  spans, charsPerGroup = 5) using the codec-core envelope with version
  from v1.json and the template's id; IF the Message is invalid, THE
  SYSTEM SHALL throw (encode is the only throwing API, per
  docs/CODEC_API.md).
- **FR6 — Spans.** THE SYSTEM SHALL record `BitSpan`s for `#version`,
  `#template`, each field key and `#crc`, with bit ranges `[start, end)`
  matching the packed layout, so the UI can highlight the compact groups
  carrying a field (group g covers bits [g*25, g*25+25)).

### Decode path

- **FR7 — decode.** WHEN `decode(input)` is called, THE SYSTEM SHALL
  accept a compact rendering (any case, spaces, dashes, O->0, I/L->1) or a
  spoken rendering, and return a `DecodeResult`, never throwing.
- **FR8 — Error mapping.** WHEN decoding fails, THE SYSTEM SHALL map:
  empty/whitespace input -> `empty`; a character outside Crockford/spoken
  vocabularies -> `bad_symbol` with `at`; version != 1 ->
  `unknown_version`; template id not in v1.json -> `unknown_template`;
  too few symbols/bits -> `truncated`; CRC mismatch -> `crc` (after
  running the repair search, see below); each with a `detail` string.
- **FR9 — Optional fields.** WHEN an optional field's presence bit reads
  0, THE SYSTEM SHALL omit the key from the decoded values (docs say
  "absent optional fields are simply missing").
- **FR10 — Repair integration.** WHEN the CRC fails, THE SYSTEM SHALL run
  the `mutilation-repair` search; WHEN exactly one candidate passes CRC
  and parses, THE SYSTEM SHALL return `ok: true` with `repaired`; WHEN
  several candidates exist, THE SYSTEM SHALL return `ok: false`,
  `error: 'crc'` with all candidates in `repairs` (docs/CODEC_API.md).
- **FR11 — Text decode.** WHEN a text field decodes, THE SYSTEM SHALL
  reassemble the string from word and letter tokens (spaces between word
  tokens, letters verbatim) and mark it for `noteVerbatim` display.

### Render path

- **FR12 — render.** WHEN `render(m, lang)` is called for lang in
  en/es/fr/hi, THE SYSTEM SHALL return the template title and one line per
  present field: `label: value`, with enum/flags/counts using option
  labels, ints showing value and unit, time as `HH:MM UTC` plus `+n day`
  (using `ui.dayPlus`), position as decimal degrees to 5 places, and text
  verbatim flagged with `ui.noteVerbatim`.
- **FR13 — plainText.** WHEN `plainText(m, lang)` is called, THE SYSTEM
  SHALL return the same report as one line per field (title first, then
  `label: value` lines), suitable for the "plain English is N characters"
  comparison; the length is measurable as `.length`.

## Non-functional requirements

- **NFR1.** `src/codebook/` shall import only from `src/codec/` and
  `src/repair/`, and remain framework-free (tech.md).
- **NFR2.** Every public function in the API shall have a property test
  (P7 round trip for encode/decode; P4 decode-never-throws for decode;
  P6 bound for encode).

## Correctness properties (fast-check)

- **P7 message round trip (this spec's core property).** For every
  template and random valid values, `decode(encode(m).compact).message`
  deep-equals `m` (note: position values round trip within one
  quantisation step and then stabilise; the property uses re-encode
  fixed-point comparison for position fields).
- **P4 decode never throws.** For any random string (arbitrary unicode),
  `decode` returns a typed `DecodeResult` without throwing.
- **P6 length bound.** The encoded bit count never exceeds the template
  bound: 9 + sum of worst-case field widths (incl. presence bits) + 16,
  padded to a multiple of 5; equivalently `compact.length` is bounded by
  the group count derived from it.
- **P3 rendering equivalence (asserted end-to-end here).** For any valid
  message, `decode(spoken)` and `decode(compact)` return the identical
  message and version.
- Supporting properties from codec-core (P1 bit round trip, P2 base-32
  normalisation) are re-used as imported arbitraries where relevant;
  P5 (mutation detection) is owned by mutilation-repair.
