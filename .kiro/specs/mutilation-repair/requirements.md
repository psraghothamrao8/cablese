# mutilation-repair — Requirements

Detect and repair a garbled codegram (the telegraph "mutilation" check) in
`src/repair/`. On CRC failure, search single-character substitutions and
adjacent transpositions; auto-repair only when exactly one candidate
passes CRC and parses; otherwise return all candidates. The candidate
list flows into `DecodeResult.repairs` (docs/CODEC_API.md).

Depends on: codec-core (bit/symbol level, CRC, base-32), codebook-v1
(integration point, message assembly for candidates).

## User stories

US1. As a recipient reading a codegram typed off a scratchy satellite
message, one wrong character must not turn a legible report into a
refusal; the system should fix it and tell me it did.

US2. As a recipient, if two different repairs are possible, the system
must not guess: it must show me the candidates and let me choose
(product.md: never a confident wrong decode).

US3. As a SAR coordinator, I need to know which character changed and how
(substitution or transposition), so I can judge the channel's reliability.

## Functional requirements

- **FR1 — Search space.** WHEN a codegram fails CRC, THE SYSTEM SHALL
  generate every candidate obtained by replacing one character at one
  position with another valid symbol (substitution), and every candidate
  obtained by swapping two adjacent characters (transposition); the search
  operates on the normalised symbol string (Crockford symbols after
  normalisation for compact input, syllables for spoken input).
- **FR2 — Candidate validity.** WHEN a candidate is tested, THE SYSTEM
  SHALL accept it only if the bitstream is long enough, the CRC passes,
  version and template are known and all fields parse; otherwise the
  candidate is discarded silently.
- **FR3 — Unique repair.** WHEN exactly one candidate passes, THE SYSTEM
  (via the codebook decode path) SHALL return `ok: true` with a `Repair`
  carrying `index`, `from`, `to`, `kind` ('substitution' | 'transposition')
  and the repaired `message`.
- **FR4 — Ambiguous repair.** WHEN more than one candidate passes, THE
  SYSTEM SHALL return `ok: false`, `error: 'crc'` with every candidate in
  `repairs` (each a full `Repair`), and no auto-applied decode.
- **FR5 — No repair.** WHEN no candidate passes, THE SYSTEM SHALL return
  `ok: false`, `error: 'crc'` with an empty `repairs` array and a detail
  stating no single-character repair exists.
- **FR6 — Determinism and order.** THE SYSTEM SHALL enumerate candidates
  in a deterministic order (position, then candidate symbol ascending) so
  `repairs` lists are stable across runs.
- **FR7 — Transposition identities.** WHEN the two adjacent characters are
  equal (swapping is a no-op), THE SYSTEM SHALL skip that transposition;
  the same resulting string as an existing candidate SHALL be deduplicated
  before validity testing.
- **FR8 — Type safety.** THE SYSTEM SHALL expose the search as a pure
  function over normalised symbol arrays and a codec callback, with no
  dependency on the DOM or the codebook JSON (keeps `src/repair/`
  unit-testable in isolation; the codebook layer injects parse/CRC).
- **FR9 — Never throw.** FOR ANY input, including empty and non-symbol
  strings, THE SYSTEM SHALL return a result (candidate list, possibly
  empty) and never throw.

## Non-functional requirements

- **NFR1.** `src/repair/` imports only from `src/codec/`; the codebook
  layer passes the parse callback (structure.md, tech.md).
- **NFR2.** Property tests cover detection (every single mutation is
  caught) and restoration (unique repair returns the original).

## Correctness properties (fast-check)

- **P5 mutation detection (owned here).** For every single-character
  mutation of a valid codegram — substitution at each position, deletion,
  insertion, adjacent transposition — the original decode path reports
  CRC or parse failure; i.e. no mutation decodes as a different valid
  message.
- **P5b unique-repair restoration (owned here).** For a mutation whose
  repair candidate is unique (which holds for substitution when no other
  single-character change also passes CRC), the auto-repair restores a
  message identical to the original, and the `Repair` names the position
  and the correct `from`/`to`.
- **P4 decode never throws (shared).** The repair path is fuzzed with
  arbitrary strings through the codebook decode integration; still no
  throw.
- P7 (message round trip) and P2/P3 (renderings) are asserted in
  codebook-v1; repair must not weaken them: the property suite there is
  re-run after integration.
