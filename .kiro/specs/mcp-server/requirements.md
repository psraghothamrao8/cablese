# mcp-server — Requirements

A stdio MCP server (`mcp/server.ts`, Node 22+, `@modelcontextprotocol/sdk`)
exposing `encode_message`, `decode_codegram` and `list_templates` over the
same public API from `src/codebook/index.ts`. Runnable as
`npx tsx mcp/server.ts`, matching `.kiro/settings/mcp.json` (server name
`cablese`, those three tools, `autoApprove`).

Depends on: codebook-v1 (the whole API), mutilation-repair (repair
results surface in `decode_codegram`).

## User stories

US1. As a Kiro user, I want to encode and decode Cablese codegrams from a
chat without opening the app, so I can test the codebook and the codec
while developing the UI.

US2. As an AI assistant helping a rescue team, I want a tool that decodes
an incoming codegram and returns the report plus repair information, so I
can relay the right message.

US3. As a developer, I want the MCP server to be a thin wrapper so the
codec stays the single source of truth (docs/CODEC_API.md: the UI and
MCP import only from `src/codebook/index.ts`).

## Functional requirements

- **FR1 — Tools.** THE SERVER SHALL expose exactly three MCP tools:
  `list_templates`, `encode_message`, `decode_codegram`, with
  JSON-schema-typed inputs and structured content, registered on the stdio
  transport.
- **FR2 — list_templates.** WHEN the tool is called, THE SYSTEM SHALL
  return the templates from `listTemplates()` (id, key, titles,
  summaries, fields with keys/types/labels and option keys) as structured
  (JSON) content.
- **FR3 — encode_message.** WHEN the tool is called with a valid Message
  (template key and values), THE SYSTEM SHALL return the compact string,
  the compact groups, the spoken words, the bit count, the worst-case
  length bound, and the plain-text report in a requested language
  (default en); WHEN the Message is invalid, THE SYSTEM SHALL return a
  tool error listing the `validate` problems (not a thrown server
  exception).
- **FR4 — decode_codegram.** WHEN the tool is called with a codegram
  string (compact or spoken), THE SYSTEM SHALL return the `DecodeResult`
  content: for `ok: true`, the message, version, repaired flag with the
  repair details, and the rendered report in a requested language
  (default en); for `ok: false`, the error kind, detail, and the repair
  candidates with their messages; and THE SYSTEM SHALL never return a
  partial/guessed decode when `ok: false`.
- **FR5 — Language parameter.** WHEN a tool accepts a `lang` parameter,
  THE SYSTEM SHALL accept exactly `en`, `es`, `fr`, `hi` and reject
  others with a tool error before touching the codec.
- **FR6 — Runtime.** WHEN started with `npx tsx mcp/server.ts`, THE
  SERVER SHALL connect over stdio, log nothing extraneous to stdout
  (stderr only for diagnostics), and respond to tool calls within normal
  process latency; it SHALL make no network calls (privacy.md).
- **FR7 — Error isolation.** WHEN a tool throws unexpectedly, THE SYSTEM
  SHALL convert it to an MCP tool error (isolateError), never crash the
  process and never hang the client.
- **FR8 — API fidelity.** THE SERVER SHALL import codec functionality
  only from `src/codebook/index.ts` (docs/CODEC_API.md) and duplicate no
  codec logic.

## Non-functional requirements

- **NFR1.** Node 22+, `@modelcontextprotocol/sdk` as the only server
  dependency (tech.md).
- **NFR2.** The server is thin: every tool body is a small adapter; no
  logic beyond mapping, language validation and error isolation.
- **NFR3.** A smoke test spawns the server, performs a
  `list_templates` -> `encode_message` -> `decode_codegram` round trip
  over stdio.

## Correctness properties (fast-check)

The server has no codec logic of its own (NFR2), so its property tests are
adapter-level, and the codec properties are inherited through the shared
API:

- **P7 round trip (adapter level).** For every template and random valid
  values: `decode_codegram(encode_message(m))` returns `ok: true` with a
  message deep-equal to `m` — run through the server's tool handlers
  (unit-level, not a spawned process) and once end-to-end (NFR3 smoke).
- **P4 decode never throws (adapter level).** For random strings fed to
  the decode tool handler, the result is a structured DecodeResult or a
  tool error, never a crash.
- **P5 mutation detection (inherited).** The end-to-end mutation check
  (every single-character mutation fails or uniquely repairs) runs once
  against the spawned server in the smoke suite.
- P1, P2, P3, P6 hold by the underlying specs' suites; this spec's tests
  do not duplicate them, only re-verify the tool surface.
