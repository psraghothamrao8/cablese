import v1 from '../../codebook/v1.json';
import wordsV1 from '../../codebook/words-v1.json';
import type { Codebook, Template } from './types.ts';

const TYPES = new Set(['enum', 'flags', 'counts', 'int', 'time', 'position', 'text']);

/** Structural check of a codebook; throws at import time on a broken file (FR2). */
export function checkCodebook(cb: Codebook, words: readonly string[]): void {
  if (!Number.isInteger(cb.version) || cb.version < 0 || cb.version > 15) throw new Error(`codebook version ${cb.version} outside 0..15`);
  if (words.length < 1 || words.length > 256) throw new Error(`word list has ${words.length} entries, expected 1..256`);
  const ids = new Set<number>();
  const keys = new Set<string>();
  for (const t of cb.templates) {
    if (!Number.isInteger(t.id) || t.id < 1 || t.id > 31) throw new Error(`template ${t.key}: id ${t.id} outside 1..31`);
    if (ids.has(t.id) || keys.has(t.key)) throw new Error(`template ${t.key}: duplicate id or key`);
    ids.add(t.id);
    keys.add(t.key);
    const fkeys = new Set<string>();
    for (const f of t.fields) {
      if (!TYPES.has(f.type)) throw new Error(`${t.key}.${f.key}: unknown type ${f.type}`);
      if (fkeys.has(f.key)) throw new Error(`${t.key}.${f.key}: duplicate field key`);
      fkeys.add(f.key);
      if ((f.type === 'enum' || f.type === 'flags' || f.type === 'counts') && !(f.options && f.options.length > 0)) {
        throw new Error(`${t.key}.${f.key}: needs options`);
      }
      if (f.type === 'int' && !(Number.isInteger(f.min) && Number.isInteger(f.max) && f.max! >= f.min!)) {
        throw new Error(`${t.key}.${f.key}: int needs min <= max`);
      }
      if (f.type === 'counts' && !(Number.isInteger(f.max) && f.max! >= 0)) throw new Error(`${t.key}.${f.key}: counts needs max`);
      if (f.type === 'text' && !(Number.isInteger(f.maxChars) && f.maxChars! > 0)) throw new Error(`${t.key}.${f.key}: text needs maxChars`);
    }
  }
}

export const CODEBOOK = v1 as unknown as Codebook;
export const WORDS: readonly string[] = (wordsV1 as { words: string[] }).words;
checkCodebook(CODEBOOK, WORDS);

export const TEMPLATES_BY_KEY = new Map<string, Template>(CODEBOOK.templates.map((t) => [t.key, t]));
export const TEMPLATES_BY_ID = new Map<number, Template>(CODEBOOK.templates.map((t) => [t.id, t]));
