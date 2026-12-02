// Development stand-in for src/codebook/index.ts so the UI can be built before the codec lands.
// It is NOT the Cablese codec: it base-32 encodes JSON, so codegrams are long. Replaced via codec-port.ts.
import book from '../../codebook/v1.json';
import type { DecodeResult, Encoded, Lang, Message, Rendered, Template } from './types.ts';

const A = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const templates = (book as unknown as { templates: Template[] }).templates;

export function listTemplates(): Template[] { return templates; }
export function validate(_m: Message): string[] { return []; }

export function encode(m: Message): Encoded {
  const bytes = new TextEncoder().encode(JSON.stringify(m));
  let bits = '';
  bytes.forEach((b) => (bits += b.toString(2).padStart(8, '0')));
  while (bits.length % 5) bits += '0';
  let compact = '';
  for (let i = 0; i < bits.length; i += 5) compact += A[parseInt(bits.slice(i, i + 5), 2)];
  const compactGroups = compact.match(/.{1,5}/g) ?? [];
  const t = templates.find((x) => x.key === m.template)!;
  const per = Math.floor(bits.length / Math.max(1, t.fields.length));
  return {
    bits: bits.length, compact, compactGroups,
    spoken: compactGroups.map((g) => g.toLowerCase()),
    spans: t.fields.map((f, i) => ({ field: f.key, start: i * per, end: (i + 1) * per })),
    charsPerGroup: 5,
  };
}

export function decode(input: string): DecodeResult {
  const s = input.toUpperCase().replace(/[^0-9A-Z]/g, '');
  if (!s) return { ok: false, error: 'empty', detail: 'Nothing to decode.', repairs: [] };
  let bits = '';
  for (const c of s) { const v = A.indexOf(c); if (v < 0) return { ok: false, error: 'bad_symbol', detail: c, repairs: [] }; bits += v.toString(2).padStart(5, '0'); }
  const bytes = new Uint8Array(Math.floor(bits.length / 8));
  for (let i = 0; i < bytes.length; i++) bytes[i] = parseInt(bits.slice(i * 8, i * 8 + 8), 2);
  try { return { ok: true, message: JSON.parse(new TextDecoder().decode(bytes).replace(/\0+$/, '')), version: 1 }; }
  catch { return { ok: false, error: 'crc', detail: 'Check failed.', repairs: [] }; }
}

export function render(m: Message, lang: Lang): Rendered {
  const t = templates.find((x) => x.key === m.template)!;
  const lines = t.fields.filter((f) => m.values[f.key] !== undefined).map((f) => {
    const v = m.values[f.key];
    let value = '';
    if (f.type === 'enum') value = f.options!.find((o) => o.key === v)?.label[lang] ?? String(v);
    else if (f.type === 'flags') value = (v as string[]).map((k) => f.options!.find((o) => o.key === k)?.label[lang] ?? k).join(', ');
    else if (f.type === 'counts') value = Object.entries(v as Record<string, number>).map(([k, n]) => `${f.options!.find((o) => o.key === k)?.label[lang] ?? k}: ${n}`).join(', ');
    else if (f.type === 'time') { const t2 = v as { day: number; minutes: number }; value = `${String(Math.floor(t2.minutes / 60)).padStart(2, '0')}:${String(t2.minutes % 60).padStart(2, '0')} UTC${t2.day ? ` +${t2.day}` : ''}`; }
    else if (f.type === 'position') { const p = v as { lat: number; lon: number }; value = `${p.lat.toFixed(5)}, ${p.lon.toFixed(5)}`; }
    else value = `${v}${f.unit ? ' ' + f.unit : ''}`;
    return { label: f.label[lang], value, verbatim: f.type === 'text' };
  });
  return { title: t.title[lang], lines };
}

export function plainText(m: Message, lang: Lang): string {
  const r = render(m, lang);
  return [r.title, ...r.lines.map((l) => `${l.label}: ${l.value}`)].join('\n');
}
