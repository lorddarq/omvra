import test from 'node:test';
import assert from 'node:assert/strict';
import { buildConnectCommand, buildShownCommand, describeMcpUse, formatLastUsed, formatMinutes, getMcpAppState, mcpTokenEndsAt } from './mcpConnections.ts';
import { applyMcpChanges, getMcpSettingsSignature, type McpPreferencesShape } from './mcpPreferences.ts';
import { normalizeMcpBindHost } from '../constants/mcp.ts';

const address = 'http://127.0.0.1:3456/mcp';
const preferences: McpPreferencesShape = {
  mcpAgentAccessEnabled: true, mcpCapabilityProfile: 'read_only', mcpBindHost: '127.0.0.1', mcpPort: 3456,
  mcpServerAddress: address, mcpAccessToken: '', mcpAccessTokenTtlMinutes: 60,
};
const app: McpConnectedApp = { id: 'claude-code', name: 'Claude Code', kind: 'claude', version: '1', port: 3456, connectedAt: '2026-01-01T10:00:00.000Z', lastUsedAt: '2026-01-01T10:00:00.000Z' };
const status = (changes = {}, token = {}) => ({ enabled: true, listening: true, port: 3456, ...changes, token: { configured: false, expired: false, issuedAt: null, ...token } }) as McpListenerStatus;

test('commands follow what each app documents', () => {
  assert.equal(buildConnectCommand({ kind: 'claude', address }), `claude mcp add --scope user --transport http omvra ${address}`);
  assert.equal(buildConnectCommand({ kind: 'claude', address, token: 'a-b' }), `claude mcp add --scope user --transport http omvra ${address} --header "Authorization: Bearer a-b"`);
  assert.equal(buildConnectCommand({ kind: 'claude', address, replace: true }), `claude mcp remove --scope user omvra; claude mcp add --scope user --transport http omvra ${address}`);
  assert.equal(buildConnectCommand({ kind: 'codex', address }), `codex mcp add omvra --url ${address}`);
  assert.equal(buildConnectCommand({ kind: 'codex', address, token: 'a-b' }), `export OMVRA_MCP_TOKEN=a-b; codex mcp add omvra --url ${address} --bearer-token-env-var OMVRA_MCP_TOKEN`);
});

test('a token with special characters cannot run as a command', () => {
  const token = `x"; rm -rf ~; '$(id)`;
  assert.match(buildConnectCommand({ kind: 'claude', address, token }), /--header 'Authorization: Bearer x"; rm -rf ~; '\\''\$\(id\)'$/);
  assert.match(buildConnectCommand({ kind: 'codex', address, token }), /^export OMVRA_MCP_TOKEN='x"; rm -rf ~; '\\''\$\(id\)'; codex/);
});

test('the command on screen never shows the token', () => {
  for (const kind of ['claude', 'codex'] as const) {
    const shown = buildShownCommand({ kind, address, token: 'made-up-secret' });
    assert.ok(!shown.includes('made-up-secret'));
    assert.match(shown, kind === 'claude' ? /Bearer •{12}"$/ : /^export OMVRA_MCP_TOKEN=•{12}; /);
  }
});

test('an app says what it needs to get back in', () => {
  const label = (listener: McpListenerStatus, refusal: McpConnections['refusal'] = null) => getMcpAppState(app, listener, refusal).label;
  assert.equal(label(status()), 'Connected');
  assert.equal(label(status({ enabled: false })), 'Off');
  assert.equal(label(status({ listening: false })), 'Unavailable');
  assert.equal(label(status({ port: 3457 })), 'Needs new address');
  assert.equal(label(status({}, { configured: true, expired: true })), 'Token expired');
  assert.equal(label(status({}, { configured: true, issuedAt: '2026-01-01T11:00:00.000Z' })), 'Needs new token');
  assert.equal(label(status(), { id: 'claude-code', name: 'Claude Code', kind: 'claude', reason: 'unauthorized', at: '2026-01-01T10:01:00.000Z' }), 'Turned away');
});

test('says who is using the service now', () => {
  const now = Date.parse('2026-01-01T10:05:00.000Z');
  assert.equal(describeMcpUse({ apps: [app], agentSessionActive: false }, now), 'Claude Code used Omvra in the last 10 minutes.');
  assert.equal(describeMcpUse({ apps: [app, { ...app, id: 'codex', name: 'Codex' }], agentSessionActive: true }, now), 'Claude Code and Codex used Omvra in the last 10 minutes. An agent session is running.');
  assert.equal(describeMcpUse({ apps: [app], agentSessionActive: false }, now + 3_600_000), '');
  assert.equal(formatLastUsed(app.lastUsedAt, Date.parse(app.lastUsedAt) + 5_000), 'just now');
});

test('only an address change needs a restart', () => {
  const signature = getMcpSettingsSignature(preferences);
  assert.equal(getMcpSettingsSignature(applyMcpChanges(preferences, { mcpCapabilityProfile: 'admin', mcpAccessToken: 'x' })), signature);
  assert.notEqual(getMcpSettingsSignature(applyMcpChanges(preferences, { mcpPort: 3457 })), signature);
});

test('changes keep the address and the token life in step', () => {
  assert.equal(applyMcpChanges(preferences, { mcpPort: 3457 }).mcpServerAddress, 'http://127.0.0.1:3457/mcp');
  assert.equal(applyMcpChanges({ ...preferences, mcpServerAddress: 'https://tunnel.example/mcp' }, { mcpPort: 3457 }).mcpServerAddress, 'https://tunnel.example/mcp');
  const withToken = applyMcpChanges(preferences, { mcpAccessToken: 'x' });
  assert.ok(Math.abs(mcpTokenEndsAt(withToken)! - Date.now() - 3_600_000) < 5_000);
  assert.equal(applyMcpChanges(withToken, { mcpAccessToken: '' }).mcpAccessTokenIssuedAt, undefined);
  assert.deepEqual([60, 90, 480, 1].map(formatMinutes), ['60 minutes', '90 minutes', '8 hours', '1 minute']);
  assert.deepEqual(['0.0.0.0', 'localhost', undefined].map(normalizeMcpBindHost), ['127.0.0.1', 'localhost', '127.0.0.1']);
});
