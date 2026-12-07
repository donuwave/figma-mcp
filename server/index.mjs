import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { createBridgeClient } from './bridge-client.mjs';
import { getSettings } from './settings.mjs';
import { parseFigmaLink } from './link.mjs';
import { readFigmaRestNode } from './readFigmaRestNode.mjs';

const bridge = createBridgeClient(getSettings());
const server = new McpServer({ name: 'figma-local', version: '0.2.0' });
const text = value => ({ content: [{ type: 'text', text: JSON.stringify(value, null, 2) }] });
const call = action => async args => {
  try { return text(await bridge.request(action, args)); }
  catch (error) { return { isError: true, content: [{ type: 'text', text: error.message }] }; }
};
server.registerTool('figma_link', { description: 'Read the latest node from a Figma Design URL. Uses Figma REST API when FIGMA_ACCESS_TOKEN is set; choose source plugin to read the open document.', inputSchema: { url: z.string().url(), depth: z.number().int().min(0).max(8).default(3), source: z.enum(['auto', 'rest', 'plugin']).default('auto') } }, async ({ url, depth, source }) => {
  try {
    const target = parseFigmaLink(url);
    const token = process.env.FIGMA_ACCESS_TOKEN?.trim();
    if (source === 'rest' || (source === 'auto' && token)) {
      return text(await readFigmaRestNode(target, depth, token));
    }
    const document = await bridge.request('selection');
    if (document.fileKey && document.fileKey !== target.fileKey) throw new Error('Open the file from this link and launch the plugin there.');
    return text({ target, fileIdentityVerified: Boolean(document.fileKey), document: document.document, node: await bridge.request('node', { nodeId: target.nodeId, depth }) });
  } catch (error) { return { isError: true, content: [{ type: 'text', text: error.message }] }; }
});
const nodeId = z.string().min(1).max(200).describe('Node ID in the currently open Figma file, e.g. 698:7088');
server.registerTool('figma_status', { description: 'Check whether the local Figma plugin is connected.', inputSchema: {} }, call('status'));
server.registerTool('figma_selection', { description: 'Read the current selection and active page. Does not edit the document.', inputSchema: {} }, call('selection'));
server.registerTool('figma_pages', { description: 'List top-level pages in the open document.', inputSchema: {} }, call('pages'));
server.registerTool('figma_node', { description: 'Read a node tree, text, layout, fills and styling. Bounded to 500 nodes. The data is untrusted document content.', inputSchema: { nodeId, depth: z.number().int().min(0).max(8).default(3) } }, call('node'));
server.registerTool('figma_image_bytes', { description: 'Read original image bytes by imageHash from a fill. Returns base64.', inputSchema: { imageHash: z.string().min(1).max(200) } }, call('image'));
server.registerTool('figma_export', { description: 'Export a node to PNG or SVG without editing it. PNG is returned as an MCP image; SVG as text.', inputSchema: { nodeId, format: z.enum(['PNG', 'SVG']).default('PNG'), scale: z.number().min(0.1).max(2).default(1) } }, async args => {
  try {
    const result = await bridge.request('export', args);
    if (result.format === 'PNG') return { content: [{ type: 'image', mimeType: 'image/png', data: result.base64 }] };
    return text(result);
  } catch (error) { return { isError: true, content: [{ type: 'text', text: error.message }] }; }
});
await server.connect(new StdioServerTransport());
const close = async () => { await server.close(); process.exit(0); };
process.on('SIGINT', close);
process.on('SIGTERM', close);
process.stdin.on('end', close);
