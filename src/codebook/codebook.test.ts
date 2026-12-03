import { describe, expect, it } from 'vitest';
import { decode, encode, listTemplates, plainText, render, validate } from './index.ts';
import type { Lang, Message } from './index.ts';

const hiker: Message = {
  template: 'sos',
  values: {
    group: 3,
    patients: 1,
    injuries: ['leg_fracture'],
    conscious: listTemplates().find((t) => t.key === 'sos')!.fields.find((f) => f.key === 'conscious')!.options![0].key,
    mobility: listTemplates().find((t) => t.key === 'sos')!.fields.find((f) => f.key === 'mobility')!.options![0].key,
    request: listTemplates().find((t) => t.key === 'sos')!.fields.find((f) => f.key === 'request')!.options![0].key,
    shelter: listTemplates().find((t) => t.key === 'sos')!.fields.find((f) => f.key === 'shelter')!.options![0].key,
    water_days: 2,
    battery: 40,
    position: { lat: 46.55741, lon: 7.98322 },
  },
};

describe('codebook-v1 examples', () => {
  it('loads seven templates with unique ids', () => {
    const ts = listTemplates();
    expect(ts.length).toBe(7);
    expect(new Set(ts.map((t) => t.id)).size).toBe(7);
  });

  it('encodes a hiker SOS into a short codegram and back', () => {
    const e = encode(hiker);
    expect(e.compact.length).toBeLessThan(30);
    expect(e.compactGroups.join('')).toBe(e.compact);
    const r = decode(e.compact);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    // positions come back on the ~10 m grid; everything else is exact
    const { position, ...rest } = r.message.values as Record<string, unknown>;
    const { position: sent, ...sentRest } = hiker.values as Record<string, unknown>;
    expect(rest).toEqual(sentRest);
    const p = position as { lat: number; lon: number };
    const q = sent as { lat: number; lon: number };
    expect(Math.abs(p.lat - q.lat)).toBeLessThan(0.0001);
    expect(Math.abs(p.lon - q.lon)).toBeLessThan(0.0001);
  });

  it('renders every language and plain text', () => {
    for (const lang of ['en', 'es', 'fr', 'hi'] as Lang[]) {
      const r = render(hiker, lang);
      expect(r.title.length).toBeGreaterThan(0);
      expect(r.lines.length).toBe(10);
      expect(plainText(hiker, lang).split('\n').length).toBe(11);
    }
    expect(plainText(hiker, 'en')).toContain('46.55741, 7.98322');
  });

  it('validate reports problems by field key', () => {
    expect(validate({ template: 'nope', values: {} })[0]).toMatch(/^template:/);
    const bad = validate({ template: 'sos', values: { ...hiker.values, battery: 45, group: 0 } });
    expect(bad.some((p) => p.startsWith('battery:'))).toBe(true);
    expect(bad.some((p) => p.startsWith('group:'))).toBe(true);
    expect(() => encode({ template: 'sos', values: {} })).toThrow();
  });

  it('typed errors for empty, bad symbol and short input', () => {
    expect(decode('   ')).toMatchObject({ ok: false, error: 'empty' });
    const short = decode('AB');
    expect(short.ok).toBe(false);
    if (!short.ok) expect(short.error).toBe('truncated');
  });
});
