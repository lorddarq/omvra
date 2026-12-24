const net = require('node:net');

const CONNECTED_APPS_KEY = 'omvra.mcpConnectedApps.v1';
const MAX_APPS = 20;
const MAX_SESSIONS = 100;
// "Last used" is shown in minutes, so writing it to disk more often than this gains nothing.
const SAVE_INTERVAL_MS = 60_000;
const FREE_PORT_ATTEMPTS = 20;

const text = value => (typeof value === 'string' && value.trim() ? value.trim().slice(0, 160) : null);

/** Omvra's own connection check is not an app the person connected. */
const isOmvra = clientInfo => text(clientInfo?.name) === 'Omvra';

/** The name a person knows, from the name an app sends when it connects. */
function describeApp(clientInfo) {
  const name = text(clientInfo?.name);
  const lower = name?.toLowerCase() || '';
  if (lower === 'claude-code') return { id: lower, name: 'Claude Code', kind: 'claude' };
  if (lower.startsWith('codex')) return { id: 'codex', name: 'Codex', kind: 'codex' };
  return { id: lower, name: name || 'Unknown app', kind: 'other' };
}

/**
 * Remembers which apps connected, by the name each one sends. It outlives a
 * restart of the service, so a session that keeps running keeps its name.
 * It never sees a token.
 */
function createMcpConnections({ store = null, now = Date.now, onChange = () => {} } = {}) {
  const sessions = new Map();
  const stored = store?.get(CONNECTED_APPS_KEY);
  const apps = new Map((Array.isArray(stored) ? stored : [])
    .filter(app => app && typeof app.id === 'string' && typeof app.name === 'string')
    .map(app => [app.id, app]));
  let savedAt = 0;
  let refusal = null;

  const save = () => {
    savedAt = now();
    store?.set(CONNECTED_APPS_KEY, [...apps.values()]);
  };

  return {
    clientOf: sessionKey => (sessionKey ? sessions.get(sessionKey) : undefined),

    rememberSession(sessionKey, clientInfo) {
      sessions.set(sessionKey, clientInfo);
      if (sessions.size > MAX_SESSIONS) sessions.delete(sessions.keys().next().value);
    },

    /** An app started a session. */
    connected(clientInfo, { port }) {
      if (isOmvra(clientInfo)) return;
      const { id, name, kind } = describeApp(clientInfo);
      const at = new Date(now()).toISOString();
      apps.delete(id);
      apps.set(id, { id, name, kind, version: text(clientInfo?.version), port, connectedAt: at, lastUsedAt: at });
      while (apps.size > MAX_APPS) apps.delete(apps.keys().next().value);
      if (refusal?.id === id) refusal = null;
      save();
      onChange();
    },

    used(clientInfo, { port }) {
      if (!clientInfo) return;
      const app = apps.get(describeApp(clientInfo).id);
      if (!app) return;
      apps.set(app.id, { ...app, port, lastUsedAt: new Date(now()).toISOString() });
      if (app.port === port && now() - savedAt < SAVE_INTERVAL_MS) return;
      save();
      onChange();
    },

    /** Kept in memory only: it explains a failed attempt while the person is looking at it. */
    refused(clientInfo, reason) {
      if (isOmvra(clientInfo)) return;
      const { id, name, kind } = describeApp(clientInfo);
      refusal = { id, name, kind, reason, at: new Date(now()).toISOString() };
      onChange();
    },

    forget(id) {
      if (!apps.delete(id)) return false;
      save();
      onChange();
      return true;
    },

    list: () => ({ apps: [...apps.values()].reverse(), refusal }),
  };
}

function isPortFree(host, port) {
  return new Promise(resolve => {
    const probe = net.createServer();
    probe.once('error', () => resolve(false));
    probe.listen(port, host, () => probe.close(() => resolve(true)));
  });
}

async function findFreePort(host, port) {
  for (let next = port + 1; next <= Math.min(port + FREE_PORT_ATTEMPTS, 65535); next += 1) {
    if (await isPortFree(host, next)) return next;
  }
  return null;
}

const quote = value => (/^[\w@%+=:,./-]+$/.test(value) ? value : `'${value.replaceAll("'", `'\\''`)}'`);

/**
 * The command that connects an app without an address, also while Omvra is closed.
 * It runs Omvra's own program as Node, so it needs nothing else installed. An
 * AppImage has no lasting path and Windows has no `env`, so neither gets one.
 */
function buildLocalCommand({ executable, appPath, dataFolder, storeName, platform = process.platform, env = process.env }) {
  if (platform === 'win32' || env.APPIMAGE) return null;
  return [
    'env', 'ELECTRON_RUN_AS_NODE=1',
    `OMVRA_DATA_FOLDER=${quote(dataFolder)}`, `OMVRA_STORE_NAME=${quote(storeName)}`,
    quote(executable), quote(`${appPath}/electron/scripts/mcp-stdio.cjs`),
  ].join(' ');
}

module.exports = { CONNECTED_APPS_KEY, buildLocalCommand, createMcpConnections, describeApp, findFreePort };
