import { formatDistanceToNow } from 'date-fns';
import type { McpPreferencesShape } from './mcpPreferences.ts';

export type McpAccess = McpPreferencesShape['mcpCapabilityProfile'];

export const MCP_ACCESS: Record<McpAccess, { name: string; detail: string; can: string }> = {
  read_only: { name: 'Read only', detail: 'Apps can see tasks, projects and workflows, but not change them.', can: 'read your tasks' },
  task_write: { name: 'Read and update tasks', detail: 'Apps can also add and update tasks and milestones.', can: 'read and update your tasks' },
  admin: { name: 'Full access', detail: 'Apps can change almost anything. Only for apps you fully trust.', can: 'read and update your tasks' },
};

export const MCP_NAME = 'omvra';
export const MCP_TOKEN_VARIABLE = 'OMVRA_MCP_TOKEN';
const TOKEN_MASK = '••••••••••••';
const IN_USE_MS = 10 * 60_000;

interface ConnectCommand {
  kind: 'claude' | 'codex';
  address: string;
  token?: string;
  /** Claude Code refuses a name it already has, so an older entry has to go first. Codex overwrites it. */
  replace?: boolean;
  windows?: boolean;
}

const quote = (value: string) => (/^[\w@%+=:,./~-]+$/.test(value) ? value : `'${value.replaceAll("'", `'\\''`)}'`);

/**
 * The command a person runs once, as the apps document it:
 * https://code.claude.com/docs/en/mcp and `codex mcp add --help`.
 */
export function buildConnectCommand({ kind, address, token = '', replace = false, windows = false }: ConnectCommand): string {
  if (kind === 'claude') {
    const header = token ? ` --header ${/^[\w.~+/=-]+$/.test(token) ? `"Authorization: Bearer ${token}"` : quote(`Authorization: Bearer ${token}`)}` : '';
    return `${replace ? `${removeCommand('claude')}; ` : ''}claude mcp add --scope user --transport http ${MCP_NAME} ${address}${header}`;
  }
  // Codex reads the token from a variable and has no way to store the token itself.
  const variable = windows ? `$env:${MCP_TOKEN_VARIABLE} = "${token}"; ` : `export ${MCP_TOKEN_VARIABLE}=${quote(token)}; `;
  return `${token ? variable : ''}codex mcp add ${MCP_NAME} --url ${address}${token ? ` --bearer-token-env-var ${MCP_TOKEN_VARIABLE}` : ''}`;
}

export function removeCommand(kind: 'claude' | 'codex'): string {
  return kind === 'claude' ? `claude mcp remove --scope user ${MCP_NAME}` : `codex mcp remove ${MCP_NAME}`;
}

/** The same command as it is shown. Only a copy holds the token. */
export function buildShownCommand(command: ConnectCommand): string {
  return buildConnectCommand({ ...command, token: command.token && 'hidden-token' }).replace('hidden-token', TOKEN_MASK);
}

export function mcpTokenEndsAt(preferences: Pick<McpPreferencesShape, 'mcpAccessToken' | 'mcpAccessTokenIssuedAt' | 'mcpAccessTokenTtlMinutes'>): number | null {
  if (!preferences.mcpAccessToken) return null;
  const issuedAt = Date.parse(preferences.mcpAccessTokenIssuedAt || '');
  return Number.isNaN(issuedAt) ? 0 : issuedAt + preferences.mcpAccessTokenTtlMinutes * 60_000;
}

export function formatMinutes(minutes: number): string {
  const rounded = Math.max(1, Math.round(minutes));
  if (rounded <= 90) return rounded === 1 ? '1 minute' : `${rounded} minutes`;
  const hours = Math.round(rounded / 60);
  return `${hours} hours`;
}

export function formatLastUsed(at: string, now = Date.now()): string {
  const time = Date.parse(at);
  if (Number.isNaN(time)) return 'unknown';
  return now - time < 60_000 ? 'just now' : formatDistanceToNow(time, { addSuffix: true });
}

/** HTTP apps never say goodbye, so this tells whether the app can still get in, not whether it is open. */
export function getMcpAppState(app: McpConnectedApp, status: McpListenerStatus | null, refusal: McpConnections['refusal']): { label: string; tone: 'positive' | 'warning' | 'neutral'; fix?: string } {
  if (!status?.enabled) return { label: 'Off', tone: 'neutral' };
  if (!status.listening) return { label: 'Unavailable', tone: 'neutral' };
  if (app.port !== status.port) return { label: 'Needs new address', tone: 'warning', fix: `Omvra moved to port ${status.port}.` };
  if (status.token.expired) return { label: 'Token expired', tone: 'warning', fix: 'Connect it again with a new token.' };
  if (status.token.issuedAt && app.lastUsedAt < status.token.issuedAt) return { label: 'Needs new token', tone: 'warning', fix: 'The token changed since it was used.' };
  if (refusal?.id === app.id && refusal.at > app.lastUsedAt) return { label: 'Turned away', tone: 'warning', fix: 'It sent the wrong token.' };
  return { label: 'Connected', tone: 'positive' };
}

/** Who would notice a restart now. Empty when nobody would. */
export function describeMcpUse({ apps, agentSessionActive }: Pick<McpConnections, 'apps' | 'agentSessionActive'>, now = Date.now()): string {
  const names = apps.filter(app => now - Date.parse(app.lastUsedAt) < IN_USE_MS).map(app => app.name);
  return [
    names.length > 0 && `${names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0]} used Omvra in the last 10 minutes.`,
    agentSessionActive && 'An agent session is running.',
  ].filter(Boolean).join(' ');
}
