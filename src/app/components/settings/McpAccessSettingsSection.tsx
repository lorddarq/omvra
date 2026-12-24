import { Button } from '../ui/button';
import { RefreshCcw } from 'lucide-react';
import type { McpHealthCheckResult } from '../../services/mcp/types';
import { Input } from '../ui/input';
import { Label } from '../ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select';
import { Switch } from '../ui/switch';
import { FilesCopyIcon } from '../icons/FilesCopyIcon';

type McpCapabilityProfile = 'read_only' | 'task_write' | 'admin';

interface McpAccessSettingsSectionProps {
  agentAccessEnabled: boolean;
  address: string;
  bindHost: string;
  port: number;
  accessToken: string;
  accessTokenTtlMinutes: number;
  capabilityProfile: McpCapabilityProfile;
  copiedAddress: boolean;
  copiedStdioCommand: boolean;
  listenerStatus: McpListenerStatus | null;
  listenerStatusLabel: string;
  connectionStatusLabel: string;
  tokenExpiryLabel: string;
  restartPending: boolean;
  remoteTokenWarning: string | null;
  stdioCommand: string;
  healthResult: McpHealthCheckResult | null;
  healthRunning: boolean;
  onAgentAccessToggle: (enabled: boolean) => void;
  onAddressChange: (address: string) => void;
  onBindHostChange: (host: string) => void;
  onPortChange: (port: number) => void;
  onAccessTokenChange: (token: string) => void;
  onAccessTokenRotate: () => void;
  onAccessTokenTtlMinutesChange: (ttlMinutes: number) => void;
  onCapabilityProfileChange: (profile: McpCapabilityProfile) => void;
  onRestartServer: () => void;
  onCopyAddress: () => void;
  onCopyStdioCommand: () => void;
  onRunHealthCheck: () => void;
}

export const LABEL_CLASS = 'omvra-label';
export const DESCRIPTION_CLASS = 'text-xs leading-5 text-[var(--omvra-color-text-muted)] text-pretty';
export function McpAccessSettingsSection({
  agentAccessEnabled,
  address,
  bindHost,
  port,
  accessToken,
  accessTokenTtlMinutes,
  capabilityProfile,
  copiedAddress,
  copiedStdioCommand,
  listenerStatus,
  listenerStatusLabel,
  connectionStatusLabel,
  tokenExpiryLabel,
  restartPending,
  remoteTokenWarning,
  stdioCommand,
  healthResult,
  healthRunning,
  onAgentAccessToggle,
  onAddressChange,
  onBindHostChange,
  onPortChange,
  onAccessTokenChange,
  onAccessTokenRotate,
  onAccessTokenTtlMinutesChange,
  onCapabilityProfileChange,
  onRestartServer,
  onCopyAddress,
  onCopyStdioCommand,
  onRunHealthCheck,
}: McpAccessSettingsSectionProps) {
  const tokenActionLabel = accessToken.trim() ? 'Regenerate' : 'Generate';

  return (
    <div className="space-y-8">
      <p className="max-w-[440px] text-xs leading-5 text-[var(--omvra-color-text-muted)] text-pretty">
        Agent access lets connected tools work with this workspace. It is independent from ACP: turning ACP off does not turn off this connection.
      </p>

      <section className="space-y-5" aria-labelledby="mcp-server-title">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0 space-y-1">
            <div className={LABEL_CLASS}>Allow connected agents</div>
            <p className={DESCRIPTION_CLASS}>When off, external agent tools cannot access this workspace. ACP remains controlled separately.</p>
          </div>
          <Switch
            checked={agentAccessEnabled}
            aria-label="Toggle connected agent access"
            onCheckedChange={onAgentAccessToggle}
            className="mt-0.5"
          />
        </div>

        <div className="space-y-3">
          <div className="flex items-center justify-between gap-4">
            <Label id="mcp-server-title" htmlFor="mcp-bind-host">
              Connection service
            </Label>
            <Button variant="link" type="button" onClick={onRestartServer}>
              <RefreshCcw className="size-4" />
              Restart
            </Button>
          </div>
          <p className={DESCRIPTION_CLASS}>Change the host or port, then restart the service to apply the connection settings.</p>
          <div className="grid grid-cols-[minmax(0,1fr)_160px] gap-2 max-sm:grid-cols-1">
            <Input
              id="mcp-bind-host"
              value={bindHost}
              onChange={(event) => onBindHostChange(event.target.value)}
              placeholder="127.0.0.1"
            />
            <Input
              id="mcp-port"
              type="number"
              min={1}
              max={65535}
              value={port}
              onChange={(event) => onPortChange(Number(event.target.value))}
              placeholder="3456"
            />
          </div>
        </div>

        <CopySettingField
          id="mcp-address"
          label="Public URL"
          description="Use this URL when configuring external agents/tunnels."
          value={address}
          copied={copiedAddress}
          onChange={onAddressChange}
          onCopy={onCopyAddress}
        />

        <ReadOnlyCopyField
          id="mcp-stdio-command"
          label="Local connection"
          description="Use this when your client supports command-based connections. It avoids ports and tunnels."
          value={stdioCommand}
          copied={copiedStdioCommand}
          onCopy={onCopyStdioCommand}
        />
      </section>

      <section className="space-y-5" aria-labelledby="mcp-security-title">
        <h3 id="mcp-security-title" className="text-base font-medium leading-6 text-[light-dark(#5f6068,var(--omvra-color-text-secondary))]">
          Security
        </h3>

        <div className="space-y-3">
          <div className="flex items-center justify-between gap-4">
            <Label htmlFor="mcp-token">Access Token</Label>
            <Button variant="link" type="button" onClick={onAccessTokenRotate}>
              {tokenActionLabel}
            </Button>
          </div>
          <p className={DESCRIPTION_CLASS}>If set, clients must send Authorization: Bearer Token</p>
          <div className="relative">
            <Input
              id="mcp-token"
              type="password"
              value={accessToken}
              onChange={(event) => onAccessTokenChange(event.target.value)}
              placeholder="No bearer token"
              className="pr-16"
            />
            <Button variant="ghost" size="sm" className="absolute right-2 top-1/2 -translate-y-1/2"
              type="button"
              onClick={() => onAccessTokenChange('')}
            >
              Clear
            </Button>
          </div>
        </div>

        <div className="space-y-3">
          <Label htmlFor="mcp-token-ttl">Token Life</Label>
          <div className="grid grid-cols-[160px_minmax(0,1fr)] items-center gap-3 max-sm:grid-cols-1">
            <Input
              id="mcp-token-ttl"
              type="number"
              min={1}
              max={1440}
              value={accessTokenTtlMinutes}
              onChange={(event) => onAccessTokenTtlMinutesChange(Number(event.target.value))}
            />
            <p className={DESCRIPTION_CLASS}>Token expires after this many minutes from when it was last set.</p>
          </div>
        </div>

        <div className="space-y-3">
          <Label htmlFor="mcp-capability-profile">Access</Label>
          <div className="grid grid-cols-[172px_minmax(0,1fr)] items-center gap-3 max-sm:grid-cols-1">
            <Select
              value={capabilityProfile}
              onValueChange={(value) => onCapabilityProfileChange(value as McpCapabilityProfile)}
            >
              <SelectTrigger id="mcp-capability-profile">
                <SelectValue placeholder="Select access" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="read_only">Read Only</SelectItem>
                <SelectItem value="task_write">Task Write</SelectItem>
                <SelectItem value="admin">Admin</SelectItem>
              </SelectContent>
            </Select>
            <p className={DESCRIPTION_CLASS}>Choose whether connected agents can only read workspace data or also make approved changes.</p>
          </div>
          <p className={DESCRIPTION_CLASS}>Restart the connection service after changing.</p>
        </div>
      </section>

      <section className="space-y-5" aria-labelledby="mcp-diagnostics-title">
        <h3 id="mcp-diagnostics-title" className="text-base font-medium leading-6 text-[light-dark(#5f6068,var(--omvra-color-text-secondary))]">
          Diagnostics
        </h3>

        <div className="space-y-3">
          <div className="flex items-center justify-between gap-4">
            <div className="space-y-3">
              <div className={LABEL_CLASS}>Connection health</div>
              <p className={DESCRIPTION_CLASS}>
                Checks the connection, available capabilities, workspace parity, and recent response performance.
              </p>
            </div>
            <Button variant="link" type="button" onClick={onRunHealthCheck} disabled={healthRunning}>
              {healthRunning ? 'Checking...' : 'Check'}
            </Button>
          </div>

          <div className={LABEL_CLASS}>Result:</div>
          <HealthResultCard
            result={healthResult}
            listenerStatus={listenerStatus}
            listenerStatusLabel={listenerStatusLabel}
            connectionStatusLabel={connectionStatusLabel}
            tokenExpiryLabel={tokenExpiryLabel}
            restartPending={restartPending}
          />
        </div>
      </section>

      {remoteTokenWarning && (
        <p className="omvra-notice omvra-notice--sm omvra-tone-warning">
          {remoteTokenWarning}
        </p>
      )}
    </div>
  );
}

export function CopySettingField({
  id,
  label,
  description,
  value,
  copied,
  onChange,
  onCopy,
}: {
  id: string;
  label: string;
  description: string;
  value: string;
  copied: boolean;
  onChange: (value: string) => void;
  onCopy: () => void;
}) {
  return (
    <div className="space-y-3">
      <Label htmlFor={id}>{label}</Label>
      <p className={DESCRIPTION_CLASS}>{description}</p>
      <div className="relative overflow-hidden rounded-xl">
        <Input
          id={id}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className="pr-12"
        />
        <CopyButton copied={copied} onCopy={onCopy} label={`Copy ${label}`} />
      </div>
    </div>
  );
}

export function ReadOnlyCopyField({
  id,
  label,
  description,
  value,
  copied,
  onCopy,
}: {
  id: string;
  label: string;
  description: string;
  value: string;
  copied: boolean;
  onCopy: () => void;
}) {
  return (
    <div className="space-y-3">
      <Label htmlFor={id}>{label}</Label>
      <p className={DESCRIPTION_CLASS}>{description}</p>
      <div className="relative overflow-hidden rounded-xl">
        <Input id={id} value={value} readOnly className="pr-12" />
        <CopyButton copied={copied} onCopy={onCopy} label={`Copy ${label}`} />
      </div>
    </div>
  );
}

function CopyButton({
  copied,
  onCopy,
  label,
}: {
  copied: boolean;
  onCopy: () => void;
  label: string;
}) {
  return (
    <Button variant="ghost" size="icon" className="absolute right-1 top-1/2 -translate-y-1/2"
      type="button"
      onClick={onCopy}
      aria-label={copied ? 'Copied' : label}
      title={copied ? 'Copied' : label}
    >
      <FilesCopyIcon className="size-4" />
    </Button>
  );
}

function HealthResultCard({
  result,
  listenerStatus,
  listenerStatusLabel,
  connectionStatusLabel,
  tokenExpiryLabel,
  restartPending,
}: {
  result: McpHealthCheckResult | null;
  listenerStatus: McpListenerStatus | null;
  listenerStatusLabel: string;
  connectionStatusLabel: string;
  tokenExpiryLabel: string;
  restartPending: boolean;
}) {
  const statusLabel = result ? (result.ok ? 'OK' : 'Issue') : summarizeListenerStatus(listenerStatus);
  const latencyLabel = result?.latencyMs === undefined ? 'n/a' : `${result.latencyMs}ms`;
  const connectionLabel = result?.connectionStatus
    ? formatConnectionStatus(result.connectionStatus)
    : connectionStatusLabel.replace(/^Connection status:\s*/i, '');
  const authLabel = result?.authMode ?? tokenExpiryLabel.replace(/^Auth mode:\s*/i, '');
  const resultLines = buildHealthResultLines(result, listenerStatusLabel, connectionStatusLabel, tokenExpiryLabel, restartPending);
  const defaultTone = result ? (result.ok ? 'ok' : 'issue') : 'neutral';

  return (
    <div className="space-y-4">
      <div className="rounded-xl bg-[var(--omvra-color-surface-subtle)] px-3 py-3">
        <HealthMetric label="Status:" value={statusLabel} tone={defaultTone} />
        <HealthMetric label="Latency:" value={latencyLabel} tone={defaultTone} />
        <HealthMetric label="Connection:" value={connectionLabel} tone={defaultTone} />
        <HealthMetric label="Authentication:" value={authLabel} tone={result?.authMode === 'token' ? 'ok' : defaultTone} />
      </div>

      <div className="space-y-1 text-sm leading-5 text-[var(--omvra-color-text-muted)]">
        {resultLines.map(line => (
          <p key={line}>{line}</p>
        ))}
      </div>
    </div>
  );
}

function HealthMetric({ label, value, tone }: { label: string; value: string; tone: 'ok' | 'issue' | 'neutral' }) {
  const dotClass = tone === 'ok' ? 'bg-[var(--omvra-color-indicator-positive)]' : tone === 'issue' ? 'bg-[var(--omvra-color-indicator-danger)]' : 'bg-[var(--omvra-color-indicator-neutral)]';

  return (
    <div className="grid grid-cols-[128px_minmax(0,1fr)] items-center gap-3 py-1">
      <span className="text-sm leading-5 text-[var(--omvra-color-text-muted)]">{label}</span>
      <span className="inline-flex min-w-0 items-center gap-2 text-sm font-medium leading-5 text-[var(--omvra-color-text-secondary)] tabular-nums">
        <span className={`size-1.5 shrink-0 rounded-full ${dotClass}`} />
        {value}
      </span>
    </div>
  );
}

function buildHealthResultLines(
  result: McpHealthCheckResult | null,
  listenerStatusLabel: string,
  connectionStatusLabel: string,
  tokenExpiryLabel: string,
  restartPending: boolean
): string[] {
  if (!result) {
    return [
      listenerStatusLabel,
      connectionStatusLabel,
      tokenExpiryLabel,
      restartPending ? 'Restart required after connection settings change.' : 'Connection settings applied.',
    ];
  }

  const lines = [
    `Tools: ${result.toolsAvailable.length} available${result.missingTools.length ? `, missing: ${result.missingTools.join(', ')}` : ''}`,
    `Resources/read: ${result.resourceReadSupported ? 'supported' : 'not exposed'}${result.resourcesAvailable.length ? ` (${result.resourcesAvailable.join(', ')})` : ''}`,
    `Snapshot parity: counts ${result.countParity ? 'ok' : 'mismatch'}, keys ${result.requiredKeyParity ? 'ok' : 'mismatch'}`,
    `Median logical calls (MV.2 helper): ${result.medianLogicalCalls ?? 'n/a'}`,
  ];

  return result.errors.length
    ? [...lines, ...result.errors.slice(0, 3)]
    : lines;
}

function summarizeListenerStatus(listenerStatus: McpListenerStatus | null): string {
  if (!listenerStatus) return 'n/a';
  if (listenerStatus.status === 'running') return listenerStatus.token.remainingMinutes === null ? 'On' : `${listenerStatus.token.remainingMinutes} min`;
  if (listenerStatus.status === 'disabled') return 'Off';
  return listenerStatus.status;
}

function formatConnectionStatus(status: NonNullable<McpHealthCheckResult['connectionStatus']>): string {
  return status
    .split('-')
    .map(part => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}
