import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
test('plugin restores pairing, reconnects, hides and discards stale responses', () => {
  const sent = [], sockets = [], timers = new Map();
  let counter = 0;
  const elements = new Map();
  const element = id => { if (!elements.has(id)) elements.set(id, { value: '', textContent: '' }); return elements.get(id); };
  class Socket {
    static OPEN = 1;
    readyState = 1;
    constructor(url) { this.url = url; this.sent = []; sockets.push(this); }
    send(value) { this.sent.push(JSON.parse(value)); }
    close() { this.onclose?.({ code: 1000 }); }
  }
  const window = {};
  const source = readFileSync(new URL('../plugin/ui.html', import.meta.url), 'utf8').match(/<script>([\s\S]*?)<\/script>/)[1];
  vm.runInNewContext(source, { window, document: { getElementById: element }, parent: { postMessage: value => sent.push(value.pluginMessage) }, WebSocket: Socket, setTimeout: fn => { timers.set(++counter, fn); return counter; }, clearTimeout: id => timers.delete(id), console });
  assert.equal(sent[0].type, 'ready');
  window.onmessage({ data: { pluginMessage: { type: 'settings', token: 'a'.repeat(64) } } });
  assert.equal(sockets.length, 1);
  sockets[0].onopen();
  assert.equal(sent.at(-1).type, 'paired');
  sockets[0].onmessage({ data: JSON.stringify({ id: 'old', action: 'selection' }) });
  sockets[0].onclose({ code: 1006 });
  const reconnect = [...timers.values()].at(-1);
  reconnect();
  assert.equal(sockets.length, 2);
  window.onmessage({ data: { pluginMessage: { type: 'response', id: 'old', result: {} } } });
  assert.equal(sockets[1].sent.length, 0);
  element('disconnect').onclick();
  assert.equal(timers.size, 0); // Manual disconnect cancels reconnect attempts.
  element('forget').onclick();
  assert.equal(sent.at(-1).type, 'forget');
});

