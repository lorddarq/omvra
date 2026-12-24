import {
  buildLocalMcpAddress,
  normalizeMcpServerAddress,
} from '../constants/mcp.ts';
import type { StatusColumn, TaskStatus } from '../types.ts';

export interface McpPreferencesShape {
  mcpAgentAccessEnabled: boolean;
  mcpCapabilityProfile: 'read_only' | 'task_write' | 'admin';
  mcpBindHost: string;
  mcpPort: number;
  mcpServerAddress: string;
  mcpAccessToken: string;
  mcpAccessTokenIssuedAt?: string;
  mcpAccessTokenTtlMinutes: number;
}

export function generateMcpAccessToken(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }

  return `mcp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/** The settings the service needs a restart for. It reads access and token again for every request. */
export function getMcpSettingsSignature(preferences: McpPreferencesShape): string {
  return JSON.stringify({
    enabled: preferences.mcpAgentAccessEnabled,
    bindHost: preferences.mcpBindHost,
    port: preferences.mcpPort,
  });
}

/** Changed settings, with the address and the start of the token's life kept in step. */
export function applyMcpChanges<T extends McpPreferencesShape>(preferences: T, changes: Partial<McpPreferencesShape>): T {
  const next = { ...preferences, ...changes };
  if (changes.mcpBindHost !== undefined || changes.mcpPort !== undefined) {
    next.mcpServerAddress = syncLocalMcpServerAddress(preferences, next.mcpBindHost, next.mcpPort);
  }
  if (changes.mcpAccessToken !== undefined && !changes.mcpAccessTokenIssuedAt) {
    next.mcpAccessTokenIssuedAt = changes.mcpAccessToken ? new Date().toISOString() : undefined;
  }
  return next;
}

/** Whether the main process has saved these settings, so the service would use them. */
export function isMcpStatusFor(status: McpListenerStatus, preferences: McpPreferencesShape): boolean {
  return status.enabled === preferences.mcpAgentAccessEnabled
    && status.host === preferences.mcpBindHost
    && status.port === preferences.mcpPort
    && status.capabilityProfile === preferences.mcpCapabilityProfile
    && (preferences.mcpAccessToken
      ? status.token.configured && status.token.issuedAt === (preferences.mcpAccessTokenIssuedAt || null) && status.token.ttlMinutes === preferences.mcpAccessTokenTtlMinutes
      : !status.token.configured);
}

export function getDefaultStatusId(
  columns: StatusColumn[],
  preferred: TaskStatus
): TaskStatus {
  const preferredCol = columns.find(col => col.id === preferred);
  if (preferredCol) return preferredCol.id as TaskStatus;
  return (columns[0]?.id as TaskStatus | undefined) || preferred;
}

export function syncLocalMcpServerAddress(
  previousPreferences: Pick<McpPreferencesShape, 'mcpBindHost' | 'mcpPort' | 'mcpServerAddress'>,
  nextHost: string,
  nextPort: number
): string {
  const previousLocalAddress = buildLocalMcpAddress(
    previousPreferences.mcpBindHost,
    previousPreferences.mcpPort
  );
  const nextLocalAddress = buildLocalMcpAddress(nextHost, nextPort);
  const previousAddress = normalizeMcpServerAddress(previousPreferences.mcpServerAddress);

  return previousAddress === previousLocalAddress
    ? nextLocalAddress
    : previousAddress;
}
