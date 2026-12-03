// Handler functions for the cablese MCP tools; plain objects in and out, no stdio.
import { decode, encode, listTemplates, plainText, render, validate } from '../src/codebook/index.ts';
import type { Lang, Message } from '../src/codebook/index.ts';

const LANGS = new Set<Lang>(['en', 'es', 'fr', 'hi']);

export class ToolInputError extends Error {}

export function checkLang(lang: unknown): Lang {
  const l = (lang ?? 'en') as Lang;
  if (!LANGS.has(l)) throw new ToolInputError(`lang must be one of en, es, fr, hi (got ${String(lang)})`);
  return l;
}

export function listTemplatesTool(input: { lang?: string } = {}) {
  const lang = checkLang(input.lang);
  return listTemplates().map((t) => ({
    id: t.id,
    key: t.key,
    title: t.title[lang],
    summary: t.summary[lang],
    fields: t.fields.map((f) => ({
      key: f.key,
      type: f.type,
      optional: !!f.optional,
      label: f.label[lang],
      ...(f.options ? { options: f.options.map((o) => o.key) } : {}),
      ...(f.min !== undefined ? { min: f.min, max: f.max, step: f.step ?? 1, unit: f.unit } : {}),
      ...(f.type === 'counts' ? { max: f.max } : {}),
      ...(f.maxChars ? { maxChars: f.maxChars } : {}),
    })),
  }));
}

export function encodeMessageTool(input: { message: Message; lang?: string }) {
  const lang = checkLang(input.lang);
  const problems = validate(input.message);
  if (problems.length) throw new ToolInputError(`invalid message: ${problems.join('; ')}`);
  const e = encode(input.message);
  const text = plainText(input.message, lang);
  return {
    compact: e.compact,
    compactGroups: e.compactGroups,
    spoken: e.spoken,
    bits: e.bits,
    charsPerGroup: e.charsPerGroup,
    report: render(input.message, lang),
    plainText: text,
    plainChars: text.length,
  };
}

export function decodeCodegramTool(input: { codegram: string; lang?: string }) {
  const lang = checkLang(input.lang);
  const r = decode(String(input.codegram ?? ''));
  if (r.ok) {
    return {
      ok: true,
      version: r.version,
      message: r.message,
      report: render(r.message, lang),
      plainText: plainText(r.message, lang),
      ...(r.repaired ? { repaired: { index: r.repaired.index, from: r.repaired.from, to: r.repaired.to, kind: r.repaired.kind } } : {}),
    };
  }
  return {
    ok: false,
    error: r.error,
    detail: r.detail,
    ...(r.at !== undefined ? { at: r.at } : {}),
    repairs: r.repairs.map((c) => ({ index: c.index, from: c.from, to: c.to, kind: c.kind, report: plainText(c.message, lang) })),
  };
}
