import { describe, it, expect } from 'vitest';
import { SYLLABARY, renderWords, parseSpoken, spokenToCompact } from './spoken.ts';
import { isErr, isErrOf } from './errors.ts';

describe('spoken rendering (FR20, FR21)', () => {
  it('the syllabary is a bijection: 32 distinct two-letter syllables', () => {
    expect(SYLLABARY.length).toBe(32);
    expect(new Set(SYLLABARY).size).toBe(32);
    for (const s of SYLLABARY) expect(s.length).toBe(2);
  });

  it('a 25-bit group renders as 5 hyphen-joined syllables and parses back', () => {
    // 5-bit values 10, 20, 30, 5, 15 -> SYLLABARY[10], [20], [30], [5], [15]
    const values = [10, 20, 30, 5, 15];
    const bits = values.flatMap((v) => [0, 0, 0, 0, 0].map((_, i) => (v >> (4 - i)) & 1));
    const words = renderWords(bits);
    if (isErr(words)) throw new Error('render failed');
    expect(words).toEqual([
      [SYLLABARY[10], SYLLABARY[20], SYLLABARY[30], SYLLABARY[5], SYLLABARY[15]].join('-'),
    ]);
    const parsed = parseSpoken(words.join(' '));
    if (isErr(parsed)) throw new Error('parse failed');
    expect(parsed).toEqual(bits);
  });

  it('case tolerance', () => {
    const bits = [1, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0, 1, 1, 1, 1, 1, 0, 0, 1, 1, 1, 1, 0, 0, 1];
    const words = renderWords(bits);
    if (isErr(words)) throw new Error('render failed');
    const upper = words.join(' ').toUpperCase();
    const lower = words.join(' ').toLowerCase();
    const p1 = parseSpoken(upper);
    const p2 = parseSpoken(lower);
    if (isErr(p1) || isErr(p2)) throw new Error('case parse failed');
    expect(p1).toEqual(bits);
    expect(p2).toEqual(bits);
  });

  it('unknown syllable is rejected', () => {
    const e = parseSpoken('ba-be-zi-bo-bu');
    expect(isErrOf(e, 'bad_symbol')).toBe(true);
  });

  it('word with more than 5 syllables is rejected', () => {
    const e = parseSpoken('ba-be-bi-bo-bu-ba');
    expect(isErr(e)).toBe(true);
  });

  it('spokenToCompact reverses to compact symbols', () => {
    const bits = [1, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0, 1, 1, 1, 1, 1, 0, 0, 1, 1, 1, 1, 0, 0, 1];
    const words = renderWords(bits);
    if (isErr(words)) throw new Error('render failed');
    const compact = spokenToCompact(words.join(' '));
    if (isErr(compact)) throw new Error('compact failed');
    expect(compact.length).toBe(5);
  });
});
