# Cablese

**The telegraph codebook, raised for the satellite age.**

Live app: **https://psraghothamrao8.github.io/cablese/** (works offline in the browser, nothing is uploaded)
Demo video: **https://youtu.be/4ruNr3pYbJE**
Kiroween 2026 entry, category **Resurrection**. Built with Kiro.

In the 1890s a cable was paid for by the word, so merchants and shipping lines bought codebooks in which one invented word stood for a whole sentence. The clipped language of the wire was called *cablese*. The telephone made it obsolete.

The problem came back. A Garmin inReach message is limited to 160 characters, including the recipient's address, and an APRS radio message line to 67. When someone is hurt on a mountain the report that matters is long: who, how many, what injuries, can they move, what they need, exactly where. Cablese brings the codebook back for these pipes:

- A **compose** form turns a full report into a short **codegram** that fits one message. The example SOS report is 330 characters as plain English and 58 as a codegram.
- The receiver **decodes** it offline, **in their own language** (English, Spanish, French or Hindi), because the codegram carries meaning, not words.
- If a character is **garbled** in transit, a 16-bit check catches it and Cablese searches for the single fix that makes it pass, as telegraph clerks did with "mutilated" code words.
- The same bits can be read aloud as **pronounceable code words** over a radio.
- An **MCP server** lets AI agents encode and decode codegrams (Kiro used it during development).

## Numbers from the bundled examples

| Message form | Plain English (chars) | Codegram (chars) |
| :--- | ---: | ---: |
| Check-in | 118 | 18 |
| SOS: medical emergency (with a 41-character note) | 330 | 58 |
| Position report | 78 | 16 |
| Delay or change of plan | 149 | 32 |
| Supply request | 123 | 19 |
| Hazard report | 90 | 16 |
| Free text only | 74 | 44 |

"Plain English" is the same report rendered as `label: value` lines, which is shorter than most people would actually type. Free text compresses least; structured fields are where the codebook wins.

## How it works

1. **Codebook** (`codebook/v1.json`): seven message forms, each a list of typed fields: choices, multi-select flags, counts, bounded integers, day and time (15 minutes), position (about 10 m), and short free text. Labels in four languages. A published edition is never edited, only succeeded.
2. **Bits**: each field takes only the bits its range needs (one choice of four costs 2 bits; a position 43). Optional fields carry a presence bit. The payload starts with the codebook edition (4 bits) and form number (5 bits) and ends with a CRC-16.
3. **Rendering**: Crockford base-32 groups of five (no I, L, O or U, so handwriting and radios do not confuse them), or pronounceable code words for voice.
4. **Repair**: if the CRC fails, every single-character substitution and adjacent swap is tried; a fix is accepted only when exactly one candidate passes the CRC, parses, and is the canonical encoding of its message. Otherwise the candidates are listed and nothing is guessed.
5. Free text uses a 256-word field vocabulary (`codebook/words-v1.json`) with a 6-bit character fallback.

Specs: `.kiro/specs/`. Format notes: `docs/CODEBOOK_FORMAT.md`. Public API: `docs/CODEC_API.md`.

## How Kiro was used

The full, honest log with credit costs is in [`docs/KIRO_LOG.md`](docs/KIRO_LOG.md). In short:

- **Spec-driven development**: Kiro wrote all four specs (`codec-core`, `codebook-v1`, `mutilation-repair`, `mcp-server`): requirements in EARS form, design, task lists, and seven numbered **correctness properties** (P1 bit round trip, P2 base-32 round trip, P3 compact and spoken carry the same bits, P4 decode never throws, P5 every single-character mutation is detected, P6 length bound, P7 message round trip).
- **Property-based testing**: Kiro implemented `codec-core` and `mutilation-repair` test-first with fast-check. The properties caught two real bugs: an integer overflow in `maxValue(31)` (`1 << 31` in JavaScript), and a case where a codegram with a *deleted* character could be "repaired" into a different message. Kiro pinned the second one as a failing test instead of editing code outside its spec; it was fixed with the canonical-encoding check.
- **Steering** (`.kiro/steering/`): product, tech, structure, `codec-rules.md` (bit order, never change a published edition, decoders never throw) and `privacy.md` (no network calls).
- **Custom agents** (`.kiro/agents/`): `cablese-builder` implements one spec task at a time with a `postToolUse` hook that runs the tests after every write; `codebook-clerk` proposes new message forms and may only write under `codebook/` and `.kiro/specs/`.
- **Hooks** (`.kiro/hooks/`): run the property tests when codec files change, validate the codebook when its JSON changes, keep the Kiro log in step with task lists, and review UI files for accessibility.
- **MCP**: `mcp/server.ts` exposes `list_templates`, `encode_message` and `decode_codegram`. It is registered in `.kiro/settings/mcp.json`, and Kiro used it as a client: it encoded a rockfall hazard report (38 characters against 133 plain), decoded it in Spanish, garbled one character and watched the repair.
- Not done by Kiro (to stay inside the free plan's 50 credits): the codebook layer and the MCP server were written by hand against Kiro's specs, and the UI and design by hand. Claude Code helped with those parts. Every such step is marked in the log.

## Run it

```
npm install
npm run dev        # app at http://localhost:5173
npm test           # 154 tests, including the property tests
npm run build
```

MCP server (stdio), for Kiro or any MCP client:

```
node --import tsx mcp/server.ts
```

## Known limitations

- Both ends need the same codebook edition. The app and the printed codebook are open, so anyone can host or print them.
- Free text compresses much less than form fields.
- Repair covers one substituted or swapped character. A *deleted* character can occasionally (7 in 2,000 random deletions in our test) decode as a different valid message; such decodes are always shown as "repaired", never silently.
- Spanish, French and Hindi wording has not been reviewed by professional translators.
- Cablese is not an emergency service and does not replace an SOS button.

## Credits

Fonts: IBM Plex Mono and Newsreader (SIL Open Font License), via Fontsource. Channel limits: Garmin inReach manual ("All messages are limited to 160 characters"), aprs.org message spec (67 characters per line). Example places are real; people and events are invented.

## License

MIT
