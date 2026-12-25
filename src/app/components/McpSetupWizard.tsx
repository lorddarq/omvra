import { useEffect, useState } from 'react';
import type { McpServiceResult } from '../hooks/useMcpPanelState';
import { buildLocalMcpAddress } from '../constants/mcp';
import {
  buildConnectCommand,
  buildShownCommand,
  formatLastUsed,
  formatMinutes,
  MCP_ACCESS,
  MCP_NAME,
  mcpTokenEndsAt,
  type McpAccess,
} from '../utils/mcpConnections';
import { generateMcpAccessToken, type McpPreferencesShape } from '../utils/mcpPreferences';
import { useWorkspaceStore } from '../store/workspaceStore';
import { Button } from './ui/button';
import { NativeSelect } from './ui/native-select';
import { Switch } from './ui/switch';
import { ProviderIcon } from './icons/ProviderIcons';
import { WizardCheckList, WizardChoice, WizardCopyField, WizardDialog, type WizardCheck } from './wizard/WizardDialog';

type Screen = 'app' | 'access' | 'connect';
type ApplyMcpSettings = (changes: Partial<McpPreferencesShape>) => Promise<McpServiceResult>;

const SCREENS: Screen[] = ['app', 'access', 'connect'];
const APPS: Record<McpAppKind, { name: string; detail: string }> = {
  claude: { name: 'Claude Code', detail: 'Connect with one command' },
  codex: { name: 'Codex', detail: 'Connect with one command' },
  other: { name: 'Another app', detail: 'Any app that supports MCP (Model Context Protocol)' },
};
const TOKEN_LIVES = [60, 480, 1440];
/** Long enough to switch to Terminal, paste the command and start the app. */
const HELP_AFTER_MS = 60_000;
const WINDOWS = navigator.userAgent.includes('Windows');

function AccessChoices({ value, onChange, mark }: { value: McpAccess; onChange: (value: McpAccess) => void; mark?: Partial<Record<McpAccess, string>> }) {
  return (
    <fieldset className="space-y-2">
      <legend className="sr-only">Access</legend>
      {(Object.keys(MCP_ACCESS) as McpAccess[]).map(id => (
        <WizardChoice
          key={id}
          name="mcp-access"
          value={id}
          checked={value === id}
          onSelect={() => onChange(id)}
          title={MCP_ACCESS[id].name}
          detail={MCP_ACCESS[id].detail}
          status={mark?.[id] && <span className="omvra-pill omvra-tone-neutral">{mark[id]}</span>}
        />
      ))}
    </fieldset>
  );
}

interface McpSetupWizardProps {
  connections: McpConnections;
  /** The app to start with, when it is connected again. */
  startWith?: McpAppKind;
  onApply: ApplyMcpSettings;
  onClose: () => void;
}

/** Connects an app the person starts themself: choose it, choose the access, copy one command, see it arrive. */
export function McpSetupWizard({ connections, startWith = 'claude', onApply, onClose }: McpSetupWizardProps) {
  const { preferences } = useWorkspaceStore();
  const [screen, setScreen] = useState<Screen>('app');
  const [kind, setKind] = useState<McpAppKind>(startWith);
  const [access, setAccess] = useState<McpAccess>(preferences.mcpCapabilityProfile);
  const [requireToken, setRequireToken] = useState(Boolean(preferences.mcpAccessToken));
  const [tokenLife, setTokenLife] = useState(preferences.mcpAccessTokenTtlMinutes);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<McpServiceResult | null>(null);
  /** An app that connects after this moment is the one being set up. */
  const [waitingSince, setWaitingSince] = useState('');
  const [needsHelp, setNeedsHelp] = useState(false);
  const [replace, setReplace] = useState(false);
  const [accessChanged, setAccessChanged] = useState(false);
  const [now, setNow] = useState(Date.now);

  const appName = kind === 'other' ? 'the app' : APPS[kind].name;
  const token = preferences.mcpAccessToken;
  const tokenMinutesLeft = token ? ((mcpTokenEndsAt(preferences) || 0) - now) / 60_000 : null;
  const tokenExpired = tokenMinutesLeft !== null && tokenMinutesLeft <= 0;
  const connected = waitingSince && !problem ? connections.apps.find(app => app.kind === kind && app.connectedAt >= waitingSince) : undefined;
  const refusal = connections.refusal && connections.refusal.kind === kind && waitingSince && connections.refusal.at >= waitingSince ? connections.refusal : null;
  const waiting = screen === 'connect' && !connected && !problem && !busy;
  const othersConnected = connections.apps.some(app => app.kind !== kind);

  useEffect(() => {
    if (!waiting) return;
    const timer = setTimeout(() => setNeedsHelp(true), HELP_AFTER_MS);
    return () => clearTimeout(timer);
  }, [waiting, waitingSince]);
  useEffect(() => {
    if (screen !== 'connect') return;
    const timer = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(timer);
  }, [screen]);

  const wait = () => {
    setNow(Date.now());
    setWaitingSince(new Date().toISOString());
    setNeedsHelp(false);
  };

  const apply = async (changes: Partial<McpPreferencesShape>, keepConnection = false) => {
    setBusy(true);
    setProblem(null);
    setScreen('connect');
    const result = await onApply(changes);
    setBusy(false);
    if (!result.success) { setProblem(result); return; }
    if (!keepConnection) wait();
  };

  const newToken = () => {
    // Claude Code keeps the old token until its entry is replaced.
    setReplace(true);
    void apply({ mcpAccessToken: generateMcpAccessToken() });
  };

  const saveAccess = () => {
    const makeToken = requireToken && (!token || tokenExpired);
    const tokenChanges = makeToken || Boolean(token) !== requireToken;
    if (connections.apps.some(app => app.kind === kind)) setReplace(true);
    setAccessChanged(Boolean(connected) && access !== preferences.mcpCapabilityProfile);
    void apply({
      mcpAgentAccessEnabled: true,
      mcpCapabilityProfile: access,
      mcpAccessTokenTtlMinutes: tokenLife,
      ...(makeToken ? { mcpAccessToken: generateMcpAccessToken() } : requireToken ? {} : { mcpAccessToken: '' }),
    }, Boolean(connected) && !tokenChanges);
  };

  const address = buildLocalMcpAddress(preferences.mcpBindHost, preferences.mcpPort);
  const portProblem = problem?.listenerStatus?.errorCode === 'EADDRINUSE';
  const command = { address, token, replace, windows: WINDOWS };

  const checks: WizardCheck[] = [];
  if (screen === 'connect' && problem) {
    checks.push(portProblem
      ? { id: 'port', status: 'failed', title: `Another app is using port ${preferences.mcpPort}`, detail: problem.freePort
        ? `Omvra can use port ${problem.freePort} instead. Apps you connected before will need the new address.`
        : 'Omvra found no free port nearby. Close the other app, or choose a port in Settings → Connected apps.' }
      : { id: 'service', status: 'failed', title: 'The connection service did not start', detail: problem.error || 'Try again.' });
  } else if (connected) {
    checks.push(
      { id: 'connected', status: 'passed', title: `${connected.name} connected`, detail: formatLastUsed(connected.connectedAt, now).replace(/^j/, 'J') },
      {
        id: 'access',
        status: 'passed',
        title: `It can ${MCP_ACCESS[preferences.mcpCapabilityProfile].can}`,
        detail: `Access is ${MCP_ACCESS[preferences.mcpCapabilityProfile].name}${preferences.mcpCapabilityProfile === 'read_only' ? ', so it can’t change them' : ''}.${accessChanged ? ' Start a new session in the app to use it.' : ''}`,
        action: <Button type="button" variant="tertiary" onClick={() => setScreen('access')}>Change access</Button>,
      },
    );
  } else if (screen === 'connect' && !busy) {
    if (tokenExpired || refusal?.reason === 'token_expired') {
      checks.push({ id: 'token', status: 'failed', title: 'The access token has expired', detail: 'Make a new one, then run the new command.', action: <Button type="button" variant="tertiary" onClick={newToken}>New token</Button> });
    } else {
      if (tokenMinutesLeft !== null) checks.push({
        id: 'token',
        status: 'attention',
        title: `This token stops working after ${formatMinutes(tokenMinutesLeft)}`,
        detail: 'After that, connect again with a new token.',
        action: <Button type="button" variant="tertiary" onClick={() => setScreen('access')}>Change</Button>,
      });
      if (refusal?.reason === 'unauthorized') checks.push({
        id: 'refused',
        status: 'failed',
        title: `${refusal.name} sent the wrong token`,
        detail: kind === 'other' ? 'Copy the token again and save it in the app.' : kind === 'codex' ? 'Run the command again, then start Codex in the same window.' : 'It still has an older one. Run the command above to replace it.',
        action: kind === 'claude' && !replace ? <Button type="button" variant="tertiary" onClick={() => setReplace(true)}>Replace it</Button> : undefined,
      });
      else if (refusal?.reason === 'access_disabled') checks.push({ id: 'off', status: 'failed', title: 'Connected apps are turned off', detail: `Omvra refused ${refusal.name}. Turn access on, then try again in the app.`, action: <Button type="button" variant="tertiary" onClick={() => void apply({ mcpAgentAccessEnabled: true })}>Turn on</Button> });
      else if (needsHelp) checks.push({
        id: 'waiting',
        status: 'attention',
        title: `${kind === 'other' ? 'The app' : appName} hasn’t connected yet`,
        detail: kind === 'other'
          ? 'Check the address and that the connection type is HTTP, then restart the app.'
          : kind === 'claude' && !replace
            ? 'Check that the command ran without an error, then start a new Claude Code session. If it said that omvra already exists, replace it.'
            : `Check that the command ran without an error, then start a new ${appName} session.`,
        action: kind === 'claude' && !replace ? <Button type="button" variant="tertiary" onClick={() => setReplace(true)}>Replace it</Button> : undefined,
      });
      else checks.push({ id: 'waiting', status: 'waiting', title: `Waiting for ${appName}`, detail: `This updates by itself when ${appName} connects.` });
    }
  } else if (busy) {
    checks.push({ id: 'starting', status: 'waiting', title: 'Getting Omvra ready', detail: 'This takes a moment.' });
  }

  const title = screen === 'app' ? 'Choose the app to connect'
    : screen === 'access' ? 'Choose what apps can do'
      : problem ? 'Omvra can’t accept connections yet'
        : connected ? `${connected.name} is connected`
          : `Connect ${kind === 'other' ? 'another app' : appName}`;

  const button = (variant: 'primary' | 'tertiary', label: string, onClick: () => void, disabled = false) => <Button type="button" variant={variant} onClick={onClick} disabled={disabled}>{label}</Button>;

  return (
    <WizardDialog
      open
      onClose={onClose}
      label="Connect an app"
      steps={['Choose app', 'Access', 'Connect']}
      step={SCREENS.indexOf(screen)}
      title={title}
      back={screen !== 'app' && !(screen === 'connect' && connected) && button('tertiary', 'Back', () => { setProblem(null); setScreen(screen === 'connect' ? 'access' : 'app'); }, busy)}
      actions={screen === 'app' ? <>{button('tertiary', 'Cancel', onClose)}{button('primary', 'Continue', () => setScreen('access'))}</>
        : screen === 'access' ? <>{button('tertiary', 'Cancel', onClose)}{button('primary', 'Continue', saveAccess)}</>
          : problem ? <>
            {button('tertiary', 'Cancel', onClose)}
            {portProblem && problem.freePort
              ? button('primary', `Use port ${problem.freePort}`, () => { setReplace(connections.apps.some(app => app.kind === kind)); void apply({ mcpPort: problem.freePort as number }); })
              : button('primary', 'Try again', () => void apply({}))}
          </>
            : connected ? button('primary', 'Done', onClose)
              : <>{button('tertiary', 'Finish later', onClose, busy)}{needsHelp || refusal ? button('primary', 'Check again', wait) : button('primary', 'Done', onClose, true)}</>}
    >
      <div className="space-y-4">
        {screen === 'app' && <>
          <p className="text-[13px] leading-5 text-[var(--omvra-color-text-body)]">You start this app yourself. Once connected, it can work with your Omvra tasks.</p>
          <fieldset className="space-y-2">
            <legend className="sr-only">App</legend>
            {(Object.keys(APPS) as McpAppKind[]).map(id => (
              <WizardChoice key={id} name="mcp-app" value={id} checked={kind === id} onSelect={() => { setKind(id); setReplace(false); setWaitingSince(''); }} icon={<ProviderIcon provider={id} />} title={APPS[id].name} detail={APPS[id].detail} />
            ))}
          </fieldset>
        </>}

        {screen === 'access' && <>
          <p className="text-[13px] leading-5 text-[var(--omvra-color-text-body)]">This applies to every app you connect. You can change it later in Settings → Connected apps.{preferences.mcpAgentAccessEnabled ? '' : ' Continuing also lets connected apps use this workspace.'}</p>
          <AccessChoices value={access} onChange={setAccess} mark={{ read_only: 'Suggested' }} />
          <div className="space-y-2 px-3.5">
            <div className="flex items-center justify-between gap-4">
              <div className="min-w-0">
                <label htmlFor="mcp-wizard-token" className="block text-[13px] font-medium leading-5 text-[var(--omvra-color-text-body)]">Require an access token</label>
                <p id="mcp-wizard-token-hint" className="text-xs leading-4 text-[var(--omvra-color-text-secondary)]">{requireToken !== Boolean(token) && othersConnected && requireToken
                  ? 'Apps you connected before will need to connect again.'
                  : 'Not needed while only this computer can connect.'}</p>
              </div>
              <Switch id="mcp-wizard-token" checked={requireToken} onCheckedChange={setRequireToken} aria-describedby="mcp-wizard-token-hint" />
            </div>
            {requireToken && <div className="flex items-center justify-between gap-4">
              <label htmlFor="mcp-wizard-token-life" className="text-[13px] leading-5 text-[var(--omvra-color-text-body)]">The token stops working after</label>
              <NativeSelect id="mcp-wizard-token-life" className="w-fit" value={tokenLife} onChange={event => setTokenLife(Number(event.target.value))}>
                {[...new Set([...TOKEN_LIVES, tokenLife])].sort((a, b) => a - b).map(minutes => <option key={minutes} value={minutes}>{formatMinutes(minutes)}</option>)}
              </NativeSelect>
            </div>}
          </div>
        </>}

        {screen === 'connect' && !busy && !problem && !connected && !tokenExpired && (kind === 'other' ? <>
          <p className="text-[13px] leading-5 text-[var(--omvra-color-text-body)]">Add Omvra in the app’s MCP settings, with the connection type HTTP.</p>
          <WizardCopyField label="Name" value={MCP_NAME} />
          <WizardCopyField label="Address" value={address} />
          {token && <WizardCopyField label="Access token (bearer)" value={token} shown="••••••••••••" />}
        </> : <WizardCopyField
          label="Run this once in Terminal"
          copyLabel="Copy command"
          value={buildConnectCommand({ ...command, kind })}
          shown={buildShownCommand({ ...command, kind })}
          hint={`${token ? 'Copying includes the full token. ' : ''}${token && kind === 'codex' ? 'Then start Codex in the same Terminal window, because it reads the token there.' : `Then start a new ${appName} session.`}`}
        />)}

        {checks.length > 0 && screen === 'connect' && <WizardCheckList checks={checks} />}
        {screen === 'connect' && connected && <p className="text-[13px] leading-5 text-[var(--omvra-color-text-body)]">Try asking {connected.kind === 'other' ? 'it' : connected.name}: “What is open on my Omvra board?”</p>}
      </div>
    </WizardDialog>
  );
}

/** Changes the access of every connected app at once. */
export function McpAccessDialog({ onApply, onClose }: { onApply: ApplyMcpSettings; onClose: () => void }) {
  const { preferences } = useWorkspaceStore();
  const [access, setAccess] = useState<McpAccess>(preferences.mcpCapabilityProfile);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const save = async () => {
    setBusy(true);
    const result = await onApply({ mcpCapabilityProfile: access });
    setBusy(false);
    if (result.success) onClose();
    else setError(result.error || 'Omvra couldn’t save the change. Try again.');
  };

  return (
    <WizardDialog
      open
      onClose={onClose}
      label="Task access"
      steps={['Access']}
      step={0}
      title="Choose what apps can do"
      actions={<>
        <Button type="button" variant="tertiary" onClick={onClose}>Cancel</Button>
        <Button type="button" variant="primary" disabled={busy || access === preferences.mcpCapabilityProfile} onClick={() => void save()}>Save access</Button>
      </>}
    >
      <div className="space-y-4">
        <p className="text-[13px] leading-5 text-[var(--omvra-color-text-body)]">This applies to every app connected to Omvra, right away.</p>
        <AccessChoices value={access} onChange={setAccess} mark={{ [preferences.mcpCapabilityProfile]: 'Now' }} />
        <p className="text-xs leading-4 text-[var(--omvra-color-text-secondary)]">An app that is already open may need a new session to see what it can do.</p>
        {error && <p className="omvra-notice omvra-notice--sm omvra-tone-danger" role="alert">{error}</p>}
      </div>
    </WizardDialog>
  );
}
