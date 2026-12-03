// Message -> report lines in one of the codebook languages.
import { CODEBOOK, TEMPLATES_BY_KEY } from './load.ts';
import type { Field, FieldValue, Lang, Message, PositionValue, Rendered, TimeValue } from './types.ts';

const ui = (key: string, lang: Lang) => CODEBOOK.ui[key]?.[lang] ?? CODEBOOK.ui[key]?.en ?? key;
const pad2 = (n: number) => String(n).padStart(2, '0');

function optionLabel(f: Field, key: string, lang: Lang): string {
  const o = (f.options ?? []).find((x) => x.key === key);
  return o ? o.label[lang] ?? o.label.en : key;
}

function formatValue(f: Field, v: FieldValue, lang: Lang): string {
  switch (f.type) {
    case 'enum':
      return optionLabel(f, v as string, lang);
    case 'flags': {
      const list = v as string[];
      return list.length ? list.map((k) => optionLabel(f, k, lang)).join(', ') : ui('no', lang);
    }
    case 'counts': {
      const entries = Object.entries(v as Record<string, number>);
      return entries.length ? entries.map(([k, n]) => `${optionLabel(f, k, lang)} × ${n}`).join(', ') : ui('no', lang);
    }
    case 'int': {
      const unit = f.unit ?? '';
      const sep = unit === '%' || unit === '°' ? '' : ' ';
      return unit ? `${v}${sep}${unit}` : String(v);
    }
    case 'time': {
      const t = v as TimeValue;
      const hm = `${pad2(Math.floor(t.minutes / 60))}:${pad2(t.minutes % 60)} ${ui('utc', lang)}`;
      return t.day > 0 ? `${hm} ${ui('dayPlus', lang).replace('{n}', String(t.day))}` : hm;
    }
    case 'position': {
      const p = v as PositionValue;
      return `${p.lat.toFixed(5)}, ${p.lon.toFixed(5)}`;
    }
    case 'text':
      return v as string;
  }
}

export function render(m: Message, lang: Lang): Rendered {
  const t = TEMPLATES_BY_KEY.get(m.template);
  if (!t) return { title: m.template, lines: [] };
  const lines: Rendered['lines'] = [];
  for (const f of t.fields) {
    const v = m.values[f.key];
    if (v === undefined) continue;
    const line: Rendered['lines'][number] = { label: f.label[lang] ?? f.label.en, value: formatValue(f, v, lang) };
    if (f.type === 'text') line.verbatim = true;
    lines.push(line);
  }
  return { title: t.title[lang] ?? t.title.en, lines };
}

export function plainText(m: Message, lang: Lang): string {
  const r = render(m, lang);
  return [r.title, ...r.lines.map((l) => `${l.label}: ${l.value}`)].join('\n');
}
