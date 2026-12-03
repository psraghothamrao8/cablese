# codebook-v1 — Tasks

Test-first; `npm test` green after each task. References point at
requirements.md. Depends on codec-core being complete.

## 1. Load and validate the codebook

- [x] 1.1 Write `load.test.ts` asserting FR2's rules on the real v1.json
      (7 templates, ids 1..7, unique keys, labels in en/es/fr/hi) and on
      hand-broken fixtures (duplicate id, unknown field type, min > max,
      missing label). (FR1, FR2)
- [x] 1.2 Implement `types.ts` and `load.ts`; module-level registry
      initialisation. (FR1, FR2)
- [x] 1.3 Write `index.ts` skeleton exporting `listTemplates` and
      `Template` data; test ids/keys/titles against v1.json. (FR3)

## 2. Arbitraries

- [x] 2.1 Write `arbitraries.test.ts` sanity checks (generated messages
      pass `validate`) — this task also forces the `validate` signature.
      (FR4)
- [x] 2.2 Implement `arbitraries.ts`: per-template valid Message
      generators, optional fields at ~1/2. (FR4)

## 3. Validate and encode

- [x] 3.1 Write `validate.test.ts`: one failing case per FR4 rule
      (unknown template, missing required, unknown option, off-grid int,
      bad time, bad position chars, text over maxChars). (FR4)
- [x] 3.2 Implement `validate` in `encode.ts`; empty array for the
      generated arbitraries. (FR4)
- [x] 3.3 Write `encode.test.ts` for the fixed example messages of all
      seven templates: compact string, group count, spoken word count,
      `#version`/`#template`/field/`#crc` spans. (FR5, FR6)
- [x] 3.4 Implement `encode`: presence bits, field dispatch, spans,
      envelope via codec-core. (FR5, FR6)

## 4. Decode

- [x] 4.1 Write `decode.test.ts` error mapping per FR8: empty,
      bad_symbol (with `at`), unknown_version, unknown_template,
      truncated. (FR7, FR8)
- [x] 4.2 Implement `decode.ts` up to the CRC check; CRC failure returns
      `ok: false, 'crc'`, `repairs: []` (repair stub, FR10). (FR7, FR8)
- [x] 4.3 Write decode-round-trip example tests for the seven fixed
      messages, including optional-absent and text reassembly. (FR9, FR11)
- [x] 4.4 Implement the field decode loop and text reassembly. (FR9, FR11)

## 5. Render and plainText

- [x] 5.1 Write `render.test.ts`: one snapshot per template per language
      (en, es, fr, hi) covering all value formats — option labels, int +
      unit, `HH:MM UTC` + `+n day`, 5-decimal position, verbatim text with
      `noteVerbatim`. (FR12)
- [x] 5.2 Implement `render.ts`. (FR12)
- [x] 5.3 Write `plainText.test.ts`: line-per-field output, character
      count = `.length`. (FR13)
- [x] 5.4 Implement `plainText` (shared formatting helpers with render).
      (FR13)

## 6. Property tests (the acceptance gate)

- [x] 6.1 Write `roundtrip.prop.test.ts` (P7): every template, random
      valid values, `decode(encode(m).compact).message` deep-equals `m`
      (position by fixed-point comparison). Run before the fix below.
      (P7)
- [x] 6.2 Fix encode/decode until P7 passes for all 7 templates.
      (P7, FR5, FR7)
- [x] 6.3 Write `decodeNeverThrows.prop.test.ts` (P4): random unicode
      strings of length 0..64, decode returns a `DecodeResult`, never
      throws. (P4, FR7)
- [x] 6.4 Write `bound.prop.test.ts` (P6): encoded bits <= template bound;
      maximally-filled message stays within the same bound. (P6, FR5)
- [x] 6.5 Write `renderings.prop.test.ts` (P3): `decode(spoken)` equals
      `decode(compact)` message and version for random valid messages.
      (P3, FR7)

## 7. Repair integration (after mutilation-repair lands)

- [x] 7.1 Write `repair.integration.test.ts`: single-garbled-char
      codegrams decode `ok: true` with `repaired` (unique case) and
      `ok: false, 'crc'` with listed candidates (ambiguous case). (FR10)
- [x] 7.2 Wire the repair search into the decode CRC-failure branch.
      (FR10)

## 8. Verification

- [x] 8.1 `npm test`: all example and property tests green; no file in
      `src/codebook/` imports DOM APIs. (NFR1, NFR2)
- [x] 8.2 Confirm the public surface of `src/codebook/index.ts` matches
      docs/CODEC_API.md exactly (type-level check or a compile-time
      interface test). (FR5, FR7)

> Execution note: Kiro wrote this spec. To stay inside the Kiro free plan's 50 credits, the implementation (src/codebook/) was written by hand against it (with Claude Code), following the spec's module layout, field mapping table, decode flow and property list. The tasks above are ticked because the behaviour they describe is implemented and tested (codebook.test.ts, codebook.prop.test.ts, and Kiro's src/repair/integration.prop.test.ts).
