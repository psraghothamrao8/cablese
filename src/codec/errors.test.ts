import { describe, it, expect } from 'vitest';
import { err, isErr, isErrOf } from './errors.ts';

describe('errors', () => {
  it('truncated carries a detail', () => {
    const e = err('truncated', 'ran out of bits at 12', 12);
    expect(e.code).toBe('truncated');
    expect(e.detail).toBe('ran out of bits at 12');
    expect(e.at).toBe(12);
  });

  it('width rejects bad widths', () => {
    const e = err('width', 'width 0 outside 1..32');
    expect(isErrOf(e, 'width')).toBe(true);
    expect(e.at).toBeUndefined();
  });

  it('value names an invalid field value', () => {
    const e = err('value', 'minutes 7 not a multiple of 15');
    expect(e.code).toBe('value');
  });

  it('parse reports an undecodable index', () => {
    const e = err('parse', 'enum index 5 >= 3 options');
    expect(e.code).toBe('parse');
  });

  it('bad_symbol reports an offending symbol index', () => {
    const e = err('bad_symbol', 'not in Crockford alphabet', 9);
    expect(isErr(e)).toBe(true);
    expect(e.at).toBe(9);
  });
});
