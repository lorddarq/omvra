import { useEffect, useState } from 'react';
import { MoreHorizontal, Plug } from 'lucide-react';
import type { McpServiceResult } from '../../hooks/useMcpPanelState';
import type { McpHealthCheckResult } from '../../services/mcp/types';
import { isLocalMcpHost } from '../../constants/mcp';
import { describeMcpUse, formatLastUsed, getMcpAppState, MCP_ACCESS, removeCommand } from '../../utils/mcpConnections';
import type { McpPreferencesShape } from '../../utils/mcpPreferences';
import { McpAccessDialog, McpSetupWizard } from '../McpSetupWizard';
import { DeleteConfirmDialog } from '../dialogs/DeleteConfirmDialog';
import { ProviderIcon } from '../icons/ProviderIcons';
import { Button } from '../ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '../ui/dropdown-menu';
import { Input } from '../ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select';
import { CopyField } from './CopyField';
import type { McpStatusText } from './mcpStatus';
import { NumberField, SettingsCard, SettingsEmpty, SettingsFacts, SettingsField, SettingsPage, SettingsSwitch } from './SettingsLayout';

interface McpSettingsProps {
  agentAccessEnabled: boolean;
  address: string;
  bindHost: string;
  port: number;
  accessToken: string;
  accessTokenTtlMinutes: number;
  capabilityProfile: McpPreferencesShape['mcpCapabilityProfile'];
  listenerStatus: McpListenerStatus | null;
  statusText: McpStatusText;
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


export function McpSettings({
  agentAccessEnabled,
  address,
  bindHost,
  port,
  accessToken,
  accessTokenTtlMinutes,
  capabilityProfile,
  listenerStatus,
  statusText,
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
  onRunHealthCheck,
}: McpSettingsProps) {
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
    <SettingsPage title="MCP" description="Control who can connect, and check that the connection works.">
      <SettingsCard tone="plain">
        <SettingsSwitch
          title="Allow connected agents"
          description="When off, external agent tools cannot access this workspace. Turning ACP off does not turn off this connection."
          checked={agentAccessEnabled}
          disabled={busy}
          onChange={enabled => void apply({ mcpAgentAccessEnabled: enabled })}
        />
      </SettingsCard>

      <SettingsCard title={apps.length ? 'Connected apps' : undefined} actions={(
        <Button type="button" variant={apps.length ? 'tertiary' : 'primary'} disabled={!connections || !window.electron?.mcp} onClick={() => setWizard({})}>{apps.length ? 'Connect another app' : 'Connect an app'}</Button>
      )}>
        {!connections ? <p className="omvra-hint" role="status">Looking for connected apps…</p> : apps.length === 0 ? (
          <SettingsEmpty icon={<Plug strokeWidth={1.25} aria-hidden="true" />} title="No app connected" description="Connect the agent app you already use." />
        ) : (
          <ul aria-label="Connected apps">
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
        )}
      </SettingsCard>

      <SettingsCard title="Connection service" description="A new host or port is used right away. Apps you connected before will need the new address.">
        <form className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-end gap-2.5" onSubmit={event => { event.preventDefault(); saveAddress(); }}>
          <SettingsField label="Bind host" htmlFor="mcp-bind-host">
            <Input id="mcp-bind-host" value={host} spellCheck={false} aria-invalid={Boolean(hostError)} aria-describedby="mcp-address-error" onChange={event => setHost(event.target.value)} onBlur={saveAddress} />
          </SettingsField>
          <SettingsField label="Port" htmlFor="mcp-port">
            <Input id="mcp-port" inputMode="numeric" value={portText} aria-invalid={Boolean(portError)} aria-describedby="mcp-address-error" onChange={event => setPortText(event.target.value)} onBlur={saveAddress} />
          </SettingsField>
          <Button type="button" variant="tertiary" className="settings-line-end" onClick={restart} disabled={busy || !agentAccessEnabled}>Restart</Button>
          <button type="submit" className="sr-only" tabIndex={-1}>Use this address</button>
        </form>
        <p id="mcp-address-error" role="alert" className="settings-error empty:hidden">{hostError || portError}</p>
        {shownError && !busy && <div className="omvra-notice omvra-notice--sm omvra-tone-danger flex items-center justify-between gap-3" role="alert">
          <span>{shownError}</span>
          {freePort ? <Button type="button" variant="tertiary" onClick={() => void apply({ mcpPort: freePort })}>Use port {freePort}</Button>
            : <Button type="button" variant="tertiary" onClick={() => void apply({})}>{listenerStatus?.errorCode === 'EADDRINUSE' ? 'Find a free port' : 'Try again'}</Button>}
        </div>}
      </SettingsCard>

      <SettingsCard title="Access token" description="If set, clients must send Authorization: Bearer <token>. A new token stops the old one, so apps need to connect again.">
        <div className="settings-line">
          <Input id="mcp-token" type="password" aria-label="Access token" value={accessToken} placeholder="No token" onChange={event => onAccessTokenChange(event.target.value)} />
          <Button type="button" variant="tertiary" onClick={onAccessTokenRotate}>{tokenActionLabel}</Button>
          <Button type="button" variant="tertiary" disabled={!accessToken} onClick={() => onAccessTokenChange('')}>Clear</Button>
        </div>
        {remoteTokenWarning && <p className="omvra-notice omvra-notice--sm omvra-tone-warning">{remoteTokenWarning}</p>}
        <div className="settings-fields">
          <SettingsField label="Token life (minutes)" htmlFor="mcp-token-ttl">
            <NumberField id="mcp-token-ttl" min={1} max={1440} value={accessTokenTtlMinutes} isValid={minutes => Number.isInteger(minutes) && minutes >= 1 && minutes <= 1440} error="Enter 1 to 1440 minutes." onChange={onAccessTokenTtlMinutesChange} />
          </SettingsField>
          <SettingsField label="Access" htmlFor="mcp-capability-profile">
            <Select value={capabilityProfile} onValueChange={value => void apply({ mcpCapabilityProfile: value as McpPreferencesShape['mcpCapabilityProfile'] })}>
              <SelectTrigger id="mcp-capability-profile"><SelectValue placeholder="Select access" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="read_only">Read Only</SelectItem>
                <SelectItem value="task_write">Task Write</SelectItem>
                <SelectItem value="admin">Admin</SelectItem>
              </SelectContent>
            </Select>
          </SettingsField>
        </div>
        <p className="omvra-hint">Token life counts from when the token was last set. Access applies to every connected app, right away.</p>
      </SettingsCard>

      <SettingsCard title="Other ways to connect">
        <SettingsField label="Public URL" htmlFor="mcp-address" hint="Use this URL when configuring external agents or tunnels.">
          <CopyField id="mcp-address" label="Public URL" value={address} onChange={onAddressChange} />
        </SettingsField>
        {connections?.localCommand && (
          <SettingsField label="Local connection" htmlFor="mcp-stdio-command" hint="Use this when your client supports command-based connections. It needs no address or token, and also works while Omvra is closed.">
            <CopyField id="mcp-stdio-command" label="Local connection" value={connections.localCommand} />
          </SettingsField>
        )}
      </SettingsCard>

      <SettingsCard tone="plain" title="Connection health" description="Checks the connection, available capabilities, workspace parity, and recent response performance." control={(
        <Button type="button" variant="tertiary" onClick={onRunHealthCheck} disabled={healthRunning}>{healthRunning ? 'Checking…' : 'Check'}</Button>
      )} />

      <HealthResult result={healthResult} listenerStatus={listenerStatus} statusText={statusText} restartPending={restartPending} />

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
    </SettingsPage>
  );
}

function HealthResult({ result, listenerStatus, statusText, restartPending }: {
  result: McpHealthCheckResult | null;
  listenerStatus: McpListenerStatus | null;
  statusText: McpStatusText;
  restartPending: boolean;
}) {
  const facts: Array<[string, string]> = [
    ['Status', result ? (result.ok ? 'OK' : 'Issue found') : listenerStatus?.status === 'running' ? 'On' : statusText.listener],
    ['Connection', statusText.connection],
    ['Authentication', statusText.authentication],
    ['Latency', result?.latencyMs === undefined ? 'n/a' : `${result.latencyMs} ms`],
  ];
  if (result) facts.push(
    ['Tools', `${result.toolsAvailable.length} available${result.missingTools.length ? `, missing: ${result.missingTools.join(', ')}` : ''}`],
    ['Resources', `${result.resourceReadSupported ? 'Supported' : 'Not exposed'}${result.resourcesAvailable.length ? ` (${result.resourcesAvailable.join(', ')})` : ''}`],
    ['Workspace match', `Counts ${result.countParity ? 'ok' : 'differ'}, keys ${result.requiredKeyParity ? 'ok' : 'differ'}`],
    ['Median calls', String(result.medianLogicalCalls ?? 'n/a')],
  );
  return (
    <SettingsCard title="Latest result">
      <SettingsFacts facts={facts} />
      {result?.errors.length ? (
        <ul role="alert" className="settings-error space-y-1">{result.errors.slice(0, 3).map(error => <li key={error}>{error}</li>)}</ul>
      ) : <p className="omvra-hint">{restartPending ? 'Restart the connection service to use your changes.' : 'Connection settings applied.'}</p>}
    </SettingsCard>
  );
}
