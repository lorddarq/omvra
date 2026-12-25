import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { useWorkspaceStore } from '../store/workspaceStore';
import { CLAUDE_SHORT_NAMES, type ListedModel } from '../utils/modelNames';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { NativeSelect } from './ui/native-select';
import { DialogHint } from './dialogs/DialogSurface';
import { ProviderIcon } from './icons/ProviderIcons';
import { WizardCheckList, WizardChoice, WizardDialog, type WizardCheck } from './wizard/WizardDialog';

type Choice = 'codex' | 'claude' | 'other';
type Screen = 'choose' | 'setup' | 'check';

const SCREENS: Screen[] = ['choose', 'setup', 'check'];
const AGENTS = {
  codex: { name: 'Codex', maker: 'From OpenAI', mode: 'codex-app-server-stdio' },
  claude: { name: 'Claude Code', maker: 'From Anthropic', mode: 'claude-stream-json-stdio' },
  other: { name: '', maker: 'OpenCode, or any app that supports ACP (Agent Client Protocol)', mode: 'acp-local-stdio' },
} as const;

interface Draft { name: string; location: string; model: string; prompts: string; folder: string; args: string }
const EMPTY_DRAFT: Draft = { name: '', location: '', model: '', prompts: '', folder: '', args: '' };

export interface AgentSetupTask {
  title: string;
  folder: string;
  /** Where the folder comes from. Empty when the task has none yet, so the wizard asks for one. */
  folderSource: string;
}

interface AgentSetupWizardProps {
  open: boolean;
  /** Set when the wizard was opened to start this task. */
  task?: AgentSetupTask;
  /** The folder already used for tasks without their own. */
  defaultFolder?: string;
  onClose: () => void;
  /** Runs once, after the connection is saved. */
  onConnected: (profile: AgentRuntimeProfile) => void;
}

/** Finds an installed agent app, checks it, and saves the connection at the end. Closing it earlier changes nothing. */
export function AgentSetupWizard(props: AgentSetupWizardProps) {
  return props.open ? <OpenWizard {...props} /> : null;
}

function OpenWizard({ task, defaultFolder = '', onClose, onConnected }: AgentSetupWizardProps) {
  const { preferences, setMcpCapabilityProfile } = useWorkspaceStore();
  const [screen, setScreen] = useState<Screen>('choose');
  const [apps, setApps] = useState<AgentSetupApp[] | null>(null);
  const [choice, setChoice] = useState<Choice | null>(null);
  const [draft, setDraft] = useState<Draft>({ ...EMPTY_DRAFT, folder: task?.folder || defaultFolder });
  const [models, setModels] = useState<ListedModel[]>([]);
  const [result, setResult] = useState<AgentSetupResult | null>(null);
  const [checking, setChecking] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [allowChanges, setAllowChanges] = useState(false);
  const [profileId] = useState(() => crypto.randomUUID());
  // A later run, or closing, makes an earlier answer out of date.
  const run = useRef(0);
  useEffect(() => () => { run.current += 1; }, []);
  const setup = window.electron?.agentRuntime?.setup;
  const agentName = draft.name.trim() || 'the agent';
  const listedModels = choice === 'claude' && !models.length ? CLAUDE_SHORT_NAMES : models;
  // A model picked before the app's own list arrived stays chosen.
  const modelOptions = !draft.model || listedModels.some(model => model.id === draft.model) ? listedModels
    : [...listedModels, CLAUDE_SHORT_NAMES.find(model => model.id === draft.model) ?? { id: draft.model }];
  const folderFixed = Boolean(task?.folderSource);
  const change = (values: Partial<Draft>) => setDraft(current => ({ ...current, ...values }));

  const pick = (next: Choice, found = apps) => {
    setChoice(next);
    setModels([]);
    const app = found?.find(item => item.id === (next === 'other' ? 'opencode' : next) && item.found);
    change({
      name: next === 'other' ? app?.name || '' : AGENTS[next].name,
      location: app?.path || '',
      args: next === 'other' && app ? 'acp' : '',
      model: '',
      prompts: next === 'codex' ? 'on-request' : '',
    });
  };

  const look = async () => {
    const current = ++run.current;
    setApps(null);
    const answer = await setup?.findApps();
    if (current !== run.current) return;
    const found = answer?.value || [];
    if (answer && !answer.ok) toast.error('Omvra couldn’t look for agent apps', { description: answer.error });
    setApps(found);
    const first = found.find(item => item.found && item.id !== 'opencode');
    if (first) pick(first.id as Choice, found);
  };
  useEffect(() => { void look(); }, []);

  const buildProfile = (): AgentRuntimeProfile => ({
    schemaVersion: 1,
    id: profileId,
    name: draft.name.trim(),
    integrationMode: AGENTS[choice || 'other'].mode,
    executablePath: draft.location.trim(),
    fixedArgs: choice === 'other' ? draft.args.split(/\s+/).filter(Boolean) : [],
    ...(draft.model ? { modelPreference: draft.model } : {}),
    ...(draft.prompts && choice === 'codex' ? { approvalPolicy: draft.prompts as AgentRuntimeProfile['approvalPolicy'] } : {}),
    ...(draft.prompts && choice === 'claude' ? { permissionMode: draft.prompts as AgentRuntimeProfile['permissionMode'] } : {}),
    enabled: true,
  });
  const payload = () => ({ profile: buildProfile(), workspacePath: draft.folder.trim() });

  const openSetup = async () => {
    setScreen('setup');
    // Codex and Claude Code list their own models, so the list fills in once they answer.
    if (choice === 'other' || models.length || !draft.location) return;
    const current = ++run.current;
    const answer = await setup?.check(payload());
    if (current === run.current) setModels(answer?.value?.observation?.models || []);
  };

  const check = async () => {
    const current = ++run.current;
    setScreen('check');
    setChecking(true);
    setResult(null);
    const answered = (answer?: Awaited<ReturnType<NonNullable<typeof setup>['check']>>) => {
      if (current !== run.current) return false;
      if (answer?.ok && answer.value) { setResult(answer.value); return answer.value.ok; }
      setResult({ ok: false, headline: 'The check could not run', checks: [{ id: 'app', status: 'failed', title: 'Something in the setup doesn’t work', detail: answer?.error || 'Open the Omvra desktop app to check a connection.', fix: 'location' }] });
      return false;
    };
    if (answered(await setup?.check({ ...payload(), stage: 'location' }))) {
      const answer = await setup?.check(payload());
      answered(answer);
      if (current === run.current && answer?.value?.observation?.models?.length) setModels(answer.value.observation.models);
    }
    if (current === run.current) setChecking(false);
  };

  const back = (field?: string) => {
    run.current += 1;
    setChecking(false);
    setScreen(screen === 'check' ? 'setup' : 'choose');
    if (field) requestAnimationFrame(() => document.getElementById(field)?.focus());
  };

  const finish = async () => {
    if (finishing) return;
    setFinishing(true);
    const answer = await setup?.save({ ...payload(), saveFolder: !folderFixed && draft.folder.trim() !== defaultFolder });
    if (!answer?.ok || !answer.value?.saved || !answer.value.profile) {
      setFinishing(false);
      if (answer?.value?.result) setResult(answer.value.result);
      else toast.error('Omvra couldn’t save the connection', { description: answer?.error });
      return;
    }
    if (allowChanges) {
      setMcpCapabilityProfile('task_write');
      // The session reads this setting when it starts, so wait until it is stored.
      for (let attempt = 0; attempt < 20; attempt += 1) {
        const capabilities = await window.electron?.mcp?.getCapabilities();
        if (capabilities?.ok && capabilities.data?.readOnly === false) break;
        await new Promise(resolve => setTimeout(resolve, 100));
      }
    }
    onConnected(answer.value.profile);
  };

  const noneFound = apps !== null && !apps.some(item => item.found && item.id !== 'opencode');
  const setupReady = Boolean(draft.name.trim() && draft.location.trim() && (!task || draft.folder.trim()));
  const readOnly = preferences.mcpCapabilityProfile === 'read_only';
  const checks: WizardCheck[] = (result?.checks || []).map(item => ({
    ...item,
    action: item.fix && !checking ? (
      item.fix === 'folder' && folderFixed ? undefined : <Button type="button" variant="tertiary" onClick={() => back(`agent-setup-${item.fix}`)}>{item.fix === 'location' ? 'Change location' : item.fix === 'folder' ? 'Change folder' : 'Change model'}</Button>
    ) : undefined,
    detail: item.fix === 'folder' && folderFixed ? `${item.detail}. Change it on the task or its project, then check again.` : item.detail,
  }));
  if (result?.ok && !checking && readOnly) checks.push(allowChanges
    ? { id: 'access', status: 'passed', title: `${agentName} will be able to update tasks`, detail: `This is saved when you choose ${task ? 'Start task' : 'Done'}.`, action: <Button type="button" variant="tertiary" onClick={() => setAllowChanges(false)}>Undo</Button> }
    : { id: 'access', status: 'attention', title: `${agentName} can read ${task ? 'this task' : 'tasks'} but not update ${task ? 'it' : 'them'}`, detail: 'Connected apps can only read right now.', action: <Button type="button" variant="tertiary" onClick={() => setAllowChanges(true)}>Allow changes</Button> });

  const titles: Record<Screen, string> = {
    choose: 'Choose an agent',
    setup: choice === 'other' ? 'Set up another agent app' : `Set up ${agentName}`,
    check: checking || !result ? `Checking ${agentName}` : result.headline || `Checking ${agentName}`,
  };
  const finishLabel = task ? 'Start task' : 'Done';
  const cancel = <Button type="button" variant="tertiary" onClick={onClose}>{screen === 'check' && result?.ok && !checking ? 'Not now' : 'Cancel'}</Button>;

  return (
    <WizardDialog
      open
      onClose={onClose}
      label="Connect an agent"
      steps={['Choose agent', 'Set up', 'Check']}
      step={SCREENS.indexOf(screen)}
      title={titles[screen]}
      aside={task && <><p className="text-[var(--omvra-color-text-secondary)]">Task to start</p><p className="line-clamp-2 text-[var(--omvra-color-text-body)]">{task.title}</p></>}
      back={screen === 'choose' ? noneFound && <Button type="button" variant="tertiary" onClick={() => void look()}>Look again</Button> : <Button type="button" variant="tertiary" onClick={() => back()} disabled={finishing}>Back</Button>}
      actions={<>
        {cancel}
        {screen === 'choose' && <Button type="button" variant="primary" disabled={!choice || apps === null} onClick={() => void openSetup()}>Continue</Button>}
        {screen === 'setup' && <Button type="submit" form="agent-setup-form" variant="primary" disabled={!setupReady}>Check connection</Button>}
        {screen === 'check' && (result && !result.ok && !checking
          ? <Button type="button" variant="primary" onClick={() => void check()}>Check again</Button>
          : <Button type="button" variant="primary" disabled={checking || !result?.ok || finishing} onClick={() => void finish()}>{finishLabel}</Button>)}
      </>}
    >
      {screen === 'choose' && <div className="space-y-4">
        <p className="text-[13px] leading-5 text-[var(--omvra-color-text-body)]" role="status">{apps === null
          ? 'Looking for agent apps on this computer…'
          : noneFound
            ? 'No agent app was found on this computer. Install one and look again, or choose yours and enter where it is.'
            : task
              ? 'Omvra starts an agent app on this computer to work on the task. You only set this up once.'
              : 'Omvra starts an agent app on this computer to work on tasks. You can connect more than one.'}</p>
        <fieldset className="space-y-2" disabled={apps === null}>
          <legend className="sr-only">Agent app</legend>
          {(['codex', 'claude', 'other'] as const).map(id => {
            const app = apps?.find(item => item.id === id);
            return <WizardChoice
              key={id}
              name="agent-setup-app"
              value={id}
              checked={choice === id}
              onSelect={() => pick(id)}
              icon={<ProviderIcon provider={id} />}
              title={id === 'other' ? 'Another agent app' : AGENTS[id].name}
              detail={app?.path || AGENTS[id].maker}
              status={app && <span className={`omvra-pill ${app.found ? 'omvra-tone-positive' : 'omvra-tone-neutral'}`}>{app.found ? 'Found' : 'Not found'}</span>}
            />;
          })}
        </fieldset>
      </div>}

      {screen === 'setup' && <form id="agent-setup-form" className="space-y-4" onSubmit={event => { event.preventDefault(); if (setupReady) void check(); }}>
        <p className="text-[13px] leading-5 text-[var(--omvra-color-text-body)]">{choice === 'other'
          ? 'Omvra can start any app that supports ACP (Agent Client Protocol). The app’s own help says if it does.'
          : draft.location || models.length ? 'These are filled in for you. Change anything that looks wrong.' : `Enter where ${agentName} is on this computer.`}</p>
        {choice === 'other' && <div className="space-y-2"><label className="omvra-label block" htmlFor="agent-setup-name">Name</label><Input id="agent-setup-name" value={draft.name} onChange={event => change({ name: event.target.value })} /></div>}
        <div className="space-y-2">
          <label className="omvra-label block" htmlFor="agent-setup-location">App location</label>
          <Input id="agent-setup-location" value={draft.location} spellCheck={false} aria-describedby="agent-setup-location-hint" onChange={event => change({ location: event.target.value })} />
          {(choice === 'other' || !draft.location) && <DialogHint id="agent-setup-location-hint">The full path of the app’s command on this computer. For example, /usr/local/bin/opencode.</DialogHint>}
        </div>
        {choice === 'other' && <div className="space-y-2">
          <label className="omvra-label block" htmlFor="agent-setup-args">Extra start options</label>
          <Input id="agent-setup-args" value={draft.args} spellCheck={false} aria-describedby="agent-setup-args-hint" onChange={event => change({ args: event.target.value })} />
          <DialogHint id="agent-setup-args-hint">OpenCode needs acp here.</DialogHint>
        </div>}
        {choice !== 'other' && <div className="grid grid-cols-2 gap-3">
          <div className="space-y-2">
            <label className="omvra-label block" htmlFor="agent-setup-model">Model</label>
            <NativeSelect id="agent-setup-model" value={draft.model} onChange={event => change({ model: event.target.value })}>
              <option value="">{agentName} default</option>
              {modelOptions.map(model => <option key={model.id} value={model.id}>{model.label || model.id}</option>)}
            </NativeSelect>
          </div>
          <div className="space-y-2">
            <label className="omvra-label block" htmlFor="agent-setup-prompts">When the agent asks you</label>
            <NativeSelect id="agent-setup-prompts" value={draft.prompts} onChange={event => change({ prompts: event.target.value })}>
              {choice === 'codex' ? <>
                <option value="on-request">Ask when needed</option>
                <option value="untrusted">Ask for anything not known to be safe</option>
                <option value="never">Never ask</option>
                <option value="">Codex default</option>
              </> : <>
                <option value="">Claude Code default</option>
                <option value="default">Ask when needed</option>
                <option value="acceptEdits">Allow file edits</option>
                <option value="plan">Plan only</option>
              </>}
            </NativeSelect>
          </div>
        </div>}
        <div className="space-y-2">
          <label className="omvra-label block" htmlFor="agent-setup-folder">Working folder</label>
          <Input id="agent-setup-folder" value={draft.folder} readOnly={folderFixed} spellCheck={false} aria-describedby="agent-setup-folder-hint" onChange={event => change({ folder: event.target.value })} />
          <DialogHint id="agent-setup-folder-hint">{folderFixed
            ? `From ${task?.folderSource}. The agent works in this folder.`
            : task
              ? 'The full path of the folder the agent works in. Omvra also uses it for other tasks without a folder.'
              : 'Used for tasks without a folder of their own or on their project. You can leave this empty.'}</DialogHint>
        </div>
      </form>}

      {screen === 'check' && <>
        <WizardCheckList checks={checks} />
        {result?.error && !checking && <details className="mt-3 text-xs text-[var(--omvra-color-text-secondary)]"><summary className="cursor-pointer">What the app reported</summary><p className="mt-2 whitespace-pre-wrap [overflow-wrap:anywhere]">{result.error}</p></details>}
      </>}
    </WizardDialog>
  );
}
