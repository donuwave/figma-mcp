import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { homedir } from 'node:os';
import { join } from 'node:path';
export function settingsPath() {
  const directory = process.env.FIGMA_LOCAL_MCP_CONFIG_DIR || join(process.env.APPDATA || join(homedir(), '.config'), 'figma-local-mcp');
  return join(directory, 'settings.json');
}
export function getSettings() {
  const path = settingsPath();
  let settings;
  try { settings = JSON.parse(readFileSync(path, 'utf8')); }
  catch (error) {
    if (error.code !== 'ENOENT') throw error;
    // Preserve pairing when upgrading the existing local installation.
    try { settings = JSON.parse(readFileSync(new URL('../.local.json', import.meta.url), 'utf8')); }
    catch (legacyError) { if (legacyError.code !== 'ENOENT') throw legacyError; }
    settings ||= { port: 3847, token: randomBytes(32).toString('hex') };
    mkdirSync(join(path, '..'), { recursive: true });
    try { writeFileSync(path, JSON.stringify(settings, null, 2), { flag: 'wx', mode: 0o600 }); }
    catch (writeError) { if (writeError.code !== 'EEXIST') throw writeError; settings = JSON.parse(readFileSync(path, 'utf8')); }
  }
  if (!Number.isInteger(settings.port) || settings.port < 1 || settings.port > 65535 || !/^[a-f0-9]{64}$/.test(settings.token)) throw new Error('Invalid Figma MCP settings');
  return settings;
}
