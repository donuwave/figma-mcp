#!/usr/bin/env node
import { cpSync, existsSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { getSettings, settingsPath } from './settings.mjs';
import { parseFigmaLink } from './link.mjs';
const [command = 'serve', argument] = process.argv.slice(2);
try {
  if (command === 'serve') await import('./index.mjs');
  else if (command === 'pair') await import('./pair.mjs');
  else if (command === 'doctor') {
    const { port } = getSettings();
    console.log(JSON.stringify({ node: process.version, settings: settingsPath(), bridge: `ws://localhost:${port}`, note: 'Start the server through your MCP client. Only one server can own the port.' }, null, 2));
  } else if (command === 'link') console.log(JSON.stringify(parseFigmaLink(argument), null, 2));
  else if (command === 'plugin') {
    if (!argument) throw new Error('Usage: figma-local-mcp plugin <new-directory>');
    const destination = resolve(argument);
    if (existsSync(destination)) throw new Error('Choose a new directory; existing plugin files will not be overwritten.');
    mkdirSync(destination, { recursive: true });
    cpSync(new URL('../plugin/', import.meta.url), destination, { recursive: true });
    console.log(`Import this manifest in Figma Desktop: ${resolve(destination, 'manifest.json')}`);
  } else if (['help', '--help', '-h'].includes(command)) console.log('figma-local-mcp [serve|pair|doctor|plugin <new-directory>|link <figma-url>]');
  else throw new Error(`Unknown command: ${command}`);
} catch (error) { console.error(error.message); process.exitCode = 1; }
