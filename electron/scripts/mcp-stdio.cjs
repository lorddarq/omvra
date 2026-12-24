#!/usr/bin/env node

const path = require('node:path');
const Conf = require('conf');
const { createRequestDispatcher } = require('../services/mcp-http-server.cjs');
const { getMcpServerConfig } = require('../services/workspace-service.cjs');
const { openWorkspace } = require('../services/workspace-open.cjs');
const { appDataPath, resolveWorkspaceUserDataPath } = require('../services/workspace-paths.cjs');
const { readMove, readText, workspacePaths } = require('../services/workspace-move.cjs');

const name = process.env.OMVRA_STORE_NAME || (process.env.NODE_ENV === 'development' ? 'omvra-store-dev' : 'omvra-store');
const isDev = process.env.NODE_ENV === 'development';
// electron-store needs Electron, which is missing when the installed app runs this as Node. This is what it wraps.
class Store extends Conf {
  constructor({ name: configName, cwd }) { super({ configName, cwd, projectName: 'Omvra' }); }
}
const appData = process.env.OMVRA_APP_DATA_PATH || appDataPath();
const directory = process.env.OMVRA_DATA_FOLDER
  || resolveWorkspaceUserDataPath({ appDataPath: appData, appName: 'Omvra', isDev })
  || path.join(appData, 'Omvra');
const FORWARD_TIMEOUT_MS = 30_000;
// Replies use standard output, so messages must not.
const logger = { log: console.error, warn: console.error, error: console.error };

// The dispatcher remembers its client between requests; the workspace is opened for each one.
let open = null;
const currentStore = new Proxy({}, {
  get: (_target, property) => open.store[property],
  set: (_target, property, value) => { open.store[property] = value; return true; },
  has: (_target, property) => property in open.store,
});
const dispatch = createRequestDispatcher(currentStore);
const sessionHeaders = {};

/** Omvra is open, so it owns the workspace. It answers through its own MCP address. */
async function forward(request) {
  const paths = workspacePaths({ directory, name });
  const settings = new Store({ name: readMove(readText(paths.legacy)) ? paths.settingsName : name, cwd: directory });
  const config = getMcpServerConfig(settings);
  const response = await fetch(`http://${config.host}:${config.port}/mcp`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      accept: 'application/json',
      ...(config.accessToken ? { authorization: `Bearer ${config.accessToken}` } : {}),
      ...sessionHeaders,
    },
    body: JSON.stringify(request),
    signal: AbortSignal.timeout(FORWARD_TIMEOUT_MS),
  });
  const sessionId = response.headers.get('mcp-session-id');
  if (sessionId) sessionHeaders['mcp-session-id'] = sessionId;
  const text = await response.text();
  return text ? JSON.parse(text) : null;
}

async function answer(request) {
  try {
    open = openWorkspace({ Store, directory, name, logger });
  } catch (error) {
    if (error.code !== 'WORKSPACE_IN_USE') throw error;
    return forward(request);
  }
  try {
    return await dispatch(request, { transport: 'stdio' });
  } finally {
    open.close();
    open = null;
  }
}

function writeJson(payload) {
  if (payload === null || payload === undefined) return;
  process.stdout.write(`${JSON.stringify(payload)}\n`);
}

function writeError(id, code, message) {
  writeJson({ jsonrpc: '2.0', id, error: { code, message } });
}

async function handleMessage(rawMessage) {
  if (!rawMessage) return;
  let message;
  try {
    message = JSON.parse(rawMessage);
  } catch {
    writeError(null, -32700, 'Parse error');
    return;
  }
  for (const request of Array.isArray(message) ? message : [message]) {
    try {
      writeJson(await answer(request));
    } catch (error) {
      logger.error('[mcp-stdio]', error?.code || error?.message || error);
      if (request?.id !== undefined) writeError(request.id, -32000, `Omvra could not answer: ${error?.message || error}`);
    }
  }
}

let buffer = '';
let queue = Promise.resolve();
const enqueue = line => { queue = queue.then(() => handleMessage(line.trim())); };

process.stdin.setEncoding('utf8');
process.stdin.on('data', chunk => {
  buffer += chunk;
  const lines = buffer.split('\n');
  buffer = lines.pop();
  lines.forEach(enqueue);
});
process.stdin.on('end', () => enqueue(buffer));
process.stdin.resume();
