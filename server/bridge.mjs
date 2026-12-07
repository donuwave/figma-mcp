import { WebSocketServer, WebSocket } from 'ws';
import { timingSafeEqual, randomUUID } from 'node:crypto';
import { createServer } from 'node:http';

export function createBridge({ port, token, timeoutMs = 30000 }) {
  let client;
  const pending = new Map();
  const server = createServer();
  const sockets = new WebSocketServer({ server, maxPayload: 32 * 1024 * 1024,
    verifyClient: ({ req }) => {
      const origin = req.headers.origin;
      if (origin && !['null', 'https://www.figma.com', 'https://www.figma.com:443'].includes(origin)) return false;
      const supplied = new URL(req.url, 'http://localhost').searchParams.get('token') || '';
      return /^[a-f0-9]{64}$/.test(supplied) && timingSafeEqual(Buffer.from(supplied), Buffer.from(token));
    }
  });
  const rejectPending = () => {
    for (const job of pending.values()) { clearTimeout(job.timer); job.reject(new Error('Figma plugin disconnected')); }
    pending.clear();
  };
  sockets.on('connection', socket => {
    if (client?.readyState === WebSocket.OPEN) { socket.close(1008, 'Another plugin is already connected'); return; }
    client = socket;
    socket.on('error', () => {});
    socket.on('close', () => { if (client === socket) { client = undefined; rejectPending(); } });
    socket.on('message', raw => {
      let message;
      try { message = JSON.parse(raw.toString()); } catch { return; }
      const job = pending.get(message.id);
      if (!job) return;
      clearTimeout(job.timer); pending.delete(message.id);
      if (message.error) job.reject(new Error(String(message.error)));
      else job.resolve(message.result);
    });
  });
  server.listen(port, '127.0.0.1');
  return {
    server,
    connected: () => client?.readyState === WebSocket.OPEN,
    request(action, args = {}) {
      if (client?.readyState !== WebSocket.OPEN) return Promise.reject(new Error('Open the file in Figma and connect the local plugin first.'));
      return new Promise((resolve, reject) => {
        const id = randomUUID();
        const timer = setTimeout(() => { pending.delete(id); reject(new Error('Figma request timed out')); }, timeoutMs);
        pending.set(id, { resolve, reject, timer });
        client.send(JSON.stringify({ id, action, args }), error => {
          if (error) { clearTimeout(timer); pending.delete(id); reject(error); }
        });
      });
    },
    close() {
      rejectPending();
      client?.terminate();
      sockets.close();
      return new Promise(resolve => server.close(resolve));
    }
  };
}
