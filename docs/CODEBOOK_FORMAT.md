# Codebook data format (input to the codec)

Files: `codebook/v1.json` (templates, labels in en/es/fr/hi) and `codebook/words-v1.json` (256-word list for free text).
The codec derives the bit layout from the JSON deterministically, in declaration order. Never reorder or delete entries in a published version; add a new version instead.

## Template
`{ id (1..31), key, title{lang}, summary{lang}, fields[] }`

## Field types and suggested bit encoding
| type | JSON | bits |
| --- | --- | --- |
| `enum` | `options[]` | ceil(log2(n)) |
| `flags` | `options[]` (multi-select) | one bit per option |
| `counts` | `options[]`, `max` | one presence bit per option, then 4 bits (0..max) for each present option |
| `int` | `min`, `max`, optional `step`, `unit` | ceil(log2((max-min)/step + 1)) |
| `time` | UTC time of day plus day offset | 3 bits day offset (0..7 days from the message date) + 7 bits quarter-hour of day (0..95), 15-minute resolution |
| `position` | lat/lon | absolute: lat 21 bits, lon 22 bits (about 10 m); optional relative mode later |
| `text` | `maxChars` | token stream: 1 flag bit + 8-bit word index (words-v1) or 6-bit character from a 64-symbol alphabet; end token |

Every field with `"optional": true` gets one presence bit before its value.

## Envelope
`[codebook version: 4 bits][template id: 5 bits][fields ...][CRC-16 over all previous bits]`, then padded to whole symbols. Rendered as Crockford base-32 groups of 5 (compact) or pronounceable code words (spoken). Both renderings carry the same bits.

## Decoding to a report
Report = template title + one line per present field: `label: value`, in the chosen language. Enum/flags/counts use option labels; ints show value and unit; time shows `HH:MM UTC` plus `+n day`; position shows decimal degrees (5 places); text is shown verbatim with `ui.noteVerbatim`.
