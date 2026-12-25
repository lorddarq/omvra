import type { McpHealthCheckResult } from '../../services/mcp/types';

interface McpStatusInput {
  enabled: boolean;
  listener: McpListenerStatus | null;
  health: McpHealthCheckResult | null;
  token: string;
  tokenIssuedAt?: string;
  tokenTtlMinutes: number;
}

export interface McpStatusText {
  listener: string;
  connection: string;
  authentication: string;
}

const HEALTH_TEXT: Partial<Record<NonNullable<McpHealthCheckResult['connectionStatus']>, string>> = {
  'auth-error': 'Access token refused',
  'handshake-error': 'Got an answer Omvra doesn’t understand',
  'local-ready': 'Works on this computer',
  'remote-ready': 'Works from other computers',
};

export function describeMcpStatus(input: McpStatusInput, now = Date.now()): McpStatusText {
  return { listener: listenerText(input), connection: connectionText(input), authentication: authenticationText(input, now) };
}

function listenerText({ enabled, listener }: McpStatusInput) {
  if (!enabled) return 'Off';
  if (!listener) return 'Not checked';
  if (listener.status === 'error') return listener.error ? `Error: ${listener.error}` : 'Error';
  return { running: 'Running', starting: 'Starting', stopped: 'Stopped', disabled: 'Off' }[listener.status] ?? 'Off';
}

function connectionText({ enabled, listener, health }: McpStatusInput) {
  if (!enabled) return 'Off';
  const checked = health?.connectionStatus && HEALTH_TEXT[health.connectionStatus];
  if (checked) return checked;
  if (listener?.status === 'running') return 'Running';
  if (listener?.status === 'error') return 'Not working';
  if (listener?.status === 'starting') return 'Starting';
  return health ? 'Unknown' : 'Not checked';
}

function authenticationText({ token, tokenIssuedAt, tokenTtlMinutes }: McpStatusInput, now: number) {
  if (!token.trim()) return 'None';
  const issuedAt = Date.parse(tokenIssuedAt || '');
  if (Number.isNaN(issuedAt)) return 'Set, end time unknown';
  const remaining = issuedAt + tokenTtlMinutes * 60_000 - now;
  return remaining <= 0 ? 'Expired' : `Works for about ${Math.max(1, Math.ceil(remaining / 60_000))} more min`;
}
