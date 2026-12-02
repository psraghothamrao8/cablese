---
inclusion: always
---
# Project structure

```
codebook/            versioned codebook JSON (templates, phrases, translations)
src/codec/           bit writer/reader, field codecs, base-32 + spoken renderings, CRC-16
src/codebook/        loads and validates codebook JSON, encode/decode by template
src/repair/          mutilation detection and repair search
src/ui/              compose, decode, codebook and about screens (DOM only)
mcp/                 cablese-mcp stdio server (encode_message, decode_codegram, list_templates)
docs/                KIRO_LOG.md and design notes
.kiro/               steering, specs, hooks, agents, MCP settings
```

- Tests live next to the code: `foo.ts` and `foo.test.ts`.
- Property tests are named `*.prop.test.ts` so hooks can run them on their own.
- One spec per feature under `.kiro/specs/<feature>/` with
  `requirements.md`, `design.md`, `tasks.md`.
