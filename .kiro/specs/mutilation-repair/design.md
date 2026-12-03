# mutilation-repair — Design

## Module

```
src/repair/
  search.ts       candidate generation + dedup + validity filtering
  search.test.ts              example tests
  search.prop.test.ts         P5, P5b
  integration.prop.test.ts    full decode fuzzing (with codebook-v1
                              arbitraries; lives here, imports them)
```

One pure function; all context arrives by argument (NFR1, FR8).

## Types

- `Candidate` input is a normalised symbol string (array of Crockford
  symbols, or spoken syllables already reduced to the same 5-bit
  symbols).
- `tryParse: (symbols: string[]) => { ok: true; message: Message } |
  { ok: false }` — injected by the codebook layer; internally runs
  base-32/bits/CRC/version/template/fields (codec-core primitives).
- `repairSearch(input: string, tryParse): RepairCandidate[]` where
  `RepairCandidate = Repair & { symbols: string[] }`; the codebook layer
  strips `symbols` before exposing `Repair` (docs/CODEC_API.md shape).

## Algorithm

1. Normalise the input (codec-core `base32.normalise` and `spoken.parse`
   reduce both renderings to symbol arrays; the decode path in
   codebook-v1 does this first and calls `repairSearch` on CRC failure).
2. Generate, in deterministic order (FR6):
   - substitutions: for each position p (0..n-1), for each symbol s in the
     valid alphabet with s != input[p]: candidate with position p set to s,
     kind 'substitution', index p, from input[p], to s;
   - transpositions: for each adjacent pair (p, p+1) with different
     symbols: candidate with the pair swapped, kind 'transposition',
     index p, from input[p] + input[p+1], to the swapped pair.
3. Deduplicate by the resulting symbol string (FR7; a substitution and a
   transposition can produce the same string).
4. Length guard: a candidate shorter than the minimum codegram length
   (9 bits header + 16 bits CRC -> 5 symbols) is not generated.
5. For each surviving candidate, call `tryParse`; keep the passing ones.
6. Return them in generation order; the caller decides unique vs
   ambiguous (FR3, FR4).

Complexity: O(n * 31) candidates, each a full parse; n is tiny (codegrams
are ~10-40 symbols), so no pruning is needed. A `maxCandidates` internal
cap (n * 32 + n) is documented but never expected to bind.

## Data flow

```
decode(input) [codebook-v1]
  -> symbols = normalise(input)          (bad_symbol -> no repair; fail fast)
  -> unpack bits, CRC fails
  -> repairSearch(symbols, tryParse)
       0 passing   -> { ok: false, error: 'crc', repairs: [] }        (FR5)
       1 passing   -> { ok: true, message, repaired: Repair }          (FR3)
       >1 passing  -> { ok: false, error: 'crc', repairs: [...] }      (FR4)
```

The spoken path uses the same code: the repair happens on the symbol
array; `Repair.from`/`to` carry symbols, which the UI can show in either
rendering (syllable or letter).

## Error handling

- `repairSearch` itself never throws (FR9): empty input returns an empty
  candidate list (the caller has already failed earlier with `empty`).
- `tryParse` is required to be non-throwing by contract; the codebook
  layer satisfies this because its decode path is typed-result only
  (P4).
- No logs, no side effects; pure data in and out.

## Testing strategy

- Example tests (search.test.ts):
  - a known substitution at each position of a fixed checkin codegram;
  - a transposition repair of a fixed sos codegram;
  - an ambiguous case engineered with a very short valid message plus a
    candidate-generating mutation (assert >= 2 candidates, no auto
    repair);
  - equal adjacent characters skipped (FR7);
  - dedup of substitution/transposition overlap.
- Property tests (search.prop.test.ts, P5/P5b):
  - for a random valid message and each single mutation, the direct
    decode fails (no silent misread);
  - for a random substitution mutation, if the search yields exactly one
    candidate, the candidate's message deep-equals the original and
    index/from/to match the mutation;
  - candidate count is bounded by n*32 + n.
- Integration property (integration.prop.test.ts): after wiring into
  codebook-v1, the P4 fuzz (arbitrary strings) and P7 round-trip suites
  still pass, plus: every mutated codegram yields `ok: false` with
  `error: 'crc'` or `ok: true` with `repaired`.
