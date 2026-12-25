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
    <SettingsPage title="Connected apps" description="Let AI apps you already use, like Claude or Codex, work with your tasks. They connect over MCP (Model Context Protocol).">
      <SettingsCard tone="plain">
        <SettingsSwitch
          title="Let apps connect"
          description="When off, no connected app can see or change this workspace. Agents you start from Omvra are set up in Agent apps."
          checked={agentAccessEnabled}
          disabled={busy}
          onChange={enabled => void apply({ mcpAgentAccessEnabled: enabled })}
        />
      </SettingsCard>

      <SettingsCard title={apps.length ? 'Connected apps' : undefined} actions={(
        <Button type="button" variant={apps.length ? 'tertiary' : 'primary'} disabled={!connections || !window.electron?.mcp} onClick={() => setWizard({})}>{apps.length ? 'Connect another app' : 'Connect an app'}</Button>
      )}>
        {!connections ? <p className="omvra-hint" role="status">Looking for connected apps…</p> : apps.length === 0 ? (
          <SettingsEmpty icon={<Plug strokeWidth={1.25} aria-hidden="true" />} title="No app connected" description="Connect the AI app you already use." />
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

      <SettingsCard title="Connection service" description="Where apps find Omvra on this computer. You rarely need to change this. If you do, connect your apps again.">
        <form className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-end gap-2.5" onSubmit={event => { event.preventDefault(); saveAddress(); }}>
          <SettingsField label="Address" htmlFor="mcp-bind-host">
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

      <SettingsCard title="Access token" description="Like a password for apps. Only apps that have it can connect. After a new token, connect your apps again.">
        <div className="settings-line">
          <Input id="mcp-token" type="password" aria-label="Access token" value={accessToken} placeholder="No token" onChange={event => onAccessTokenChange(event.target.value)} />
          <Button type="button" variant="tertiary" onClick={onAccessTokenRotate}>{tokenActionLabel}</Button>
          <Button type="button" variant="tertiary" disabled={!accessToken} onClick={() => onAccessTokenChange('')}>Clear</Button>
        </div>
        {remoteTokenWarning && <p className="omvra-notice omvra-notice--sm omvra-tone-warning">{remoteTokenWarning}</p>}
        <div className="settings-fields">
          <SettingsField label="Token works for (minutes)" htmlFor="mcp-token-ttl">
            <NumberField id="mcp-token-ttl" min={1} max={1440} value={accessTokenTtlMinutes} isValid={minutes => Number.isInteger(minutes) && minutes >= 1 && minutes <= 1440} error="Enter 1 to 1440 minutes." onChange={onAccessTokenTtlMinutesChange} />
          </SettingsField>
          <SettingsField label="Access" htmlFor="mcp-capability-profile">
            <Select value={capabilityProfile} onValueChange={value => void apply({ mcpCapabilityProfile: value as McpPreferencesShape['mcpCapabilityProfile'] })}>
              <SelectTrigger id="mcp-capability-profile"><SelectValue placeholder="Select access" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="read_only">Read only</SelectItem>
                <SelectItem value="task_write">Read and update tasks</SelectItem>
                <SelectItem value="admin">Full access</SelectItem>
              </SelectContent>
            </Select>
          </SettingsField>
        </div>
        <p className="omvra-hint">The time counts from when the token was made. Access applies to every connected app, right away.</p>
      </SettingsCard>

      <SettingsCard title="Other ways to connect">
        <SettingsField label="Public URL" htmlFor="mcp-address" hint="For apps that ask for an address, or when other computers need to reach this one.">
          <CopyField id="mcp-address" label="Public URL" value={address} onChange={onAddressChange} />
        </SettingsField>
        {connections?.localCommand && (
          <SettingsField label="Local connection" htmlFor="mcp-stdio-command" hint="For apps that ask for a command. It needs no address or token, and also works while Omvra is closed.">
            <CopyField id="mcp-stdio-command" label="Local connection" value={connections.localCommand} />
          </SettingsField>
        )}
      </SettingsCard>

      <SettingsCard tone="plain" title="Test the connection" description="See if apps can reach Omvra and how fast it answers." control={(
        <Button type="button" variant="tertiary" onClick={onRunHealthCheck} disabled={healthRunning}>{healthRunning ? 'Checking…' : 'Check'}</Button>
      )} />

      <HealthResult result={healthResult} listenerStatus={listenerStatus} statusText={statusText} restartPending={restartPending} />

      {wizard && connections && <McpSetupWizard connections={connections} startWith={wizard.startWith} onApply={onApplySettings} onClose={() => setWizard(null)} />}
      {accessOpen && <McpAccessDialog onApply={onApplySettings} onClose={() => setAccessOpen(false)} />}
      <DeleteConfirmDialog
        isOpen={Boolean(removing)}
        title={`Remove ${removing?.name || 'app'} from the list?`}
        description={`The app can still connect, and then it shows up again. To stop it, ${removing && removing.kind !== 'other' ? `run ${removeCommand(removing.kind)}` : 'remove Omvra in the app’s own MCP settings'}, or turn off Let apps connect.`}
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
    ['Status', result ? (result.ok ? 'OK' : 'Problem found') : listenerStatus?.status === 'running' ? 'On' : statusText.listener],
    ['Connection', statusText.connection],
    ['Access token', statusText.authentication],
    ['Answer time', result?.latencyMs === undefined ? 'Not known' : `${result.latencyMs} ms`],
  ];
  if (result) facts.push(
    ['Actions', `${result.toolsAvailable.length} available${result.missingTools.length ? `, missing: ${result.missingTools.join(', ')}` : ''}`],
    ['Reading data', `${result.resourceReadSupported ? 'Supported' : 'Not available'}${result.resourcesAvailable.length ? ` (${result.resourcesAvailable.join(', ')})` : ''}`],
    ['Same data as the app', result.countParity && result.requiredKeyParity ? 'Yes' : 'No'],
    ['Usual requests per action', String(result.medianLogicalCalls ?? 'Not known')],
  );
  return (
    <SettingsCard title="Latest result">
      <SettingsFacts facts={facts} />
      {result?.errors.length ? (
        <ul role="alert" className="settings-error space-y-1">{result.errors.slice(0, 3).map(error => <li key={error}>{error}</li>)}</ul>
      ) : <p className="omvra-hint">{restartPending ? 'Restart the connection service to use your changes.' : 'Your settings are in use.'}</p>}
    </SettingsCard>
  );
}
