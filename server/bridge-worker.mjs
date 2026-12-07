import { timingSafeEqual } from 'node:crypto';
import { createBridge } from './bridge.mjs';
import { getSettings } from './settings.mjs';

const settings = getSettings();
const bridge = createBridge(settings);
const authorization = Buffer.from(`Bearer ${settings.token}`);
const readActions = new Set(['selection', 'pages', 'node', 'image', 'export']);
let lastRequest = Date.now();

function reply(response, status, data) {
  response.writeHead(status, {
    'content-type': 'application/json',
    'x-figma-local-bridge': '1',
    'cache-control': 'no-store'
  });
  response.end(JSON.stringify(data));
}

bridge.server.on('error', error => {
  if (error.code !== 'EADDRINUSE') console.error(error.message);
  process.exit(error.code === 'EADDRINUSE' ? 0 : 1);
});

bridge.server.on('request', async (request, response) => {
  if (request.method !== 'POST' || request.url !== '/mcp-bridge/v1') {
    reply(response, 404, { error: 'Route not found' });
    return;
  }
  const supplied = Buffer.from(request.headers.authorization || '');
  if (supplied.length !== authorization.length || !timingSafeEqual(supplied, authorization)) {
    reply(response, 401, { error: 'Figma bridge authentication failed. Check that the clients use the same settings.' });
    return;
  }

  let body = '';
  request.setEncoding('utf8');
  try {
    for await (const chunk of request) {
      body += chunk;
      if (body.length > 16384) {
        reply(response, 413, { error: 'Figma bridge request is too large' });
        return;
      }
    }
    const { action, args } = JSON.parse(body);
    if (action !== 'status' && !readActions.has(action)) {
      reply(response, 400, { error: 'Unknown Figma bridge action' });
      return;
    }
    lastRequest = Date.now();
    const value = action === 'status' ? { connected: bridge.connected() } : await bridge.request(action, args);
    reply(response, 200, { value });
  } catch (error) {
    reply(response, 400, { error: error.message });
  }
});

const idleTimer = setInterval(async () => {
  if (bridge.connected()) {
    lastRequest = Date.now();
  } else if (Date.now() - lastRequest >= 60000) {
    clearInterval(idleTimer);
    await bridge.close();
  }
}, 5000);
idleTimer.unref();
