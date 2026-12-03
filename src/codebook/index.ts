// Public codec API (docs/CODEC_API.md). The UI and the MCP server import only from here.
import { normalise } from '../codec/base32.ts';
import { spokenToCompact, SYLLABARY } from '../codec/spoken.ts';
import { isErr } from '../codec/errors.ts';
import { repairSearch } from '../repair/search.ts';
import { CODEBOOK } from './load.ts';
import { parseSymbols, validate, encode, templateBound } from './codegram.ts';
import { render, plainText } from './render.ts';
import type { DecodeResult, Repair, Template } from './types.ts';

export type * from './types.ts';
export { validate, encode, render, plainText, templateBound };

export function listTemplates(): Template[] {
  return CODEBOOK.templates;
}

const SYLLABLES = new Set(SYLLABARY);

/** True when the input looks like spoken code words (hyphen-joined syllables). */
function looksSpoken(input: string): boolean {
  const words = input.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length || !words.some((w) => w.includes('-'))) return false;
  return words.every((w) => w.split('-').every((s) => SYLLABLES.has(s)));
}

/** Decode a compact or spoken codegram. Repairs one garbled symbol when the repair is unique. Never throws. */
export function decode(input: string): DecodeResult {
  try {
    if (typeof input !== 'string' || input.trim() === '') {
      return { ok: false, error: 'empty', detail: 'nothing to decode', repairs: [] };
    }
    let symbols: string;
    if (looksSpoken(input)) {
      const c = spokenToCompact(input);
      if (isErr(c)) return { ok: false, error: 'bad_symbol', detail: c.detail, at: c.at, repairs: [] };
      symbols = c;
    } else {
      symbols = normalise(input.replace(/\s+/g, ''));
    }
    const first = parseSymbols(symbols);
    if (first.ok) return { ok: true, message: first.message, version: first.version };
    // A repair candidate must pass the CRC, parse, AND be the exact canonical
    // encoding of the message it decodes to. The canonical check is what stops a
    // deleted or inserted symbol from being "repaired" into a different message
    // (FR1); a substitution can also make a valid codegram look truncated, so
    // truncation alone does not rule repair out.
    if (first.error === 'empty') return { ...first, repairs: [] };

    const candidates = repairSearch(symbols, (syms: string[]) => {
      const joined = syms.join('');
      const p = parseSymbols(joined);
      if (!p.ok) return { ok: false as const };
      try {
        return encode(p.message).compact === joined ? { ok: true as const, message: p.message } : { ok: false as const };
      } catch {
        return { ok: false as const };
      }
    });
    const repairs: Repair[] = candidates.map(({ index, from, to, kind, message }) => ({ index, from, to, kind, message }));
    if (repairs.length === 1) {
      return { ok: true, message: repairs[0].message, version: CODEBOOK.version, repaired: repairs[0] };
    }
    const detail = repairs.length > 1
      ? `${first.detail}. ${repairs.length} single-character repairs would fit; pick the one that makes sense`
      : first.detail;
    return { ok: false, error: first.error, detail, at: first.at, repairs };
  } catch (e) {
    return { ok: false, error: 'crc', detail: `the codegram does not parse (${(e as Error).message})`, repairs: [] };
  }
}
