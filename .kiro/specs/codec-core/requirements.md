# codec-core — Requirements

Bit-level codec for Cablese: bit writer/reader, one codec per field type, the
envelope (version, template id, fields, CRC-16), and the two renderings
(compact Crockford base-32 and pronounceable spoken words). All code lives in
`src/codec/`, is pure TypeScript with no runtime dependencies, and runs
unchanged in the browser, in Node and in the MCP server (tech.md).

Related specs: `codebook-v1` (builds the public API on this), `mutilation-repair`
(uses bit/CRC primitives), `mcp-server` (consumes the public API).

## User stories

US1. As a developer, I need a reliable bit layer so that every field codec
and the envelope can be built on one primitive instead of many.

US2. As a developer, I need field codecs for every field type in
docs/CODEBOOK_FORMAT.md so that the codebook layer can encode and decode any
template without per-template code.

US3. As a hiker composing a message, I need the codegram rendered in
Crockford base-32 groups of 5 so it is short and easy to type into a phone.

US4. As a ham operator reading a codegram over voice, I need a pronounceable
spoken rendering that carries exactly the same bits as the compact one.

US5. As a message recipient, I need a CRC so that a garbled codegram is
detected instead of silently misread (product.md: never show a confident
wrong decode).

US6. As a developer, I need decoders that never throw, so the UI and the MCP
server can always return a typed result (docs/CODEC_API.md).

## Functional requirements

### Bit layer

- **FR1 — Bit writer.** WHEN values of width 1..32 bits are written MSB-first
  into the writer, THEN the produced bit sequence shall equal the
  concatenation of each value's bits, most significant first.
- **FR2 — Bit reader.** WHEN a sequence written by FR1 is read back with the
  same widths, THEN the reader shall return the original values, and WHEN
  more bits are requested than remain, THE SYSTEM SHALL report a truncation
  error as a typed result, not an exception.
- **FR3 — Width limit.** IF a width outside 1..32 is requested, THE SYSTEM
  SHALL reject the operation with a typed error before writing anything.

### Field codecs (one module per type, per docs/CODEBOOK_FORMAT.md)

- **FR4 — Enum.** WHEN an enum field with `n` options is encoded, THE SYSTEM
  SHALL write ceil(log2(n)) bits holding the option index, and WHEN a value
  is decoded, THE SYSTEM SHALL return the option index; WHEN the decoded
  index is >= n (possible when n is not a power of two), THE SYSTEM SHALL
  report a parse error.
- **FR5 — Flags.** WHEN a flags field with `n` options is encoded, THE SYSTEM
  SHALL write exactly one bit per option, in declaration order, 1 = selected.
- **FR6 — Counts.** WHEN a counts field with `n` options and `max` is encoded,
  THE SYSTEM SHALL write `n` presence bits, then, for each present option in
  declaration order, ceil(log2(max + 1)) bits holding the count 0..max.
- **FR7 — Int with step.** WHEN an int field with `min`, `max`, optional
  `step` (default 1) is encoded, THE SYSTEM SHALL write
  ceil(log2((max - min)/step + 1)) bits holding the step index
  (value - min)/step, and WHEN decoding, THE SYSTEM SHALL reject indices
  beyond the representable count as parse errors.
- **FR8 — Time.** WHEN a time value `{ day: 0..7, minutes: multiple of 15,
  0..1425 }` is encoded, THE SYSTEM SHALL write 3 bits (day offset) then
  7 bits (quarter-hour 0..95); WHEN the minutes value is not a multiple of
  15 or is out of range, THE SYSTEM SHALL reject the value with a typed
  error.
- **FR9 — Position.** WHEN a position `{ lat, lon }` is encoded, THE SYSTEM
  SHALL write the latitude as 21 bits and the longitude as 22 bits,
  linearly scaled to [-90, 90] and [-180, 180]; WHEN decoded, THE SYSTEM
  SHALL return coordinates whose error is at most one quantisation step
  (about 0.0001 degrees, ~10 m).
- **FR10 — Text tokens.** WHEN a text value is encoded, THE SYSTEM SHALL
  emit a token stream: each token starts with 1 flag bit; flag 0 is followed
  by an 8-bit index into `words-v1` (0..254), flag 1 is followed by a 5-bit
  letter index into a 31-symbol alphabet (letters a-z plus space, comma,
  period, apostrophe, question mark; values 0..30); the stream ends with a
  dedicated end token (flag 1, value 31) that is unambiguous with any
  content token.
- **FR11 — Text fallback rules.** IF a character outside the 31-symbol
  alphabet appears in a text value, THE SYSTEM SHALL map it deterministically
  (uppercase to lowercase, and a documented punctuation fold), and IF a
  character cannot be mapped, THE SYSTEM SHALL reject the value with a typed
  error; round-trip fidelity is guaranteed for strings already inside the
  31-symbol alphabet (lowercase letters and the five listed symbols).
- **FR12 — Presence bit.** WHEN a field with `"optional": true` is encoded,
  THE SYSTEM SHALL write 1 presence bit first: 1 = present (value follows),
  0 = absent; WHEN absent, THE SYSTEM SHALL write no value bits.
- **FR13 — Bit width formula.** FOR EACH field, THE SYSTEM SHALL expose a
  pure function that returns the maximum worst-case bit width (including
  the presence bit) so the codebook layer can compute the encoded-length
  bound.

### Envelope

- **FR14 — Layout.** WHEN a message is packed, THE SYSTEM SHALL emit
  `[codebook version: 4 bits][template id: 5 bits][field bits in template
  declaration order][CRC-16/CCITT-FALSE over all previous bits]`, then pad
  with zero bits to a whole number of 5-bit symbols.
- **FR15 — CRC.** THE SYSTEM SHALL implement CRC-16/CCITT-FALSE
  (poly 0x1021, init 0xFFFF, no reflection, no final xor) bit-wise over the
  bit stream, MSB-first.
- **FR16 — Unpack.** WHEN a padded bitstream is unpacked, THE SYSTEM SHALL
  verify length (>= 9 header + 16 CRC bits), read version and template id,
  CRC-check, then run each field codec, reporting `truncated`,
  `unknown_version`, `unknown_template` or `crc` as typed results, never
  exceptions.
- **FR17 — Zero padding.** WHEN the payload bit count is not a multiple of
  5, THE SYSTEM SHALL pad with zero bits after the CRC; WHEN unpacking, THE
  SYSTEM SHALL ignore the padding bits.

### Renderings

- **FR18 — Compact.** WHEN the packed bitstream is rendered, THE SYSTEM
  SHALL produce the Crockford base-32 alphabet (0-9, A-Z excluding I, L, O
  and U), one symbol per 5 bits, no separators, plus the same string split
  into groups of 5.
- **FR19 — Compact normalisation.** WHEN a compact string is parsed, THE
  SYSTEM SHALL accept any case, spaces, dashes, and the Crockford
  confusables O -> 0, I/L -> 1, and reject any other character as
  `bad_symbol` with the offending index.
- **FR20 — Spoken.** WHEN the packed bitstream is rendered, THE SYSTEM SHALL
  produce one pronounceable code word per 25 bits (one per compact group),
  built from a fixed syllabary of 32 two-letter syllables (one per 5-bit
  value); a spoken word is 5 syllables long, hyphen-joined, words
  space-separated, and THE SYSTEM SHALL provide the reverse mapping
  (spoken word -> 25 bits), including a checksum-neutral acceptance of the
  same word written with different capitalisation.
- **FR21 — Bit equivalence.** WHEN the same message is rendered compact and
  spoken, THE SYSTEM SHALL guarantee that both renderings decode to the
  identical bitstream and therefore the identical message.

## Non-functional requirements

- **NFR1.** `src/codec/` shall import nothing outside `src/codec/` and have
  zero runtime dependencies (tech.md).
- **NFR2.** Every public codec function shall have a property test
  (`*.prop.test.ts`), not only examples (tech.md).
- **NFR3.** All functions shall be small and pure; no DOM access in
  `src/codec/` (tech.md, structure.md).

## Correctness properties (fast-check)

Each property below is required; codec-core owns the implementation, and the
owning spec's tests carry it (noted per property).

- **P1 bit round trip (codec-core).** For random widths 1..32 and random
  values within width: reading back what was written yields the original
  values.
- **P2 base-32 round trip and normalisation (codec-core).** For random bit
  streams of length multiple of 5: encode then decode returns the same
  bits; and for random case/space/dash/O/I/L mangled renderings of a valid
  string, decoding yields the same bits.
- **P3 rendering equivalence (codec-core, exercised end-to-end by
  codebook-v1).** For any valid message, the compact and spoken renderings
  decode to identical bits and identical messages.
- **P4 decode never throws (codec-core for symbol-level, codebook-v1 for
  full decode, mcp-server forwards).** For any random string over any
  characters, decode returns a typed `DecodeResult` and does not throw.
- **P5 mutation detection (mutilation-repair).** For every single-character
  mutation (substitution, deletion, insertion, transposition) of a valid
  codegram: the CRC fails or the parse fails; and when a unique repair
  exists, the repair restores the original message.
- **P6 length bound (codec-core supplies the formula, codebook-v1 checks
  it).** The encoded bit count never exceeds the bound computed from the
  template (envelope + sum of worst-case field widths + CRC + padding).
- **P7 message round trip (codebook-v1, depends on codec-core).** For every
  template and random valid values, `decode(encode(m).compact).message`
  deep-equals `m`.
