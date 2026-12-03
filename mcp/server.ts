// cablese-mcp: stdio MCP server exposing the Cablese codec to agents (Kiro, Claude, ...).
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { decodeCodegramTool, encodeMessageTool, listTemplatesTool } from './tools.ts';
import type { Message } from '../src/codebook/index.ts';

const server = new McpServer({ name: 'cablese', version: '1.0.0' });
const lang = z.enum(['en', 'es', 'fr', 'hi']).optional().describe('Report language (default en)');

function wrap(fn: () => unknown) {
  try {
    return { content: [{ type: 'text' as const, text: JSON.stringify(fn(), null, 2) }] };
  } catch (e) {
    process.stderr.write(`cablese-mcp: ${(e as Error).message}\n`);
    return { isError: true, content: [{ type: 'text' as const, text: (e as Error).message }] };
  }
}

server.tool(
  'list_templates',
  'List the Cablese codebook templates (message types) with their fields, options and ranges.',
  { lang },
  async (args) => wrap(() => listTemplatesTool(args))
);

server.tool(
  'encode_message',
  'Encode a structured field report into a short Cablese codegram (compact Crockford base-32 groups and spoken code words). Validate field values against list_templates first.',
  { message: z.object({ template: z.string(), values: z.record(z.string(), z.any()) }).describe('{ template: key, values: { fieldKey: value } }'), lang },
  async (args) => wrap(() => encodeMessageTool({ message: args.message as Message, lang: args.lang }))
);

server.tool(
  'decode_codegram',
  'Decode a Cablese codegram (compact or spoken). Detects a garbled character with CRC-16 and repairs it when the repair is unique; otherwise lists candidate repairs.',
  { codegram: z.string(), lang },
  async (args) => wrap(() => decodeCodegramTool(args))
);

await server.connect(new StdioServerTransport());
