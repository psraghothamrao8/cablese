---
inclusion: fileMatch
fileMatchPattern: ["src/codec/**", "src/codebook/**", "src/repair/**", "codebook/**", "mcp/**"]
---
# Codec rules (never break these)

1. Bit order is most-significant bit first, within a byte and across fields.
2. Every codegram starts with the codebook version (4 bits) and the template id.
3. A published codebook version is frozen. Changes go into a new version;
   decoders keep every old version so old codegrams still decode.
4. Decoders never throw. Every decode returns a typed result:
   `{ ok: true, message }` or `{ ok: false, error, candidates? }`.
5. Integrity: CRC-16/CCITT-FALSE over the payload bits, appended before rendering.
6. Compact rendering uses Crockford base-32 (no I, L, O, U; case-insensitive;
   decoder maps I/L to 1 and O to 0). Spoken rendering uses the fixed
   pronounceable word list; both renderings carry identical bits.
7. Integer fields declare min, max and step; encoders reject out-of-range
   values instead of clamping silently.
8. Codegram length must stay within the bound computed from the template, and
   tests must assert that bound.
