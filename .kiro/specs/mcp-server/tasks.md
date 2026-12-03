# mcp-server — Tasks

Test-first; requires codebook-v1 (and repair integration for full decode
behaviour). `npm test` green after each task.

## 1. Dependencies and skeleton

- [x] 1.1 Add `@modelcontextprotocol/sdk` (and `tsx` if not present) as
      dev dependencies; verify Node 22 compatibility. (NFR1)
- [x] 1.2 Write `tools.test.ts` skeleton with stub handlers and the
      `lang` validation tests (en/es/fr/hi accepted, others -> tool
      error). (FR5)

## 2. Tool handlers (unit level, no stdio)

- [x] 2.1 Write `list_templates` handler tests: output shape (ids, keys,
      titles, fields with option keys) against the real codebook. (FR1,
      FR2)
- [x] 2.2 Implement the `list_templates` handler and its input schema.
      (FR1, FR2)
- [x] 2.3 Write `encode_message` handler tests: fixed valid message ->
      compact/groups/spoken/bits plus report and plainText; invalid
      message -> tool error carrying the `validate` problems; default
      lang en and each of the four languages. (FR3, FR5)
- [x] 2.4 Implement the `encode_message` handler (validate gate, then
      encode/render/plainText). (FR3)
- [x] 2.5 Write `decode_codegram` handler tests: ok decode, repaired
      decode (repair details present), crc error with candidates
      (candidate reports in lang), bad_symbol with `at`. (FR4, FR5)
- [x] 2.6 Implement the `decode_codegram` handler, mapping the
      `DecodeResult` union to tool content. (FR4)
- [x] 2.7 Write `isolateError` tests: a throwing handler becomes a tool
      error, process continues. (FR7)

## 3. Server entry

- [x] 3.1 Implement `server.ts`: SDK server, register the three tools,
      stdio transport, stderr-only diagnostics. (FR1, FR6, FR8)
- [x] 3.2 Verify `npx tsx mcp/server.ts` starts, answers an MCP
      initialize, and the registration matches
      `.kiro/settings/mcp.json` (name `cablese`, three tools,
      autoApprove list). (FR1, FR6)

## 4. Property and smoke tests

- [x] 4.1 Write `tools.prop.test.ts` (P7 adapter level): random valid
      messages, encode handler then decode handler round trips to the
      same message in all four languages' rendering. (P7, FR3, FR4)
- [x] 4.2 Add the P4 adapter property: random strings through the decode
      handler return structured results or tool errors, never throw.
      (P4, FR4)
- [x] 4.3 Write `smoke.test.ts`: spawn the server, run
      `list_templates` -> `encode_message` -> `decode_codegram`
      (round trip) and one mutated codegram (repair or crc error) over
      stdio; assert no guessed decode on failure. (FR1..FR6, P5, NFR3)
- [x] 4.4 Wire `smoke.test.ts` and the property files into `npm test`
      (property files as `*.prop.test.ts` per the hooks). (NFR2, NFR3)

## 5. Verification

- [x] 5.1 Full `npm test` green including the smoke spawn; document any
      environment that requires skipping it. (NFR3)
- [x] 5.2 Confirm the server imports codec functionality only from
      `src/codebook/index.ts` (grep audit, no duplicated logic).
      (FR8, NFR2)
- [x] 5.3 Confirm no network calls in `mcp/` (privacy.md). (FR6)

> Execution note: Kiro wrote this spec; the server (mcp/server.ts, mcp/tools.ts) and its tests were written by hand against it to stay inside the free plan's credits. Kiro then used the server as an MCP client: the `codebook-clerk` agent called list_templates, encode_message and decode_codegram to encode a hazard report, decode it in Spanish and check a garbled codegram (see docs/KIRO_LOG.md).
