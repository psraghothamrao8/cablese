# codec-core — Design

Modules in `src/codec/`, types, data flow, error handling and test strategy.
No code in this document; this is the shape of the code to write under
`.kiro/specs/codec-core/tasks.md`.

## Module layout

```
src/codec/
  bits.ts        BitWriter, BitReader, bit-array helpers
  errors.ts      typed error results shared by all decoders
  crc.ts         crc16CcittFalse over bit arrays / u8, MSB-first
  fields/
    enum.ts      enum codec (width from option count)
    flags.ts     flags codec
    counts.ts     counts codec
    int.ts       int codec with step
    time.ts      time codec (3 + 7 bits)
    position.ts  position codec (21 + 22 bits)
    text.ts      text token codec + 63-symbol alphabet + word matching
  envelope.ts    pack/unpack: [version 4][template 5][fields][CRC]
  base32.ts      Crockford base-32 encode/decode/normalise, groups of 5
  spoken.ts      32-syllable syllabary, word render/parse (25 bits/word)
  width.ts       worst-case bit width per field type (the bound formula)
```

`bits.ts`, `crc.ts` and `errors.ts` have no knowledge of field types. Field
codecs depend only on `bits.ts` and `errors.ts`. `envelope.ts` composes field
codecs via a small interface so the codebook layer can pass the per-template
field sequence without the codec knowing the codebook.

## Core types

- `BitWriter`: `write(value: number, width: 1..32)`, `writeBits(bits)`,
  `length`, `bits(): 0/1[]`. Mutates internally, exposes copies.
- `BitReader`: `read(width): number | Err`, `readBits(n)`, `remaining`.
  Consumes MSB-first.
- `Err` (errors.ts): `{ code: 'truncated' | 'width' | 'value' | 'parse' |
  'bad_symbol'; detail: string; at?: number }`. Field decoders return
  `Err`, never throw (FR2, FR16).
- Field codec interface: every `encode(field, value, writer): Err | null`
  and `decode(field, reader): { value, bits } | Err`. The `field` argument
  is a normalized field descriptor (options, min/max/step, optional flag)
  produced by the codebook layer; codec-core defines the descriptor types,
  the codebook layer supplies the data from `codebook/v1.json`.
- Envelope: `pack(version, templateId, writeFields): { bits: 0/1[] }`;
  `unpack(bits): { version, templateId, readFields } | Err`.

## Bit-level decisions

- MSB-first everywhere: the first bit written is the first bit in the array
  and the first bit covered by the CRC.
- Values are unsigned. The int codec maps `value -> (value - min)/step`
  before writing (FR7), so no signed arithmetic in the bit layer.
- Position scaling (FR9): latitude quantises `round((lat + 90)/180 *
  (2^21 - 1))` into 21 bits, longitude `round((lon + 180)/360 * (2^22 - 1))`
  into 22 bits. Decoding inverts with the documented rounding; decode
  output is the centre of the quantisation cell, so re-encoding an already
  decoded value is a fixed point (needed by P7 for position fields).

### Text token stream (FR10, FR11)

- Alphabet (63 characters, 6-bit indices 0..62): `a..z` (0..25), space
  (26), digits `0..9` (27..36), and 26 punctuation marks (37..62):
  comma, period, apostrophe, question mark, exclamation, hyphen,
  semicolon, colon, slash, plus, at, hash, dollar, percent, ampersand,
  asterisk, open paren, close paren, tilde, underscore, equals, less,
  greater, open bracket, close bracket, open brace. Value 63 is the end
  token (flag 1, value 63).
- Word tokens: 8-bit index into `words-v1` (0..255). The wordlist is passed
  in by the codebook layer as an array of strings; the text codec itself
  stays data-free (NFR1: no JSON imports inside `src/codec/`).
- Tokenisation (greedy word matching, case-insensitive): longest prefix of
  the input that equals a wordlist entry becomes a word token; the next
  character otherwise becomes a letter token. A pure function `tokenise(
  input, words): Err | Token[]` is exposed so the length bound can be
  computed before writing.
- Character mapping: uppercase -> lowercase. Any other character outside
  the 63-symbol alphabet (e.g. `|`, `\`, `` ` ``) is rejected with a
  `value` error naming the character (FR11). Digits are directly
  representable, so no digit fold is needed. This keeps P7 honest: only
  encodable strings round-trip verbatim; mapped characters round-trip to
  their canonical form.
- Length cap: `maxChars` is enforced by the codebook layer (validate),
  because it is a codebook property; the codec streams whatever tokens it
  is given and the end token marks the end.

### Envelope and padding (FR14..FR17)

- Bit order: version (4), template id (5), field bits in template
  declaration order, CRC-16/CCITT-FALSE over everything before it, then
  zero padding to a multiple of 5.
- Unpack first checks the total length, then header, then CRC, then fields;
  the error precedence is `truncated` -> `bad_symbol`-equivalents already
  handled by the caller -> `unknown_version`/`unknown_template` (raised by
  the codebook layer, which owns the registry) -> `crc` -> field `parse`.

### Renderings (FR18..FR21)

- `base32.ts`: Crockford alphabet `0123456789ABCDEFGHJKMNPQRSTVWXYZ`
  (excludes I, L, O, U). `normalise(s)` strips spaces and dashes, uppercases,
  maps O->0, I->1, L->1. `decode` rejects other characters with `bad_symbol`
  and the index. Bits are consumed 5 at a time, so the packing multiple of
  5 in FR17 lines up one symbol per 5 bits exactly.
- `spoken.ts`: a fixed 32-entry table of two-letter syllables with a
  consonant onset and a vowel or diphthong coda (e.g. `ba, be, bi, bo, bu,
  da, ...`), one per 5-bit value. A spoken word renders one compact group:
  its 5 symbols become 5 syllables, hyphen-joined, e.g. group `A3F7Q` ->
  `ka-to-me-nu-sa`. Parsing splits on spaces and hyphens, tolerates case,
  and rejects unknown syllables. Because a spoken word maps 1:1 to a
  compact group, P3 (bit equivalence) reduces to the base-32 property plus
  a bijection check on the syllabary itself.

## Data flow

```
Message values
  -> codebook layer: per-template field sequence (codec-core descriptors)
  -> envelope.pack: header bits, field codecs write, CRC appended, padded
  -> base32/spoken: two views of the same bits
codegram string (compact or spoken)
  -> spoken.parse / base32.normalise+decode -> 5-bit symbols -> bits
  -> envelope.unpack: length, header, CRC, field decode
  -> codebook layer: values, message, DecodeResult
```

Codec-core produces and consumes bit arrays and symbol strings; it never
sees `Message` (that type belongs to the codebook layer, docs/CODEC_API.md).

## Error handling

- Nothing in `src/codec/` throws for data reasons. `Err` results bubble up
  to the codebook layer, which maps them onto the `DecodeResult` union and
  onto `validate` strings. The only throws in the whole codec path are the
  `encode`-side contract throws documented in docs/CODEC_API.md (invalid
  Message), and those live in the codebook layer too.
- Encoding-side checks (width, step alignment, minutes multiple of 15,
  text alphabet) return typed `Err`s with a human-readable `detail`, so
  `validate` can present them directly.

## Text fallback decision (resolved)

docs/CODEBOOK_FORMAT.md is authoritative: the text character fallback is a
6-bit character code from a 64-symbol space. This spec implements 63
characters (letters a-z, space, digits 0-9, 26 punctuation marks, indices
0..62) with value 63 reserved as the end token, so the end token stays
unambiguous. The property tests are written against the 6-bit scheme.

## Testing strategy

- Every module gets a `*.test.ts` with fixed examples (known CRC vectors,
  known base-32 strings, a hand-packed envelope) and a `*.prop.test.ts`
  with fast-check (NFR2).
- Fast-check arbitraries: widths and values (P1), bit arrays (P2), message
  generators live in the codebook-v1 spec; codec-core property tests stay
  at the bit/symbol level (P1, P2, syllabary bijection, width-formula
  monotonicity).
- Known-answer tests: CRC-16/CCITT-FALSE of the ASCII string "123456789"
  is 0x29B1 (standard check value); Crockford test vectors from the
  reference implementation notes.
- P3, P4, P6, P7 are asserted end-to-end in the codebook-v1 and
  mutilation-repair specs; codec-core exports what they need (bit
  equivalence helper, normalise, width table).
