import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { WebSocket } from 'ws';
import { createBridge } from '../server/bridge.mjs';

test('authenticated bridge roundtrip, failure and disconnect', async () => {
  const bridge = createBridge({ port: 0, token: 'a'.repeat(64), timeoutMs: 50 });
  await once(bridge.server, 'listening');
  const port = bridge.server.address().port;
  try {
    await assert.rejects(bridge.request('selection'), /connect/i);
    const rejected = new WebSocket(`ws://127.0.0.1:${port}/?token=wrong`);
    const [error] = await once(rejected, 'error');
    assert.match(error.message, /401/);
    const socket = new WebSocket(`ws://127.0.0.1:${port}/?token=${'a'.repeat(64)}`);
    await once(socket, 'open');
    assert.equal(bridge.connected(), true);
    socket.once('message', data => { const message = JSON.parse(data); socket.send(JSON.stringify({ id: message.id, result: { selection: [] } })); });
    assert.deepEqual(await bridge.request('selection'), { selection: [] });
    await assert.rejects(bridge.request('node'), /timed out/);
    const pending = bridge.request('selection');
    const rejection = assert.rejects(pending, /disconnected/);
    socket.close();
    await rejection;
  } finally { await bridge.close(); }
});
