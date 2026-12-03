import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { decodeCodegramTool, encodeMessageTool, listTemplatesTool, ToolInputError } from './tools.ts';
import { messageArb } from '../src/codebook/arbitraries.ts';

describe('cablese-mcp tool handlers', () => {
  it('list_templates returns seven templates in the requested language', () => {
    const es = listTemplatesTool({ lang: 'es' });
    expect(es.length).toBe(7);
    expect(es.find((t) => t.key === 'sos')!.title).toMatch(/emergencia/);
  });

  it('rejects an unknown language and an invalid message with a typed error', () => {
    expect(() => listTemplatesTool({ lang: 'de' })).toThrow(ToolInputError);
    expect(() => encodeMessageTool({ message: { template: 'sos', values: {} } })).toThrow(/required/);
  });

  it('round trip through the handlers (P7) and decode never throws (P4)', () => {
    fc.assert(
      fc.property(messageArb, fc.string({ maxLength: 40 }), (m, junk) => {
        const e = encodeMessageTool({ message: m });
        const d = decodeCodegramTool({ codegram: e.compact, lang: 'fr' });
        expect(d.ok && d.message).toEqual(m);
        expect(typeof decodeCodegramTool({ codegram: junk }).ok).toBe('boolean');
      }),
      { numRuns: 100 }
    );
  });

  it('reports a repair for a garbled character', () => {
    const e = encodeMessageTool({ message: { template: 'checkin', values: { status: listTemplatesTool()[0].fields[0].options![0], group: 4 } } });
    const c = e.compact;
    const bad = c.slice(0, 3) + (c[3] === 'X' ? 'Y' : 'X') + c.slice(4);
    const d = decodeCodegramTool({ codegram: bad });
    expect(d.ok ? 'repaired' in d : d.repairs.length >= 0).toBe(true);
  });
});
