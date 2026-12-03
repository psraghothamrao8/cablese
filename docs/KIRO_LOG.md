# Kiro log

How Kiro was used to build Cablese, in order. Credits are from `kiro-cli chat --no-interactive "/usage"` after each step (Kiro free plan: 50 credits a month).
Work not done by Kiro is marked as such. Prompts sent to Kiro are summarised; outputs are quoted briefly.

| Date (IST) | Kiro surface | What it did | Credits used (running total) |
| :--- | :--- | :--- | :--- |
| 2 Dec 2026 | (by hand) | Steering docs, IDE hooks, agent configs, MCP settings and project scaffold written by hand before Kiro was installed. `kiro-cli agent validate` passed for both agents once Kiro was signed in. | 0 |
| 3 Dec 2026, 8:00 AM | kiro-cli 3.8.1, default agent, headless (`chat --no-interactive`) | Wrote four specs from docs/CODEBOOK_FORMAT.md and docs/CODEC_API.md: codec-core, codebook-v1, mutilation-repair, mcp-server (12 files, about 1,280 lines, EARS acceptance criteria, correctness properties). Flagged a conflict between the brief (5-bit letters) and the format doc (6-bit symbols) and recorded it in the design. | 5.3 |
| 3 Dec 2026, 8:05 AM | kiro-cli, custom agent `cablese-builder` (postToolUse hook runs vitest after every write) | Implemented codec-core test-first: bit writer/reader, CRC-16, seven field codecs, presence bits, width bounds, envelope, Crockford base-32, spoken words. 43 files, 112 tests (property tests with fast-check). Updated its own spec to the 6-bit text alphabet. Run ended on a service throttle at 111/112 passing. | 28.7 |
| 3 Dec 2026, 8:20 AM | kiro-cli, `cablese-builder` | Retry to fix the last failure; throttled by the service before doing any work. | 28.7 |
| 3 Dec 2026, 8:25 AM | (by hand) | The failing property (P1 bit round trip) had found a real bug: `maxValue(31)` used `1 << 31`, which overflows in JavaScript. Fixed with `2 ** width - 1`, fixed the test arbitrary and five type errors. All 112 tests and `tsc` pass. | 28.7 |
