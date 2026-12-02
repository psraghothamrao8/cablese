---
inclusion: always
---
# Tech stack

- TypeScript (strict), Vite, vanilla DOM (no framework) for the app.
- Vitest for tests, fast-check for property-based tests.
- Node 22+ for the MCP server in `mcp/` (stdio transport, `@modelcontextprotocol/sdk`).
- Deployed as a static site to GitHub Pages by `.github/workflows/pages.yml`.
- PWA: a service worker caches the app shell so it works offline.

## Commands
- `npm test` runs every unit and property test once.
- `npm run build` type-checks and builds to `dist/`.
- `npm run dev` starts the dev server.

## Rules
- No runtime dependencies in `src/codec/` and `src/codebook/`: pure TypeScript,
  so the same code runs in the browser, in Node and in the MCP server.
- No network calls from the app at runtime (see privacy.md).
- Every public codec function gets a property test, not only examples.
- Prefer small pure functions; keep DOM code in `src/ui/` only.
