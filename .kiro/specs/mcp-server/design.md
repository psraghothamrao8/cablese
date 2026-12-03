# mcp-server — Design

## Module

```
mcp/
  server.ts       entry: SDK server, tool registration, stdio connect
  tools.ts        tool definitions, JSON schemas, handler adapters
  tools.test.ts   handler-level tests (no process spawn)
  smoke.test.ts   spawns `npx tsx mcp/server.ts`, MCP round trip
```

`server.ts` stays tiny: build the SDK server, register tools from
`tools.ts`, connect. Everything testable lives in handler functions that
take a plain object and return a plain object or a tool error, so tests
run without stdio (NFR2).

## Tool surface

Common conventions: inputs and outputs are JSON-serialisable; all codec
interaction goes through `src/codebook/index.ts` (FR8); a `lang` string
parameter, default `'en'`, validated against `en|es|fr|hi` before any
codec call (FR5).

### list_templates (FR2)

- Input: none.
- Handler: `listTemplates()`; output: array of
  `{ id, key, title, summary, fields: [{ key, type, optional, label,
  options?: [key] }] }` with the requested labels.

### encode_message (FR3)

- Input: `{ message: Message (template, values), lang }`.
- Handler: `validate` first; problems -> MCP tool error with the
  problems array (the codec `encode` throw never fires, because we gate
  on `validate`). Then `encode`, `render(m, lang)`, `plainText(m, lang)`
  and the template bound (from the codec width table via the API's
  Encoded data).
- Output: `{ compact, compactGroups, spoken, bits, charsPerGroup,
  report, plainText, plainChars }`.

### decode_codegram (FR4)

- Input: `{ codegram: string, lang }`.
- Handler: `decode(codegram)`. If `ok: true`: also `render` and
  `plainText` of the (repaired) message; include `repaired` when
  present. If `ok: false`: map the union to
  `{ ok: false, error, detail, at?, repairs: [{ index, from, to, kind,
  report }] }` where each candidate's report is rendered in `lang` so
  the user can pick. Never a guessed message (FR4).

## Process and transport (FR6)

- `McpServer` from `@modelcontextprotocol/sdk` over `StdioServerTransport`.
- stdout carries only MCP protocol; any diagnostics go to stderr.
- Exit on transport close; no long-running timers.

## Error handling (FR7)

- Every handler is wrapped by `isolateError(fn)`: returns the handler's
  value, or an MCP tool error (`{ code: 'internal', message }`) when the
  handler throws, logging to stderr.
- `validate` problems and `lang` violations become typed tool errors
  with the problem list in the message, so the calling agent can fix the
  input rather than retry blindly.
- The decode branch needs no try/catch (the API never throws, P4), but
  the wrapper covers adapter bugs.

## Data flow

```
MCP client (Kiro) --stdio--> server.ts
  -> tools.ts handler
     -> src/codebook/index.ts  (listTemplates | validate+encode+render |
        decode+render)
  -> JSON content back over stdio
```

No network, no filesystem beyond the bundled codebook (privacy.md, FR6).

## Testing strategy

- `tools.test.ts` (handler level): fixed example messages for the three
  tools, invalid message (problems surfaced), invalid lang, ok and
  repaired and ambiguous decode outputs. Uses the codebook arbitraries
  for random inputs.
- Property (adapter level, in `tools.prop.test.ts`): P7 round trip via
  handlers; P4 random-string decode never throws.
- `smoke.test.ts`: spawn `npx tsx mcp/server.ts`, open a stdio MCP
  client session, call `list_templates`, `encode_message` (random valid
  message from the arbitraries), `decode_codegram` on the result, and
  one mutated codegram (unique repair expected or crc error) — the
  end-to-end gate for FR1..FR6. Skipped when the environment cannot
  spawn processes, with a documented reason.
- Package config: `@modelcontextprotocol/sdk` and `tsx` as dev
  dependencies (NFR1); the server itself runs in Node 22.
