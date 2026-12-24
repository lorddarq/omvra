import assert from 'node:assert/strict';
import test from 'node:test';
import { describeMcpStatus } from './mcpStatus.ts';

const base = { enabled: true, listener: null, health: null, token: '', tokenTtlMinutes: 60 };
const now = Date.parse('2026-01-01T12:00:00Z');

test('connection status says what is known, in plain words', () => {
  assert.deepEqual(describeMcpStatus(base, now), { listener: 'Not checked', connection: 'Not checked', authentication: 'None' });
  assert.deepEqual(describeMcpStatus({ ...base, enabled: false }, now), { listener: 'Off', connection: 'Off', authentication: 'None' });
  const running = { status: 'running' } as McpListenerStatus;
  assert.equal(describeMcpStatus({ ...base, listener: running }, now).connection, 'Listener running');
  assert.equal(describeMcpStatus({ ...base, listener: { status: 'error', error: 'Port in use' } as McpListenerStatus }, now).listener, 'Error: Port in use');
});

test('a token shows how long it still works', () => {
  const withToken = (tokenIssuedAt?: string) => describeMcpStatus({ ...base, token: 'secret', tokenIssuedAt }, now).authentication;
  assert.equal(withToken('2026-01-01T11:30:00Z'), 'Token active, expires in about 30 min');
  assert.equal(withToken('2026-01-01T10:00:00Z'), 'Token expired');
  assert.equal(withToken(), 'Token set, expiry unknown');
});
