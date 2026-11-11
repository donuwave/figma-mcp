import test from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { fileURLToPath } from 'node:url';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'node:net';
import { once } from 'node:events';

test('MCP handshake, tool registration, status and disconnected error', async () => {
  const config = mkdtempSync(join(tmpdir(), 'figma-mcp-test-'));
  const probe = createServer().listen(0, '127.0.0.1');
  await once(probe, 'listening');
  const port = probe.address().port;
  await new Promise(resolve => probe.close(resolve));
  writeFileSync(join(config, 'settings.json'), JSON.stringify({port, token:'a'.repeat(64)}));
  const client = new Client({name:'integration-test',version:'1.0.0'});
  const transport = new StdioClientTransport({command:process.execPath,args:[fileURLToPath(new URL('../server/index.mjs',import.meta.url))],stderr:'pipe',env:{...process.env,FIGMA_LOCAL_MCP_CONFIG_DIR:config}});
  try {
    await client.connect(transport);
    const {tools} = await client.listTools();
    assert.equal(tools.length,7);
    const status = await client.callTool({name:'figma_status',arguments:{}});
    assert.equal(JSON.parse(status.content[0].text).connected,false);
    const selection = await client.callTool({name:'figma_selection',arguments:{}});
    assert.equal(selection.isError,true);
  } finally { await client.close(); rmSync(config, {recursive:true,force:true}); }
});
