import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const workerPath = fileURLToPath(new URL('./bridge-worker.mjs', import.meta.url));

export function createBridgeClient({ port, token }) {
  const url = `http://127.0.0.1:${port}/mcp-bridge/v1`;
  let starting;

  async function send(action, args = {}) {
    const response = await fetch(url, {
      method: 'POST',
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: JSON.stringify({ action, args }),
      redirect: 'error',
      signal: AbortSignal.timeout(35000)
    });
    if (response.headers.get('x-figma-local-bridge') !== '1') {
      await response.body?.cancel();
      throw new Error(`Port ${port} is occupied by a service other than the shared Figma bridge. Stop the old bridge once and retry.`);
    }
    const result = await response.json();
    if (!response.ok) throw new Error(result.error);
    return result.value;
  }

  async function start() {
    const worker = spawn(process.execPath, [workerPath], {
      detached: true,
      stdio: 'ignore',
      windowsHide: true
    });
    let launchError;
    worker.once('error', error => { launchError = error; });
    worker.unref();
    for (let attempt = 0; attempt < 30; attempt += 1) {
      if (launchError) throw launchError;
      try {
        await send('status');
        return;
      } catch (error) {
        if (error.cause?.code !== 'ECONNREFUSED') throw error;
      }
      await delay(100);
    }
    throw new Error(`The shared Figma bridge did not start on port ${port}.`);
  }

  async function request(action, args) {
    try {
      return await send(action, args);
    } catch (error) {
      if (error.cause?.code !== 'ECONNREFUSED') throw error;
      starting ??= start().finally(() => { starting = undefined; });
      await starting;
      return send(action, args);
    }
  }

  return { request };
}
