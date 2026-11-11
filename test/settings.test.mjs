import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { getSettings, settingsPath } from '../server/settings.mjs';
test('settings use a stable external directory and validate tokens', () => {
  const previous = process.env.FIGMA_LOCAL_MCP_CONFIG_DIR;
  const directory = mkdtempSync(join(tmpdir(), 'figma-settings-'));
  process.env.FIGMA_LOCAL_MCP_CONFIG_DIR = directory;
  try {
    const first = getSettings();
    assert.deepEqual(getSettings(), first);
    assert.equal(settingsPath(), join(directory, 'settings.json'));
    writeFileSync(settingsPath(), JSON.stringify({ port: 3847, token: 'invalid' }));
    assert.throws(getSettings, /Invalid/);
  } finally {
    if (previous === undefined) delete process.env.FIGMA_LOCAL_MCP_CONFIG_DIR;
    else process.env.FIGMA_LOCAL_MCP_CONFIG_DIR = previous;
    rmSync(directory, { recursive: true, force: true });
  }
});
