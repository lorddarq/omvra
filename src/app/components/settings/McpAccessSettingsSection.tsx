import { useEffect, useState } from 'react';
import { MoreHorizontal, Plug } from 'lucide-react';
import type { McpServiceResult } from '../../hooks/useMcpPanelState';
import type { McpHealthCheckResult } from '../../services/mcp/types';
import { isLocalMcpHost } from '../../constants/mcp';
import { describeMcpUse, formatLastUsed, getMcpAppState, MCP_ACCESS, removeCommand } from '../../utils/mcpConnections';
import type { McpPreferencesShape } from '../../utils/mcpPreferences';
import { McpAccessDialog, McpSetupWizard } from '../McpSetupWizard';
import { DeleteConfirmDialog } from '../dialogs/DeleteConfirmDialog';
import { FilesCopyIcon } from '../icons/FilesCopyIcon';
import { ProviderIcon } from '../icons/ProviderIcons';
import { Button } from '../ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '../ui/dropdown-menu';
import { Input } from '../ui/input';
import { Label } from '../ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select';
import { Switch } from '../ui/switch';

interface McpAccessSettingsSectionProps {
  agentAccessEnabled: boolean;
  address: string;
  bindHost: string;
  port: number;
  accessToken: string;
  accessTokenTtlMinutes: number;
  capabilityProfile: McpPreferencesShape['mcpCapabilityProfile'];
  copiedAddress: boolean;
  copiedLocalCommand: boolean;
  listenerStatus: McpListenerStatus | null;
  listenerStatusLabel: string;
  connectionStatusLabel: string;
  tokenExpiryLabel: string;
  restartPending: boolean;
  remoteTokenWarning: string | null;
  healthResult: McpHealthCheckResult | null;
  healthRunning: boolean;
  onApplySettings: (changes: Partial<McpPreferencesShape>) => Promise<McpServiceResult>;
  onAddressChange: (address: string) => void;
  onAccessTokenChange: (token: string) => void;
  onAccessTokenRotate: () => void;
  onAccessTokenTtlMinutesChange: (ttlMinutes: number) => void;
  onRestartServer: () => Promise<void> | void;
  onCopyAddress: () => void;
  onCopyLocalCommand: (command: string) => void;
  onRunHealthCheck: () => void;
}

const NO_CONNECTIONS: McpConnections = { apps: [], refusal: null, agentSessionActive: false, localCommand: null };

/** The connected apps, kept current while Settings is open. Null until the first answer. */
function useMcpConnections() {
  const [connections, setConnections] = useState<McpConnections | null>(null);
  useEffect(() => {
    const mcp = window.electron?.mcp;
    if (!mcp?.getConnections) { setConnections(NO_CONNECTIONS); return; }
    let closed = false;
    const load = () => mcp.getConnections().then(
      answer => { if (!closed && answer.data) setConnections(answer.data); },
      () => { if (!closed) setConnections(current => current || NO_CONNECTIONS); },
    );
    void load();
    const stop = mcp.onConnectionsChanged(() => void load());
    // "Last used" grows old without any event.
    const timer = setInterval(load, 60_000);
    return () => { closed = true; stop(); clearInterval(timer); };
  }, []);
  return connections;
}

export const LABEL_CLASS = 'omvra-label';
export const DESCRIPTION_CLASS = 'text-xs leading-5 text-[var(--omvra-color-text-muted)] text-pretty';
const CARD_CLASS = 'rounded-2xl bg-[var(--omvra-color-surface-alternate)] p-4';

export function McpAccessSettingsSection({
  agentAccessEnabled,
  address,
  bindHost,
  port,
  accessToken,
  accessTokenTtlMinutes,
  capabilityProfile,
  copiedAddress,
  copiedLocalCommand,
  listenerStatus,
  listenerStatusLabel,
  connectionStatusLabel,
  tokenExpiryLabel,
  restartPending,
  remoteTokenWarning,
  healthResult,
  healthRunning,
  onApplySettings,
  onAddressChange,
  onAccessTokenChange,
  onAccessTokenRotate,
  onAccessTokenTtlMinutesChange,
  onRestartServer,
  onCopyAddress,
  onCopyLocalCommand,
  onRunHealthCheck,
}: McpAccessSettingsSectionProps) {
  const connections = useMcpConnections();
  const apps = connections?.apps || [];
  const tokenActionLabel = accessToken.trim() ? 'Regenerate' : 'Generate';
  const [wizard, setWizard] = useState<{ startWith?: McpAppKind } | null>(null);
  const [accessOpen, setAccessOpen] = useState(false);
  const [removing, setRemoving] = useState<McpConnectedApp | null>(null);
  /** What to do once the person agrees to interrupt the apps that use Omvra now. */
  const [interrupting, setInterrupting] = useState<{ use: string; newAddress: boolean; run: () => Promise<void> } | null>(null);
  const [busy, setBusy] = useState(false);
  const [host, setHost] = useState(bindHost);
  const [portText, setPortText] = useState(String(port));
  const [serviceError, setServiceError] = useState('');
  const [freePort, setFreePort] = useState<number | null>(null);
  useEffect(() => { setHost(bindHost); setPortText(String(port)); }, [bindHost, port]);

  const apply = async (changes: Partial<McpPreferencesShape>) => {
    setBusy(true);
    setServiceError('');
    setFreePort(null);
    const result = await onApplySettings(changes);
    if (!result.success) { setServiceError(result.error || 'The connection service did not start.'); setFreePort(result.freePort || null); }
    setBusy(false);
  };
  /** Asks first when an app or agent session would notice. */
  const interrupt = async (newAddress: boolean, run: () => Promise<void>) => {
    const current = (await window.electron?.mcp?.getConnections?.())?.data || connections || NO_CONNECTIONS;
    const use = listenerStatus?.listening ? describeMcpUse(current) : '';
    if (use) setInterrupting({ use, newAddress, run });
    else await run();
  };

  const nextPort = Number(portText);
  const hostError = isLocalMcpHost(host) ? '' : 'Use 127.0.0.1 or localhost. Omvra only accepts connections from this computer.';
  const portError = Number.isInteger(nextPort) && nextPort >= 1 && nextPort <= 65535 ? '' : 'Use a port from 1 to 65535.';
  const saveAddress = () => {
    if (busy || hostError || portError || (host.trim() === bindHost && nextPort === port)) return;
    void interrupt(true, () => apply({ mcpBindHost: host.trim(), mcpPort: nextPort }));
  };
  const restart = () => void interrupt(false, async () => {
    setBusy(true);
    setServiceError('');
    await onRestartServer();
    setBusy(false);
  });
  const shownError = serviceError || (agentAccessEnabled && listenerStatus?.status === 'error'
    ? listenerStatus.errorCode === 'EADDRINUSE' ? `Another app is using port ${listenerStatus.port}.` : listenerStatus.error || 'The connection service did not start.'
    : '');

  return (
    <div className="space-y-4">
      <section className="omvra-surface space-y-2 p-4">
        <div className="flex items-center justify-between gap-4">
          <div className="min-w-0 space-y-1">
            <div className={LABEL_CLASS}>Allow connected agents</div>
            <p className={DESCRIPTION_CLASS}>When off, external agent tools cannot access this workspace.</p>
          </div>
          <Switch
            checked={agentAccessEnabled}
            disabled={busy}
            aria-label="Toggle connected agent access"
            onCheckedChange={enabled => void apply({ mcpAgentAccessEnabled: enabled })}
          />
        </div>
        <p className={DESCRIPTION_CLASS}>Turning ACP off does not turn off this connection.</p>
      </section>

      {!connections ? <div className={`${CARD_CLASS} text-xs text-[var(--omvra-color-text-secondary)]`} role="status">Looking for connected apps…</div> : apps.length === 0 ? (
        <div className="flex flex-col items-center gap-1 rounded-2xl bg-[var(--omvra-color-surface-alternate)] px-4 py-8 text-center">
          <Plug className="mb-2 size-5 text-[var(--omvra-color-text-secondary)]" strokeWidth={1.25} aria-hidden="true" />
          <p className="text-sm font-medium text-[var(--omvra-color-text-body)]">No app connected</p>
          <p className="text-xs text-[var(--omvra-color-text-secondary)]">Connect the agent app you already use.</p>
        </div>
      ) : (
        <section className={CARD_CLASS} aria-labelledby="mcp-connected-title">
          <h3 id="mcp-connected-title" className="text-xs font-medium text-[var(--omvra-color-text-secondary)]">Connected apps</h3>
          <ul className="mt-2 space-y-1">
            {apps.map(app => {
              const state = getMcpAppState(app, listenerStatus, connections.refusal);
              const detail = `${MCP_ACCESS[capabilityProfile].name} · Last used ${formatLastUsed(app.lastUsedAt)}`;
              return (
                <li key={app.id} className="flex items-center gap-3 py-1.5">
                  <ProviderIcon provider={app.kind} className="size-5 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] font-medium text-[var(--omvra-color-text-body)]" title={app.name}>{app.name}</p>
                    <p className="text-xs text-[var(--omvra-color-text-secondary)]">{state.fix || detail}</p>
                  </div>
                  <span className={`omvra-pill omvra-tone-${state.tone}`}>{state.label}</span>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild><Button type="button" variant="ghost" size="icon" aria-label={`${app.name} actions`}><MoreHorizontal className="size-4" /></Button></DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onSelect={() => setWizard({ startWith: app.kind })}>Connect again</DropdownMenuItem>
                      <DropdownMenuItem onSelect={() => setAccessOpen(true)}>Change access</DropdownMenuItem>
                      <DropdownMenuItem variant="destructive" onSelect={() => setRemoving(app)}>Remove from list</DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <Button type="button" variant={apps.length ? 'tertiary' : 'primary'} disabled={!connections || !window.electron?.mcp} onClick={() => setWizard({})}>{apps.length ? 'Connect another app' : 'Connect an app'}</Button>

      <section className={`${CARD_CLASS} space-y-3`} aria-labelledby="mcp-server-title">
        <div className="space-y-1">
          <h3 id="mcp-server-title" className={LABEL_CLASS}>Connection service</h3>
          <p className={DESCRIPTION_CLASS}>A new host or port is used right away. Apps you connected before will need the new address.</p>
        </div>
        <form className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-end gap-2.5" onSubmit={event => { event.preventDefault(); saveAddress(); }}>
          <div className="space-y-1.5">
            <Label htmlFor="mcp-bind-host">Bind host</Label>
            <Input id="mcp-bind-host" value={host} spellCheck={false} aria-invalid={Boolean(hostError)} aria-describedby="mcp-address-error" onChange={event => setHost(event.target.value)} onBlur={saveAddress} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="mcp-port">Port</Label>
            <Input id="mcp-port" inputMode="numeric" value={portText} aria-invalid={Boolean(portError)} aria-describedby="mcp-address-error" onChange={event => setPortText(event.target.value)} onBlur={saveAddress} />
          </div>
          <Button type="button" variant="tertiary" className="mb-0.5" onClick={restart} disabled={busy || !agentAccessEnabled}>Restart</Button>
          <button type="submit" className="sr-only" tabIndex={-1}>Use this address</button>
        </form>
        <p id="mcp-address-error" role="alert" className="text-xs leading-4 text-[var(--omvra-color-feedback-danger)] empty:hidden">{hostError || portError}</p>
        {shownError && !busy && <div className="omvra-notice omvra-notice--sm omvra-tone-danger flex items-center justify-between gap-3" role="alert">
          <span>{shownError}</span>
          {freePort ? <Button type="button" variant="tertiary" onClick={() => void apply({ mcpPort: freePort })}>Use port {freePort}</Button>
            : <Button type="button" variant="tertiary" onClick={() => void apply({})}>{listenerStatus?.errorCode === 'EADDRINUSE' ? 'Find a free port' : 'Try again'}</Button>}
        </div>}
      </section>

      <details>
        <summary className="cursor-pointer text-sm font-medium text-[var(--omvra-color-text-secondary)]">Advanced settings</summary>
        <div className="mt-4 space-y-8">
      <section className="space-y-5" aria-label="Other ways to connect">
        <CopySettingField
          id="mcp-address"
          label="Public URL"
          description="Use this URL when configuring external agents/tunnels."
          value={address}
          copied={copiedAddress}
          onChange={onAddressChange}
          onCopy={onCopyAddress}
        />

        {connections?.localCommand && <ReadOnlyCopyField
          id="mcp-stdio-command"
          label="Local connection"
          description="Use this when your client supports command-based connections. It needs no address or token, and also works while Omvra is closed."
          value={connections.localCommand}
          copied={copiedLocalCommand}
          onCopy={() => onCopyLocalCommand(connections.localCommand as string)}
        />}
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
          <p className={DESCRIPTION_CLASS}>If set, clients must send Authorization: Bearer Token. A new token stops the old one, so apps need to connect again.</p>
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
              onValueChange={value => void apply({ mcpCapabilityProfile: value as McpPreferencesShape['mcpCapabilityProfile'] })}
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
            <p className={DESCRIPTION_CLASS}>Choose whether connected agents can only read workspace data or also make approved changes. This applies to every connected app, right away.</p>
          </div>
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
      </details>

      {wizard && connections && <McpSetupWizard connections={connections} startWith={wizard.startWith} onApply={onApplySettings} onClose={() => setWizard(null)} />}
      {accessOpen && <McpAccessDialog onApply={onApplySettings} onClose={() => setAccessOpen(false)} />}
      <DeleteConfirmDialog
        isOpen={Boolean(removing)}
        title={`Remove ${removing?.name || 'app'} from the list?`}
        description={`The app can still connect, and then it shows up again. To stop it, ${removing && removing.kind !== 'other' ? `run ${removeCommand(removing.kind)}` : 'remove Omvra in the app’s own MCP settings'}, or turn off connected agents.`}
        confirmLabel="Remove"
        onOpenChange={open => { if (!open) setRemoving(null); }}
        onCancel={() => setRemoving(null)}
        onConfirm={() => { if (removing) void window.electron?.mcp?.forgetApp(removing.id); setRemoving(null); }}
      />
      <DeleteConfirmDialog
        isOpen={Boolean(interrupting)}
        title="Restart the connection service?"
        description={`${interrupting?.use || ''} ${interrupting?.newAddress ? 'Connections stop working until the apps have the new address.' : 'A request sent during the restart can fail.'}`}
        confirmLabel="Restart"
        destructive={false}
        onOpenChange={open => { if (!open) { setInterrupting(null); setHost(bindHost); setPortText(String(port)); } }}
        onCancel={() => { setInterrupting(null); setHost(bindHost); setPortText(String(port)); }}
        onConfirm={() => { const run = interrupting?.run; setInterrupting(null); void run?.(); }}
      />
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
