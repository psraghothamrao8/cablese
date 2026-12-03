# codec-core — Tasks

Test-first: each task writes its failing test before the implementation.
`npm test` must stay green after every task. Reference numbers point at
requirements.md.

## 1. Bit layer

- [ ] 1.1 Write `bits.test.ts` covering FR1/FR2/FR3: MSB-first order,
      read-back, width rejection, truncation as typed result. Write
      `bits.prop.test.ts` (P1: random widths 1..32 round trip) and watch
      it fail. (FR1, FR2, FR3)
- [ ] 1.2 Implement `src/codec/bits.ts` (`BitWriter`, `BitReader`) until
      1.1 passes. (FR1, FR2, FR3)
- [ ] 1.3 Write `errors.ts` (`Err` codes: `truncated | width | value |
      parse | bad_symbol`) with one example test per code. (FR2, FR16)

## 2. CRC

- [ ] 2.1 Write `crc.test.ts` with the known-answer vector: CRC-16/CCITT-FALSE
      of "123456789" = 0x29B1, plus a bit-array vector. (FR15)
- [ ] 2.2 Implement `src/codec/crc.ts`. (FR15)

## 3. Field codecs

Each codec: property test first, then implementation. Field descriptors are
plain data objects defined in the same module's test for now; the codebook
layer will supply real ones.

- [ ] 3.1 `enum`: test FR4 (width = ceil(log2 n), index round trip, index
      >= n is a parse error); property: for n in 1..32 and all indices, a
      write/read round trip holds. (FR4)
- [ ] 3.2 `flags`: test FR5 (n bits, declaration order, multi-select
      round trip). (FR5)
- [ ] 3.3 `counts`: test FR6 (presence bits then 4 bits per present option,
      0..max round trip; max from descriptor). (FR6)
- [ ] 3.4 `int`: test FR7 (step default 1, step index mapping, width
      formula, out-of-range rejection); property: random values within
      [min, max] on the step grid round trip. (FR7)
- [ ] 3.5 `time`: test FR8 (3 + 7 bits, minutes multiple of 15, day 0..7);
      property: all 8 x 96 valid (day, quarter-hour) pairs round trip.
      (FR8)
- [ ] 3.6 `position`: test FR9 (21 + 22 bits, scaling, fixed-point decode);
      property: random lat/lon decode error <= one quantisation step and
      encode(decode(x)) is a fixed point. (FR9)
- [ ] 3.7 `text`: define the 63-character alphabet (6-bit codes 0..62,
      value 63 = end token) and mapping table; test FR11 (uppercase
      folding, digits accepted, unmappable character such as `|`
      rejected with a named character). (FR10, FR11)
- [ ] 3.8 `text`: implement tokenisation (greedy wordlist matching) and
      the token stream write/read including the end token (flag 1,
      value 63); property: random encodable strings round trip exactly,
      and tokenised bit length matches the formula (7 bits per char
      token, 9 bits per word token, 7-bit end token). (FR10, FR11)
- [ ] 3.9 `presence`: test FR12 (optional fields: 0 = absent, no value
      bits; 1 = present, value follows) for each codec. (FR12)

## 4. Width table

- [ ] 4.1 Write `width.prop.test.ts` asserting every codec's worst-case
      width formula against brute-force bit counting over valid values.
      (FR13, P6)
- [ ] 4.2 Implement `src/codec/width.ts`. (FR13, P6)

## 5. Envelope

- [ ] 5.1 Write `envelope.test.ts`: hand-computed bit layout
      [version 4][template 5][fields][CRC 16] and zero padding to a
      multiple of 5 (FR14, FR17); error precedence for truncated /
      unknown version / CRC-mismatch (FR16).
- [ ] 5.2 Implement `src/codec/envelope.ts` (`pack`, `unpack`), including
      the length and CRC checks. (FR14, FR15, FR16, FR17)

## 6. Compact rendering

- [ ] 6.1 Write `base32.test.ts`: known vectors, Crockford alphabet
      (no I, L, O, U), groups of 5 (FR18); normalisation: case, spaces,
      dashes, O->0, I/L->1, other characters rejected with index (FR19).
- [ ] 6.2 Write `base32.prop.test.ts` (P2: round trip and mangled-input
      normalisation). (FR18, FR19)
- [ ] 6.3 Implement `src/codec/base32.ts`. (FR18, FR19)

## 7. Spoken rendering

- [ ] 7.1 Write `spoken.test.ts`: the 32-syllable table is a bijection;
      a 25-bit group renders and parses back; case tolerance; unknown
      syllable rejected. (FR20)
- [ ] 7.2 Write `spoken.prop.test.ts`: compact group <-> spoken word
      equivalence over random bitstreams (P3 at the group level).
      (FR20, FR21)
- [ ] 7.3 Implement `src/codec/spoken.ts`. (FR20, FR21)

## 8. Verification

- [ ] 8.1 Run the full suite: `npm test`; all property tests in
      `src/codec/**/*.prop.test.ts` green. (NFR2)
- [ ] 8.2 Confirm no import in `src/codec/` reaches outside the folder and
      `package.json` gains no runtime dependency (NFR1). (NFR1, NFR3)
- [ ] 8.3 Confirm docs/CODEBOOK_FORMAT.md already documents the 6-bit
      character fallback and that requirements/design now match it
      (63 characters, value 63 = end token). (FR10)
