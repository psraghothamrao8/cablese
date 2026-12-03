import { describe, expect, it } from 'vitest';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

const text = (r: unknown) => JSON.parse((r as { content: { text: string }[] }).content[0].text);

describe('cablese-mcp over stdio', () => {
  it('lists, encodes and decodes through a real MCP session', async () => {
    const transport = new StdioClientTransport({ command: process.execPath, args: ['--import', 'tsx', 'mcp/server.ts'] });
    const client = new Client({ name: 'smoke', version: '1.0.0' });
    await client.connect(transport);
    try {
      const tools = await client.listTools();
      expect(tools.tools.map((t) => t.name).sort()).toEqual(['decode_codegram', 'encode_message', 'list_templates']);
      const templates = text(await client.callTool({ name: 'list_templates', arguments: {} }));
      const status = templates[0].fields[0].options[0];
      const enc = text(await client.callTool({ name: 'encode_message', arguments: { message: { template: 'checkin', values: { status, group: 2 } } } }));
      const dec = text(await client.callTool({ name: 'decode_codegram', arguments: { codegram: enc.compact, lang: 'hi' } }));
      expect(dec.ok).toBe(true);
      expect(dec.message).toEqual({ template: 'checkin', values: { status, group: 2 } });
    } finally {
      await client.close();
    }
  }, 30000);
});
