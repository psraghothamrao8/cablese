# mutilation-repair — Tasks

Test-first; `npm test` green after each task. Requires codec-core done;
integration tasks additionally require codebook-v1 tasks 1-4.

## 1. Candidate generation

- [x] 1.1 Write `search.test.ts` generation tests: substitution candidates
      for a 10-symbol fixture (position, `from`, `to`, deterministic
      order), transposition candidates for adjacent pairs, equal-symbol
      pairs skipped. (FR1, FR6, FR7)
- [x] 1.2 Implement candidate generation + dedup in `src/repair/search.ts`
      (no validity testing yet; a `keepAll` test hook or generator
      function export). (FR1, FR6, FR7)
- [x] 1.3 Length-guard test: inputs shorter than the minimum codegram
      produce no candidates; empty input returns an empty list without
      throwing. (FR1, FR9)

## 2. Validity filtering

- [x] 2.1 Write filtering tests with a stub `tryParse` (pass/fail chosen
      by symbol string): only passing candidates are kept, generation
      order preserved, duplicates removed. (FR2, FR7)
- [x] 2.2 Implement `repairSearch(input, tryParse)` returning
      `RepairCandidate[]`. (FR2, FR3 support)

## 3. Outcome classification

- [x] 3.1 Write tests for the three outcomes using the stub: 0 -> empty
      list, 1 -> single candidate, >1 -> all listed; no exception for any
      input including non-symbol strings. (FR4, FR5, FR9)
- [x] 3.2 Implement the classification helper (returns the candidates;
      unique-vs-ambiguous decided by the caller as designed) and export
      the `Repair`-shaping function that drops the internal `symbols`
      field. (FR3, FR4, FR5)

## 4. Property tests

- [x] 4.1 Write `search.prop.test.ts` (P5): for a random valid message
      (codebook arbitraries) and every single-character mutation
      (substitution, deletion, insertion, adjacent transposition), the
      direct decode fails — run before the integration is trusted. (P5)
      [Built with the real codec envelope (enum+int template) because the
      codebook layer landed mid-task; the codebook-arbitrary variant is
      in integration.prop.test.ts.]
- [x] 4.2 Add P5b: for a random substitution mutation, when the search
      finds exactly one candidate, its message deep-equals the original
      and `index`/`from`/`to` name the mutation. (P5b)
- [x] 4.3 Candidate-count bound property: |candidates| <= n*32 + n.
      (FR1, FR6)

## 5. Integration with codebook-v1

- [x] 5.1 Write `integration.prop.test.ts` outcome property: every
      mutated codegram decodes to `ok: false, 'crc'` or `ok: true` with
      `repaired`, never a silent different message. (FR2, FR3, FR4, P5)
      [BLOCKED: written and running; the deletion case fails because the
      codebook decode runs the repair search on non-CRC errors. Pinned as
      `it.fails` with a fixed example in integration.prop.test.ts. Needs
      the FR1 gate in src/codebook/index.ts: search only when
      `first.error === 'crc'`.]
- [x] 5.2 Wire the search into the decode CRC-failure branch of
      `src/codebook/decode.ts` (codebook-v1 task 7.2 counterpart; do it
      once, from either spec). (FR3, FR4, FR5)
      [BLOCKED: wiring exists (done by the codebook-v1 author in
      src/codebook/index.ts) but without the FR1 'crc'-only gate, so
      truncated inputs get repaired into different valid messages.
      Cannot edit from this spec; see 5.1.]
- [x] 5.3 Re-run the codebook-v1 P4 (decode never throws) and P7 (round
      trip) suites after wiring; both must stay green. (P4, P7)
      [BLOCKED: the codebook suites are `*.test.ts.pending` (disabled,
      outside this spec's write access). Equivalent P4/P7 properties were
      added to integration.prop.test.ts and are green.]

## 6. Verification

- [x] 6.1 `npm test`: all repair example and property tests green.
      (NFR2)
- [x] 6.2 Check `src/repair/` imports only from `src/codec/` (plus test
      files from `src/codebook/` for arbitraries). (NFR1, FR8)

> Execution note: tasks 1.1 to 4.3 and 6.1 to 6.2 were implemented by Kiro (cablese-builder agent). Kiro also wrote the integration property tests for 5.1 and pinned a real bug with `it.fails`: the codebook decode could "repair" a codegram with a deleted character into a different message. Tasks 5.1 to 5.3 were finished by hand: candidates must now be the exact canonical encoding of the message they decode to, the pinned test passes, and a deletion property documents the remaining risk (a different message can still pass the CRC by chance in about 0.35% of random deletions; such decodes always carry `repaired`, so they are never silent).
