import './theme.css';
import { decode, encode, listTemplates, plainText, render, validate } from './codec-port.ts';
import type { DecodeResult, Encoded, Field, FieldValue, Lang, Message, Template } from './types.ts';

const LANGS: { code: Lang; name: string }[] = [
  { code: 'en', name: 'English' },
  { code: 'es', name: 'Español' },
  { code: 'fr', name: 'Français' },
  { code: 'hi', name: 'हिन्दी' },
];

/** Verified per-message limits (see docs/research_limits.md). */
const CHANNELS = [
  { name: 'SMS', limit: 160 },
  { name: 'inReach', limit: 160 },
  { name: 'APRS line', limit: 67 },
];

export const EXAMPLES: Record<string, Message> = {
  sos: {
    template: 'sos',
    values: {
      group: 3, patients: 1, injuries: ['leg_fracture', 'hypothermia'], conscious: 'alert', mobility: 'stretcher',
      request: 'air_evac', shelter: 'yes', water_days: 1, battery: 40,
      position: { lat: 46.55412, lon: 7.97987 }, note: 'below the ridge, orange tent, signal weak',
    },
  },
  checkin: { template: 'checkin', values: { status: 'camped', group: 4, next: { day: 1, minutes: 7 * 60 }, position: { lat: 30.73425, lon: 79.06684 } } },
  position: { template: 'position', values: { position: { lat: -41.28664, lon: 174.77557 }, moving: 'boat', heading: 135 } },
  delay: { template: 'delay', values: { reason: 'river', eta: { day: 1, minutes: 15 * 60 + 30 }, route: 'alternate', note: 'waiting for the water to drop' } },
  supply: { template: 'supply', values: { items: { water: 6, food: 4, batteries: 2 }, position: { lat: 27.98806, lon: 86.92528 } } },
  hazard: { template: 'hazard', values: { hazard: 'bridge_out', severity: 'danger', position: { lat: 61.10512, lon: -149.86213 } } },
  text: { template: 'text', values: { note: 'we are ok, camp at the lake tonight, back tomorrow morning' } },
};

const $ = <T extends HTMLElement = HTMLElement>(sel: string, root: ParentNode = document) => root.querySelector<T>(sel)!;
function h(tag: string, attrs: Record<string, string | boolean | undefined> = {}, ...kids: (Node | string | null | undefined)[]) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === false) continue;
    if (k === 'class') el.className = String(v);
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  for (const kid of kids) if (kid != null) el.append(kid);
  return el;
}

const templates = listTemplates();
const state = {
  tab: 'compose' as 'compose' | 'decode' | 'codebook' | 'about',
  message: structuredClone(EXAMPLES.sos) as Message,
  spoken: false,
  decodeInput: '',
  lang: 'es' as Lang,
  bookLang: 'en' as Lang,
};

/* ------------------------------------------------------------------ shell */
export function mount(root: HTMLElement) {
  root.innerHTML = '';
  root.append(
    h('header', { class: 'masthead' },
      h('div', { class: 'wordmark' }, h('h1', {}, 'Cablese'), h('span', { class: 'edition' }, 'Field Code · Ed. 1')),
      h('nav', { class: 'tabs', role: 'tablist', 'aria-label': 'Sections' },
        ...(['compose', 'decode', 'codebook', 'about'] as const).map((t) =>
          h('button', { role: 'tab', id: `tab-${t}`, 'aria-controls': 'view', 'data-tab': t }, t[0].toUpperCase() + t.slice(1)))),
    ),
    h('main', { class: 'page', id: 'view', role: 'tabpanel' }),
    h('footer', { class: 'colophon' }, 'Runs offline in this tab. Nothing you type leaves the device. Open source, MIT. ',
      h('a', { href: 'https://github.com/psraghothamrao8/cablese' }, 'Source and specs')),
  );
  root.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach((b) => b.addEventListener('click', () => go(b.dataset.tab as typeof state.tab)));
  const fromHash = location.hash.slice(1);
  if (fromHash.startsWith('c=')) { state.decodeInput = decodeURIComponent(fromHash.slice(2)); state.tab = 'decode'; }
  go(state.tab);
}

function go(tab: typeof state.tab) {
  state.tab = tab;
  document.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === tab)));
  const view = $('#view');
  view.setAttribute('aria-labelledby', `tab-${tab}`);
  view.innerHTML = '';
  if (tab === 'compose') composeView(view);
  if (tab === 'decode') decodeView(view);
  if (tab === 'codebook') codebookView(view);
  if (tab === 'about') aboutView(view);
}

/* ---------------------------------------------------------------- compose */
function composeView(view: HTMLElement) {
  view.append(
    h('p', { class: 'lede' }, 'In 1890 a cable cost by the word, so merchants sent ', h('em', {}, 'code words'),
      ' instead of sentences. A satellite messenger has the same problem. Fill in the report and Cablese turns it into a codegram that fits in one message.'),
    h('div', { class: 'grid' }, h('section', { class: 'paper card', id: 'form', 'aria-label': 'Report' }), h('section', { class: 'paper cable', id: 'cable', 'aria-label': 'Codegram' })),
  );
  drawForm();
  drawCable();
}

function tpl(): Template { return templates.find((t) => t.key === state.message.template)!; }

function drawForm() {
  const form = $('#form');
  const t = tpl();
  form.innerHTML = '';
  form.append(
    h('div', { class: 'card-head' }, h('h2', {}, 'Report'), h('span', { class: 'kicker' }, `Template ${String(t.id).padStart(2, '0')}`)),
    h('div', { class: 'templates', role: 'group', 'aria-label': 'Template' },
      ...templates.map((x) => {
        const b = h('button', { 'aria-pressed': String(x.key === t.key), class: x.key === 'sos' ? 'sos' : undefined, type: 'button' }, x.title.en);
        b.addEventListener('click', () => { state.message = structuredClone(EXAMPLES[x.key] ?? { template: x.key, values: {} }); drawForm(); drawCable(); });
        return b;
      })),
    h('p', { class: 'summary' }, t.summary.en),
    ...t.fields.map((f) => fieldRow(f)),
  );
}

function setValue(key: string, v: FieldValue | undefined) {
  if (v === undefined || v === '' || (Array.isArray(v) && v.length === 0)) delete state.message.values[key];
  else state.message.values[key] = v;
  drawCable();
}

function fieldRow(f: Field): HTMLElement {
  const id = `f-${f.key}`;
  const v = state.message.values[f.key];
  const row = h('div', { class: 'field', 'data-field': f.key });
  const label = f.type === 'flags' || f.type === 'counts' || f.type === 'time' || f.type === 'position'
    ? h('span', { class: 'label', id: `${id}-l` }, f.label.en)
    : h('label', { for: id }, f.label.en);
  if (f.optional) label.append(h('span', { class: 'opt' }, ' optional'));
  row.append(label);

  if (f.type === 'enum') {
    const sel = h('select', { id }) as HTMLSelectElement;
    if (f.optional) sel.append(h('option', { value: '' }, '(leave out)'));
    for (const o of f.options!) sel.append(h('option', { value: o.key, selected: o.key === v }, o.label.en));
    if (!f.optional && v === undefined) setTimeout(() => setValue(f.key, f.options![0].key));
    sel.addEventListener('change', () => setValue(f.key, sel.value || undefined));
    row.append(sel);
  } else if (f.type === 'flags') {
    const chosen = new Set((v as string[]) ?? []);
    const box = h('div', { class: 'chips', role: 'group', 'aria-labelledby': `${id}-l` });
    for (const o of f.options!) {
      const cb = h('input', { type: 'checkbox', checked: chosen.has(o.key) }) as HTMLInputElement;
      cb.addEventListener('change', () => { cb.checked ? chosen.add(o.key) : chosen.delete(o.key); setValue(f.key, f.options!.filter((x) => chosen.has(x.key)).map((x) => x.key)); });
      box.append(h('label', { class: 'chip' }, cb, o.label.en));
    }
    row.append(box);
  } else if (f.type === 'counts') {
    const counts = { ...((v as Record<string, number>) ?? {}) };
    const box = h('div', { class: 'counts', role: 'group', 'aria-labelledby': `${id}-l` });
    for (const o of f.options!) {
      const inp = h('input', { type: 'number', min: '0', max: String(f.max ?? 15), value: String(counts[o.key] ?? 0), id: `${id}-${o.key}` }) as HTMLInputElement;
      inp.addEventListener('input', () => {
        const n = Math.max(0, Math.min(f.max ?? 15, Math.round(Number(inp.value) || 0)));
        if (n) counts[o.key] = n; else delete counts[o.key];
        const ordered: Record<string, number> = {};
        for (const x of f.options!) if (counts[x.key]) ordered[x.key] = counts[x.key];
        setValue(f.key, Object.keys(ordered).length ? ordered : undefined);
      });
      box.append(h('label', { class: 'count', for: `${id}-${o.key}` }, h('span', {}, o.label.en), inp));
    }
    row.append(box);
  } else if (f.type === 'int') {
    const inp = h('input', { type: 'number', id, min: String(f.min), max: String(f.max), step: String(f.step ?? 1), value: v === undefined ? '' : String(v), inputmode: 'numeric' }) as HTMLInputElement;
    inp.addEventListener('input', () => {
      if (inp.value === '') return setValue(f.key, f.optional ? undefined : f.min);
      const step = f.step ?? 1;
      const n = Math.max(f.min!, Math.min(f.max!, Math.round((Number(inp.value) - f.min!) / step) * step + f.min!));
      setValue(f.key, n);
    });
    if (!f.optional && v === undefined) setTimeout(() => setValue(f.key, f.min));
    row.append(h('div', { class: 'inline' }, inp, f.unit ? h('span', { class: 'unit' }, f.unit) : null));
    row.append(h('span', { class: 'hint' }, `${f.min} to ${f.max}${f.step && f.step > 1 ? `, steps of ${f.step}` : ''}`));
  } else if (f.type === 'time') {
    const tv = v as { day: number; minutes: number } | undefined;
    const day = h('select', { id: `${id}-d`, 'aria-label': `${f.label.en}, day` }) as HTMLSelectElement;
    if (f.optional) day.append(h('option', { value: '' }, '(leave out)'));
    ['today', 'tomorrow', '+2 days', '+3 days', '+4 days', '+5 days', '+6 days', '+7 days'].forEach((d, i) => day.append(h('option', { value: String(i), selected: tv?.day === i }, d)));
    const time = h('input', { type: 'time', id, step: '900', value: tv ? `${String(Math.floor(tv.minutes / 60)).padStart(2, '0')}:${String(tv.minutes % 60).padStart(2, '0')}` : '', 'aria-label': `${f.label.en}, time UTC` }) as HTMLInputElement;
    const upd = () => {
      if (day.value === '' || !time.value) return setValue(f.key, f.optional ? undefined : { day: 0, minutes: 0 });
      const [hh, mm] = time.value.split(':').map(Number);
      setValue(f.key, { day: Number(day.value), minutes: Math.min(1425, Math.round((hh * 60 + mm) / 15) * 15) });
    };
    day.addEventListener('change', upd); time.addEventListener('change', upd);
    if (!f.optional && !tv) setTimeout(() => setValue(f.key, { day: 0, minutes: 18 * 60 }));
    row.append(h('div', { class: 'inline' }, day, time, h('span', { class: 'unit' }, 'UTC')));
    row.append(h('span', { class: 'hint' }, 'rounded to 15 minutes'));
  } else if (f.type === 'position') {
    const p = v as { lat: number; lon: number } | undefined;
    const inp = h('input', { id, value: p ? `${p.lat.toFixed(5)}, ${p.lon.toFixed(5)}` : '', placeholder: 'lat, lon', inputmode: 'decimal', 'aria-labelledby': `${id}-l` }) as HTMLInputElement;
    const hint = h('span', { class: 'hint' }, 'decimal degrees, about 10 m');
    inp.addEventListener('input', () => {
      const m = inp.value.match(/^\s*(-?\d+(?:\.\d+)?)\s*[,\s]\s*(-?\d+(?:\.\d+)?)\s*$/);
      if (!inp.value.trim()) { hint.textContent = 'decimal degrees, about 10 m'; return setValue(f.key, undefined); }
      if (!m || Math.abs(+m[1]) > 90 || Math.abs(+m[2]) > 180) { hint.textContent = 'type it as: 46.55412, 7.97987'; return; }
      hint.textContent = 'decimal degrees, about 10 m';
      setValue(f.key, { lat: +m[1], lon: +m[2] });
    });
    const gps = h('button', { type: 'button', class: 'btn ghost small' }, 'Use GPS');
    gps.addEventListener('click', () => navigator.geolocation?.getCurrentPosition(
      (pos) => { inp.value = `${pos.coords.latitude.toFixed(5)}, ${pos.coords.longitude.toFixed(5)}`; inp.dispatchEvent(new Event('input')); },
      () => { hint.textContent = 'location not available'; }, { enableHighAccuracy: true, timeout: 15000 }));
    row.append(h('div', { class: 'inline' }, inp, gps), hint);
  } else if (f.type === 'text') {
    const ta = h('textarea', { id, maxlength: String(f.maxChars ?? 60), rows: '2' }) as HTMLTextAreaElement;
    ta.value = (v as string) ?? '';
    const hint = h('span', { class: 'hint' }, '');
    const upd = () => { hint.textContent = `${ta.value.length}/${f.maxChars ?? 60} · common words are sent as one code each`; };
    ta.addEventListener('input', () => { upd(); setValue(f.key, ta.value.trim() ? ta.value : undefined); });
    upd();
    row.append(ta, hint);
  }

  row.addEventListener('mouseenter', () => lightGroups(f.key, true));
  row.addEventListener('mouseleave', () => lightGroups(f.key, false));
  row.addEventListener('focusin', () => lightGroups(f.key, true));
  row.addEventListener('focusout', () => lightGroups(f.key, false));
  return row;
}

let lastEncoded: Encoded | null = null;

function groupsFor(field: string, e: Encoded): number[] {
  const bitsPerGroup = e.charsPerGroup * 5;
  const out = new Set<number>();
  for (const s of e.spans) if (s.field === field) for (let b = s.start; b < s.end; b++) out.add(Math.floor(b / bitsPerGroup));
  return [...out];
}
function fieldsFor(group: number, e: Encoded): string[] {
  const bpg = e.charsPerGroup * 5;
  return e.spans.filter((s) => s.start < (group + 1) * bpg && s.end > group * bpg).map((s) => s.field);
}
function lightGroups(field: string, on: boolean) {
  if (!lastEncoded) return;
  const idx = groupsFor(field, lastEncoded);
  document.querySelectorAll<HTMLElement>('.groups .group').forEach((g, i) => g.classList.toggle('hot', on && idx.includes(i)));
}

function drawCable() {
  const cable = document.getElementById('cable');
  if (!cable) return;
  const t = tpl();
  const problems = validate(state.message);
  cable.innerHTML = '';
  let e: Encoded | null = null;
  if (!problems.length) {
    try { e = encode(state.message); } catch (err) { problems.push(String((err as Error).message ?? err)); }
  }
  lastEncoded = e;
  const chars = e ? e.compact.length : 0;
  const plain = plainText(state.message, 'en');

  cable.append(
    h('div', { class: 'cable-top' },
      h('div', {}, h('div', { class: 'title' }, 'Codegram'), h('div', { class: 'sub' }, 'Cablese Field Code, first edition')),
      h('span', { class: 'kicker' }, state.spoken ? 'Read aloud' : 'Compact')),
    h('div', { class: 'cable-meta' },
      meta('Code', 'CB-1'), meta('Template', t.title.en.split(':')[0]), meta('Groups', e ? String(state.spoken ? e.spoken.length : e.compactGroups.length) : '-'), meta('Characters', e ? String(chars) : '-')),
  );
  if (!e) {
    cable.append(h('div', { class: 'diag' }, problems.join(' ')));
    return;
  }
  const groups = h('div', { class: `groups reveal${state.spoken ? ' spoken' : ''}`, 'aria-live': 'polite', 'aria-label': 'Code groups' });
  (state.spoken ? e.spoken : e.compactGroups).forEach((g, i) => {
    const el = h('span', { class: 'group', tabindex: '0' }, g);
    const on = (yes: boolean) => fieldsFor(i, e!).forEach((k) => document.querySelector(`.field[data-field="${k}"]`)?.classList.toggle('hot', yes));
    el.addEventListener('mouseenter', () => on(true)); el.addEventListener('mouseleave', () => on(false));
    el.addEventListener('focus', () => on(true)); el.addEventListener('blur', () => on(false));
    groups.append(el);
  });
  const sent = state.spoken ? e.spoken.join(' ') : e.compactGroups.join(' ');
  cable.append(
    groups,
    h('div', { class: 'fits' },
      ...CHANNELS.map((c) => h('span', { class: `fit${sent.length > c.limit ? ' no' : ''}` }, `${c.name} · `, h('b', {}, String(sent.length)), `/${c.limit}`)),
      h('span', { class: 'stampmark' }, 'Checked · CRC-16')),
    compareRow('as plain English', plain.length, plain.length, true),
    compareRow('as a codegram', sent.length, plain.length, false),
  );
  const copy = h('button', { class: 'btn', type: 'button' }, 'Copy');
  copy.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(sent); copy.textContent = 'Copied'; } catch { copy.textContent = 'Select and copy'; }
    setTimeout(() => (copy.textContent = 'Copy'), 1400);
  });
  const toggle = h('button', { class: 'btn ghost', type: 'button', 'aria-pressed': String(state.spoken) }, state.spoken ? 'Compact form' : 'Read-aloud form');
  toggle.addEventListener('click', () => { state.spoken = !state.spoken; drawCable(); });
  const dec = h('button', { class: 'btn ghost', type: 'button' }, 'Decode it');
  dec.addEventListener('click', () => { state.decodeInput = sent; go('decode'); });
  cable.append(h('div', { class: 'actions' }, copy, toggle, dec));
}

function meta(k: string, v: string) { return h('div', {}, h('span', { class: 'k' }, k), h('span', { class: 'v' }, v)); }
function compareRow(label: string, n: number, max: number, plain: boolean) {
  const bar = h('div', { class: `bar${plain ? ' plain' : ''}`, role: 'img', 'aria-label': `${label}: ${n} characters` }, h('i', { style: `width:${Math.max(1, Math.min(100, (n / Math.max(1, max)) * 100)).toFixed(1)}%` }));
  return h('div', { class: 'compare' }, h('span', { class: 'lbl' }, label), bar, h('span', { class: 'n' }, `${n} ch`));
}

/* ----------------------------------------------------------------- decode */
function decodeView(view: HTMLElement) {
  const ta = h('textarea', { id: 'in', class: 'codegram-in', rows: '3', spellcheck: 'false', autocapitalize: 'characters', placeholder: 'Paste or type a codegram' }) as HTMLTextAreaElement;
  ta.value = state.decodeInput;
  const lang = h('select', { id: 'lang' }) as HTMLSelectElement;
  for (const l of LANGS) lang.append(h('option', { value: l.code, selected: l.code === state.lang }, l.name));
  const garble = h('button', { class: 'btn ghost', type: 'button' }, 'Garble one character');
  garble.addEventListener('click', () => {
    const s = ta.value;
    const idx = [...s].map((c, i) => (/[0-9A-Z]/i.test(c) ? i : -1)).filter((i) => i >= 0);
    if (!idx.length) return;
    const i = idx[Math.floor(Math.random() * idx.length)];
    const A = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
    let c = s[i];
    while (c.toUpperCase() === s[i].toUpperCase()) c = A[Math.floor(Math.random() * A.length)];
    ta.value = s.slice(0, i) + c + s.slice(i + 1);
    upd();
  });
  const out = h('section', { class: 'paper received', id: 'received', 'aria-live': 'polite' });
  const upd = () => { state.decodeInput = ta.value; state.lang = lang.value as Lang; drawReport(out, decode(ta.value)); };
  ta.addEventListener('input', upd);
  lang.addEventListener('change', upd);
  view.append(
    h('p', { class: 'lede' }, 'The codegram carries meaning, not words, so it can be read in another language than it was written in. Garble a character to see the transmission check at work.'),
    h('div', { class: 'grid' },
      h('section', { class: 'paper card' },
        h('div', { class: 'card-head' }, h('h2', {}, 'Incoming'), h('span', { class: 'kicker' }, 'Decode')),
        h('div', { class: 'field' }, h('label', { for: 'in' }, 'Codegram'), ta),
        h('div', { class: 'field' }, h('label', { for: 'lang' }, 'Read it in'), lang),
        h('div', { class: 'actions bare' }, garble)),
      out),
  );
  upd();
}

function drawReport(out: HTMLElement, r: DecodeResult) {
  out.innerHTML = '';
  out.append(h('div', { class: 'cable-top' }, h('div', {}, h('div', { class: 'title' }, 'Received'), h('div', { class: 'sub' }, 'Decoded on this device')), h('span', { class: 'kicker' }, LANGS.find((l) => l.code === state.lang)!.name)));
  if (!r.ok) {
    if (r.error === 'empty') { out.append(h('p', { class: 'empty' }, 'Waiting for a codegram.')); return; }
    const msg = r.error === 'crc'
      ? r.repairs.length
        ? `The check failed. ${r.repairs.length} single-character fixes would make it pass; the likeliest are listed below.`
        : 'The check failed and no single-character fix explains it. Ask the sender to repeat the codegram.'
      : r.detail;
    out.append(h('div', { class: 'diag' }, msg));
    for (const rep of r.repairs.slice(0, 3)) {
      const rr = render(rep.message, state.lang);
      out.append(h('div', { class: 'report candidate' }, h('h3', {}, `If character ${rep.index + 1} is ${rep.to}: ${rr.title}`)));
    }
    return;
  }
  if (r.repaired) {
    const g = Math.floor(r.repaired.index / 5) + 1, c = (r.repaired.index % 5) + 1;
    out.append(h('div', { class: 'diag' }, r.repaired.kind === 'transposition'
      ? `Two characters in group ${g} arrived swapped. Only one order passes the check, so it was repaired.`
      : `Group ${g}, character ${c} arrived as `, ...(r.repaired.kind === 'substitution' ? [h('code', {}, r.repaired.from), ' but only ', h('code', {}, r.repaired.to), ' passes the check. Repaired.'] : [])));
  }
  const rr = render(r.message, state.lang);
  out.append(h('div', { class: 'report reveal' }, h('h3', {}, rr.title),
    h('dl', {}, ...rr.lines.flatMap((l) => [h('dt', {}, l.label), h('dd', { class: l.verbatim ? 'verbatim' : undefined }, l.value)]))));
}

/* --------------------------------------------------------------- codebook */
function codebookView(view: HTMLElement) {
  const lang = h('select', { id: 'blang', 'aria-label': 'Language' }) as HTMLSelectElement;
  for (const l of LANGS) lang.append(h('option', { value: l.code, selected: l.code === state.bookLang }, l.name));
  const list = h('div', { class: 'book' });
  const draw = () => {
    state.bookLang = lang.value as Lang;
    const L = state.bookLang;
    list.innerHTML = '';
    for (const t of templates) {
      list.append(h('article', { class: 'paper entry' },
        h('div', { class: 'card-head' }, h('h2', {}, t.title[L]), h('span', { class: 'kicker' }, `No. ${String(t.id).padStart(2, '0')}`)),
        h('p', { class: 'summary' }, t.summary[L]),
        h('dl', {}, ...t.fields.flatMap((f) => [
          h('dt', {}, f.label[L]),
          h('dd', {}, f.options ? f.options.map((o) => o.label[L]).join(' · ') : f.type === 'int' ? `${f.min} to ${f.max}${f.unit ? ' ' + f.unit : ''}` : f.type === 'time' ? 'day and time, UTC, 15 min' : f.type === 'position' ? 'latitude, longitude, about 10 m' : `free text, up to ${f.maxChars} characters`),
        ]))));
    }
  };
  lang.addEventListener('change', draw);
  const print = h('button', { class: 'btn ghost', type: 'button' }, 'Print the codebook');
  print.addEventListener('click', () => window.print());
  view.append(
    h('p', { class: 'lede' }, 'Both ends hold the same codebook. This is edition 1: seven message forms, each field with a fixed set of meanings. A published edition is never changed, only succeeded.'),
    h('div', { class: 'toolbar' }, h('label', { for: 'blang' }, 'Show in'), lang, print),
    list);
  draw();
}

/* ------------------------------------------------------------------ about */
function aboutView(view: HTMLElement) {
  view.append(h('article', { class: 'paper essay' },
    h('h2', {}, 'Why a codebook'),
    h('p', {}, 'Telegraph companies charged by the word. By the 1880s merchants, shipping lines and newspapers bought thick codebooks in which one invented word stood for a whole sentence. Reporters squeezed the rest into "cablese", the clipped language of the wire. The books were printed for decades and then the telephone made them obsolete.'),
    h('p', {}, 'The problem came back. A satellite messenger such as a Garmin inReach limits a message to 160 characters, an APRS radio message line to 67, and every message can take minutes to get through or cost money. When someone is hurt on a mountain, the report that matters is long: who, how many, what injuries, can they move, what do they need, where exactly.'),
    h('h2', {}, 'How it works'),
    h('ol', {},
      h('li', {}, 'Each message form in the codebook lists its fields and their allowed values. A choice from a list costs a few bits, a number only as many bits as its range needs, a position about 43 bits.'),
      h('li', {}, 'The bits are prefixed with the codebook edition and the form number, and sealed with a 16-bit check (CRC-16).'),
      h('li', {}, 'The bits are written as groups of five letters and digits (Crockford base-32, no I, L, O or U), or as pronounceable code words for reading over a radio.'),
      h('li', {}, 'The receiver decodes with the same edition, in any language the codebook has. If one character was garbled on the way, the check fails and Cablese searches for the single fix that makes it pass.')),
    h('h2', {}, 'Limits'),
    h('ul', {},
      h('li', {}, 'Both sides need the same codebook edition. Cablese is open source, so anyone can host or print it.'),
      h('li', {}, 'Free text compresses much less than form fields.'),
      h('li', {}, 'Spanish, French and Hindi wording has not been reviewed by professional translators.'),
      h('li', {}, 'Cablese is not an emergency service and does not replace an SOS button.')),
    h('h2', {}, 'Built with Kiro'),
    h('p', {}, 'Specs, steering, hooks, a custom agent and property-based tests live in the repository under .kiro. ', h('a', { href: 'https://github.com/psraghothamrao8/cablese' }, 'Read them on GitHub.')),
  ));
}
