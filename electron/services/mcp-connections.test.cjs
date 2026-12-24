const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const net = require('node:net');
const { buildLocalCommand, CONNECTED_APPS_KEY, createMcpConnections, describeApp, findFreePort } = require('./mcp-connections.cjs');
const { createRequestDispatcher, startMcpHttpServer, waitForMcpHttpServerReady } = require('./mcp-http-server.cjs');
const { buildMcpListenerStatus, getMcpServerConfig } = require('./workspace-service.cjs');
const { issueScopedMcpGrant } = require('./agent-runtime-mcp-grant.cjs');
const { registerRuntimeIpcHandlers } = require('../ipc/runtime.cjs');

const TOKEN = 'made-up-secret-token';
function makeStore(preferences = {}) {
  const values = new Map([['omvra.preferences.v1', { mcpAgentAccessEnabled: true, mcpBindHost: '127.0.0.1', mcpPort: 3456, ...preferences }]]);
  return { get: key => values.get(key), set: (key, value) => values.set(key, structuredClone(value)), values };
}
const initialize = name => ({ jsonrpc: '2.0', id: 1, method: 'initialize', params: name === undefined ? {} : { clientInfo: { name, version: '1.2.3' } } });
const list = { jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} };
const request = (headers = {}) => ({ headers, transport: 'http' });
const withToken = (issuedMinutesAgo = 0) => ({ mcpAccessToken: TOKEN, mcpAccessTokenTtlMinutes: 60, mcpAccessTokenIssuedAt: new Date(Date.now() - issuedMinutesAgo * 60_000).toISOString() });

test('names apps by what they send', () => {
  assert.deepEqual(['claude-code', 'codex-mcp-client', 'Zed', '', undefined].map(name => describeApp({ name }).name), ['Claude Code', 'Codex', 'Zed', 'Unknown app', 'Unknown app']);
  assert.equal(describeApp(undefined).name, 'Unknown app');
});

test('lists an app when it connects, keeps it after Omvra closes and forgets it on request', () => {
  const store = makeStore();
  let clock = Date.parse('2026-01-01T10:00:00Z');
  let changes = 0;
  const connections = createMcpConnections({ store, now: () => clock, onChange: () => { changes += 1; } });
  const dispatch = createRequestDispatcher(store, { connections });
  const first = request();
  dispatch(initialize('claude-code'), first);
  dispatch(initialize(), request());
  assert.deepEqual(connections.list().apps.map(app => app.name), ['Unknown app', 'Claude Code']);
  assert.equal(connections.list().apps[1].port, 3456);
  assert.equal(changes, 2);

  // The restarted service still knows the running session.
  clock += 5 * 60_000;
  createRequestDispatcher(store, { connections })(list, request({ 'mcp-session-id': first._mcpSessionId }));
  assert.equal(createMcpConnections({ store }).list().apps.find(app => app.kind === 'claude').lastUsedAt, '2026-01-01T10:05:00.000Z');

  assert.equal(connections.forget('claude-code'), true);
  assert.deepEqual(store.get(CONNECTED_APPS_KEY).map(app => app.name), ['Unknown app']);
});

test('leaves out sessions Omvra starts itself and its own check', () => {
  const store = makeStore(withToken());
  const connections = createMcpConnections({ store });
  const dispatch = createRequestDispatcher(store, { connections });
  const grant = issueScopedMcpGrant({ endpoint: 'http://127.0.0.1:3456/mcp', scope: { kind: 'task', taskId: 'task-1' } });
  assert.ok(dispatch(initialize('claude-code'), request({ authorization: `Bearer ${grant.token}` })).result);
  assert.ok(dispatch(initialize('Omvra'), request({ authorization: `Bearer ${TOKEN}` })).result);
  assert.deepEqual(connections.list().apps, []);
});

test('says why a connection was refused, and clears it once the app gets in', () => {
  const store = makeStore(withToken());
  const connections = createMcpConnections({ store });
  const dispatch = createRequestDispatcher(store, { connections });
  dispatch(initialize('claude-code'), request({ authorization: 'Bearer wrong' }));
  assert.equal(connections.list().refusal.reason, 'unauthorized');
  assert.equal(connections.list().refusal.name, 'Claude Code');
  dispatch(initialize('claude-code'), request({ authorization: `Bearer ${TOKEN}` }));
  assert.equal(connections.list().refusal, null);

  store.set('omvra.preferences.v1', { ...store.get('omvra.preferences.v1'), ...withToken(61) });
  dispatch(initialize('codex-mcp-client'), request({ authorization: `Bearer ${TOKEN}` }));
  assert.equal(connections.list().refusal.reason, 'token_expired');
  store.set('omvra.preferences.v1', { ...store.get('omvra.preferences.v1'), mcpAgentAccessEnabled: false });
  dispatch(initialize('codex-mcp-client'), request({ authorization: `Bearer ${TOKEN}` }));
  assert.equal(connections.list().refusal.reason, 'access_disabled');
});

async function freePort() {
  const probe = net.createServer();
  await new Promise(resolve => probe.listen(0, '127.0.0.1', resolve));
  const { port } = probe.address();
  await new Promise(resolve => probe.close(resolve));
  return port;
}

function post(port, body, headers = {}) {
  return new Promise((resolve, reject) => {
    const call = http.request({ host: '127.0.0.1', port, path: '/mcp', method: 'POST', headers: { 'content-type': 'application/json', ...headers } }, response => {
      let text = '';
      response.on('data', chunk => { text += chunk; });
      response.on('end', () => resolve({ status: response.statusCode, text }));
    });
    call.on('error', reject);
    call.end(JSON.stringify(body));
  });
}

async function withServer(preferences, run) {
  const port = await freePort();
  const store = makeStore({ mcpPort: port, ...preferences });
  const logs = [];
  const log = (...parts) => logs.push(parts.map(String).join(' '));
  const server = startMcpHttpServer(store, { logger: { info: log, error: log }, connections: createMcpConnections({ store }) });
  try {
    await waitForMcpHttpServerReady(server);
    await run({ port, store, server, logs });
  } finally { server.close(); }
}

test('answers apps on this computer and refuses other websites', () => withServer({ mcpServerAddress: 'https://made-up-tunnel.example/mcp' }, async ({ port }) => {
  const status = async headers => (await post(port, initialize('claude-code'), headers)).status;
  assert.equal(await status(), 200);
  assert.equal(await status({ origin: 'http://localhost:5173' }), 200);
  assert.equal(await status({ origin: 'https://some-website.example' }), 403);
  assert.equal(await status({ origin: 'null' }), 403);
  assert.equal(await status({ host: 'rebound.example:3456' }), 403);
  // The address the person entered for a tunnel keeps working.
  assert.equal(await status({ host: 'made-up-tunnel.example' }), 200);
}));

test('a website with the right token is answered, with a wrong one it is not', () => withServer(withToken(), async ({ port }) => {
  const status = async token => (await post(port, initialize('web-app'), { origin: 'https://some-website.example', authorization: `Bearer ${token}` })).status;
  assert.equal(await status(TOKEN), 200);
  assert.equal(await status('wrong'), 403);
}));

test('listens on this computer only, whatever address was saved', () => withServer({ mcpBindHost: '0.0.0.0' }, async ({ server }) => {
  assert.equal(server.address().address, '127.0.0.1');
  assert.deepEqual(['0.0.0.0', '192.168.1.4', 'example.com', '::', 'localhost', '127.0.0.1'].map(mcpBindHost => getMcpServerConfig(makeStore({ mcpBindHost })).host),
    ['127.0.0.1', '127.0.0.1', '127.0.0.1', '127.0.0.1', 'localhost', '127.0.0.1']);
}));

test('never writes a token to the logs, the audit history or the list of apps', () => withServer(withToken(), async ({ port, store, logs }) => {
  const call = { jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'tasks.list', arguments: {} } };
  const wrong = 'made-up-wrong-token';
  await post(port, initialize('claude-code'), { authorization: `Bearer ${TOKEN}` });
  await post(port, call, { authorization: `Bearer ${TOKEN}` });
  await post(port, call, { authorization: `Bearer ${wrong}` });
  await post(port, call, { 'x-mcp-token': wrong });
  store.set('omvra.preferences.v1', { ...store.get('omvra.preferences.v1'), ...withToken(61) });
  await post(port, call, { authorization: `Bearer ${TOKEN}` });
  assert.ok(store.get('omvra.mcp.audit.v1').length >= 4);
  const written = JSON.stringify([...store.values].filter(([key]) => key !== 'omvra.preferences.v1')) + logs.join('\n');
  assert.ok(!written.includes(TOKEN) && !written.includes(wrong));
}));

test('a restart reports a taken port and a free one', async () => {
  const taken = net.createServer();
  await new Promise(resolve => taken.listen(0, '127.0.0.1', resolve));
  const { port } = taken.address();
  const store = makeStore({ mcpPort: port });
  let state = {};
  let server = null;
  const handlers = new Map();
  registerRuntimeIpcHandlers({
    ipcMain: { handle: (name, handler) => handlers.set(name, handler) },
    restartMcpServer: () => { server?.close(); server = startMcpHttpServer(store, { logger: { info() {}, error() {} }, onStatusChange: next => { state = { ...state, ...next }; } }); },
    waitForMcpServer: () => waitForMcpHttpServerReady(server),
    isMcpServerRunning: () => Boolean(server),
    getMcpListenerStatus: () => buildMcpListenerStatus(store, state),
    findFreeMcpPort: () => findFreePort('127.0.0.1', port),
  });
  const answer = await handlers.get('mcp/restart-server')();
  assert.equal(answer.success, false);
  assert.match(answer.error, new RegExp(`Another app is using port ${port}`));
  assert.ok(answer.freePort > port);
  store.set('omvra.preferences.v1', { ...store.get('omvra.preferences.v1'), mcpPort: answer.freePort });
  const second = await handlers.get('mcp/restart-server')();
  assert.equal(second.success, true);
  assert.equal(second.listenerStatus.boundUrl, `http://127.0.0.1:${answer.freePort}/mcp`);
  server.close();
  taken.close();
});

test('the local command is quoted, and missing where it cannot last', () => {
  const options = { executable: '/Applications/Omvra.app/Contents/MacOS/Omvra', appPath: '/Applications/Omvra.app/Contents/Resources/app.asar', dataFolder: "/Users/o'neil/Application Support/Omvra", storeName: 'omvra-store', platform: 'darwin', env: {} };
  assert.equal(buildLocalCommand(options), `env ELECTRON_RUN_AS_NODE=1 OMVRA_DATA_FOLDER='/Users/o'\\''neil/Application Support/Omvra' OMVRA_STORE_NAME=omvra-store /Applications/Omvra.app/Contents/MacOS/Omvra /Applications/Omvra.app/Contents/Resources/app.asar/electron/scripts/mcp-stdio.cjs`);
  assert.equal(buildLocalCommand({ ...options, platform: 'win32' }), null);
  assert.equal(buildLocalCommand({ ...options, env: { APPIMAGE: '/tmp/x' } }), null);
});
