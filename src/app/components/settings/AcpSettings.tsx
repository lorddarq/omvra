import { Textarea } from '../ui/textarea';
import { NativeSelect } from '../ui/native-select';
import { Button } from '../ui/button';
import { toast } from 'sonner';
import { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { Bot, MoreHorizontal } from 'lucide-react';
import type { Task, TimelineSwimlane } from '../../types';
import { Input } from '../ui/input';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '../ui/dropdown-menu';
import { DeleteConfirmDialog } from '../dialogs/DeleteConfirmDialog';
import { AgentSetupWizard } from '../AgentSetupWizard';
import { ProviderIcon, agentProviderOf } from '../icons/ProviderIcons';
import { SettingsCard, SettingsEmpty, SettingsField, SettingsPage, SettingsSwitch } from './SettingsLayout';

const EMPTY_PROFILE: AgentRuntimeProfile = {
  schemaVersion: 1,
  id: '',
  name: '',
  integrationMode: 'acp-local-stdio',
  executablePath: '',
  fixedArgs: [],
  enabled: true,
};

function connectionStatus(profile: AgentRuntimeProfile, observation?: AgentRuntimeObservation) {
  if (!profile.enabled) return { label: 'Off', tone: 'neutral' };
  if (profile.integrationMode === 'external-handoff') return { label: 'Opens outside Omvra', tone: 'neutral' };
  if (!observation) return { label: 'Not checked', tone: 'neutral' };
  if (observation.state === 'ready') return { label: 'Ready', tone: 'positive' };
  if (observation.state === 'signed-out') return { label: 'Sign-in needed', tone: 'warning' };
  return { label: 'Not working', tone: 'danger' };
}

export function AcpSettings({ projects, tasks }: { projects: TimelineSwimlane[]; tasks: Task[] }) {
  const [state, setState] = useState<AgentRuntimeState | null>(null);
  const [draft, setDraft] = useState<AgentRuntimeProfile | null>(null);
  const [selectedProjectId, setSelectedProjectId] = useState('');
  const [executionProfileId, setExecutionProfileId] = useState('');
  const [globalWorkspacePath, setGlobalWorkspacePath] = useState('');
  const [workspacePath, setWorkspacePath] = useState('');
  const [selectedTaskId, setSelectedTaskId] = useState('');
  const [contextReference, setContextReference] = useState('');
  const [prompt, setPrompt] = useState('');
  const [busy, setBusy] = useState(false);
  const [wizardOpen, setWizardOpen] = useState(false);
  const [removing, setRemoving] = useState<AgentRuntimeProfile | null>(null);
  const connectButton = useRef<HTMLButtonElement>(null);
  const runtimeBridge = window.electron?.agentRuntime;

  const load = async () => {
    if (!runtimeBridge) {
      setState({ schemaVersion: 1, profiles: [], defaults: { acpRuntimeAccessEnabled: true, globalProfileId: null, globalWorkspacePath: null, projectProfileIds: {} }, observations: {} });
      return;
    }
    const result = await runtimeBridge.getState();
    if (result.ok && result.value) {
      setState(result.value);
      setGlobalWorkspacePath(result.value.defaults.globalWorkspacePath || '');
    }
    else toast.error(result.error || 'Unable to load runtime profiles.');
  };

  useEffect(() => { void load(); }, []);

  const profiles = state?.profiles || [];
  const acpRuntimeAccessEnabled = state?.defaults.acpRuntimeAccessEnabled !== false;
  const selectedTask = tasks.find(task => task.id === selectedTaskId);
  const resolved = (() => {
    if (!state) return null;
    const profileId = executionProfileId
      || (selectedProjectId ? state.defaults.projectProfileIds[selectedProjectId] : '')
      || state.defaults.globalProfileId;
    return profileId ? profiles.find(profile => profile.id === profileId) || null : null;
  })();

  const closeDraft = () => {
    // The list has to be on screen before its button can take focus.
    flushSync(() => setDraft(null));
    connectButton.current?.focus();
  };

  const saveProfile = async (profile: AgentRuntimeProfile) => {
    if (!runtimeBridge) return toast.error('Agent runtime profiles can be saved in the Omvra desktop app.');
    setBusy(true);
    const result = await runtimeBridge.saveProfile({ ...profile, id: profile.id || crypto.randomUUID() });
    setBusy(false);
    if (!result.ok) return toast.error(result.error || 'Unable to save runtime profile.');
    closeDraft();
    toast.success('Runtime profile saved.');
    await load();
  };

  const saveDefault = async (scope: 'global' | 'project', profileId: string) => {
    if (!state || !runtimeBridge) return toast.error('Runtime defaults can be saved in the Omvra desktop app.');
    const defaults = {
      ...state.defaults,
      globalProfileId: scope === 'global' ? (profileId || null) : state.defaults.globalProfileId,
      projectProfileIds: scope === 'project' && selectedProjectId
        ? { ...state.defaults.projectProfileIds, [selectedProjectId]: profileId }
        : state.defaults.projectProfileIds,
    };
    if (scope === 'project' && selectedProjectId && !profileId) delete defaults.projectProfileIds[selectedProjectId];
    const result = await runtimeBridge.saveDefaults(defaults);
    if (!result.ok) return toast.error(result.error || 'Unable to save runtime defaults.');
    toast.success('Runtime default saved.');
    await load();
  };

  const saveGlobalWorkspacePath = async () => {
    if (!state || !runtimeBridge) return toast.error('Runtime defaults can be saved in the Omvra desktop app.');
    setBusy(true);
    const result = await runtimeBridge.saveDefaults({
      ...state.defaults,
      globalWorkspacePath: globalWorkspacePath.trim() || null,
    });
    setBusy(false);
    if (!result.ok) return toast.error(result.error || 'Unable to save the global working location.');
    toast.success(globalWorkspacePath.trim() ? 'Global working location saved.' : 'Global working location cleared. Tasks now need a folder of their own or on their project.');
    await load();
  };

  const toggleAcpRuntimeAccess = async (enabled: boolean) => {
    if (!state || !runtimeBridge) return toast.error('ACP runtime access can be changed in the Omvra desktop app.');
    setBusy(true);
    const result = await runtimeBridge.saveDefaults({ ...state.defaults, acpRuntimeAccessEnabled: enabled });
    setBusy(false);
    if (!result.ok) return toast.error(result.error || 'Unable to change ACP runtime access.');
    toast.success(enabled ? 'ACP enabled.' : 'ACP disabled; MCP access remains available.');
    await load();
  };

  const checkProfile = async (profile: AgentRuntimeProfile) => {
    if (!runtimeBridge) return;
    setBusy(true);
    const result = await runtimeBridge.setup.check({ profile, workspacePath: state?.defaults.globalWorkspacePath || '' });
    const stopped = result.value?.checks.find(item => item.status === 'failed' || item.status === 'attention');
    setBusy(false);
    if (result.ok && result.value?.ok) toast.success(`${profile.name} is ready`);
    else toast.error(stopped?.title || `${profile.name} could not be checked`, { description: stopped?.detail || result.error });
    await load();
  };

  const removeProfile = async () => {
    if (!removing || !runtimeBridge) return;
    const result = await runtimeBridge.deleteProfile(removing.id);
    setRemoving(null);
    if (!result.ok) return toast.error(result.error || 'The connection could not be removed.');
    toast.success(`${removing.name} removed`);
    await load();
  };

  const testResolvedConnection = async () => {
    if (!runtimeBridge) return toast.error('Connection testing requires the Omvra desktop app.');
    setBusy(true);
    const result = await runtimeBridge.testConnection({
      workspacePath,
      projectId: selectedProjectId || undefined,
      executionProfileId: executionProfileId || undefined,
    });
    setBusy(false);
    (result.ok ? toast.success : toast.error)(result.ok ? `Connection ready: ${result.observation?.implementationName || resolved?.name || 'agent runtime'}.` : result.error || `Connection state: ${result.state}.`);
    await load();
  };

  const openExternal = async () => {
    if (!selectedTask || !runtimeBridge) return toast.error('External handoff requires the Omvra desktop app.');
    setBusy(true);
    const result = await runtimeBridge.openExternal({
      workspacePath,
      taskId: selectedTask.id,
      contextReference,
      prompt,
      projectId: selectedProjectId || undefined,
      executionProfileId: executionProfileId || undefined,
    });
    setBusy(false);
    (result.ok ? toast.success : toast.error)(result.ok ? 'External handoff opened. Omvra recorded intent only; task state was not changed.' : result.error || `Handoff state: ${result.state}.`);
  };

  if (draft) {
    return <RuntimeProfilePage key={draft.id} profile={draft} observation={state?.observations[draft.id]} busy={busy} onSave={profile => void saveProfile(profile)} onCancel={closeDraft} />;
  }

  const profileOptions = profiles.map(profile => <option key={profile.id} value={profile.id}>{profile.name}</option>);
  const isHandoff = resolved?.integrationMode === 'external-handoff';
  return (
    <SettingsPage title="ACP" description="Choose which runtime and folder Omvra uses when work starts.">
      {!runtimeBridge && <p className="omvra-notice omvra-notice--sm omvra-tone-neutral">Agent runtime execution is available in the Omvra desktop app.</p>}
      <SettingsCard tone="plain">
        <SettingsSwitch
          title="Allow runtime connections"
          description="When off, Omvra cannot start or hand off work to configured runtimes. Connected agent access and ordinary task and Goal behavior remain available."
          checked={acpRuntimeAccessEnabled}
          disabled={busy}
          onChange={enabled => void toggleAcpRuntimeAccess(enabled)}
        />
      </SettingsCard>

      {acpRuntimeAccessEnabled && <>
        <SettingsCard title={profiles.length ? 'Connected agents' : undefined} actions={(
          <>
            <Button type="button" variant="tertiary" disabled={!runtimeBridge || !state} onClick={() => setDraft(EMPTY_PROFILE)}>Set up by hand</Button>
            <Button ref={connectButton} type="button" variant={profiles.length ? 'tertiary' : 'primary'} disabled={!runtimeBridge || !state} onClick={() => setWizardOpen(true)}>{profiles.length ? 'Connect another agent' : 'Connect an agent'}</Button>
          </>
        )}>
          {!state ? <p className="omvra-hint" role="status">Looking for connected agents…</p> : profiles.length === 0 ? (
            <SettingsEmpty icon={<Bot strokeWidth={1.25} aria-hidden="true" />} title="No agent connected" description="Connect one to start tasks from Omvra." />
          ) : (
          <ul aria-label="Connected agents">
            {profiles.map(profile => {
              const status = connectionStatus(profile, state?.observations[profile.id]);
              const isDefault = state?.defaults.globalProfileId === profile.id;
              return (
                <li key={profile.id} className="flex items-center gap-3 py-1.5">
                  <ProviderIcon provider={agentProviderOf(profile.integrationMode)} className="size-5 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] font-medium text-[var(--omvra-color-text-body)]">{profile.name}{isDefault && profiles.length > 1 ? <span className="font-normal text-[var(--omvra-color-text-secondary)]"> · Default</span> : null}</p>
                    <p className="truncate text-xs text-[var(--omvra-color-text-secondary)]" title={profile.executablePath}>{profile.executablePath || `${profile.externalUrlScheme}:`}</p>
                  </div>
                  <span className={`omvra-pill omvra-tone-${status.tone}`}>{status.label}</span>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild><Button type="button" variant="ghost" size="icon" aria-label={`${profile.name} actions`} disabled={busy}><MoreHorizontal className="size-4" /></Button></DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      {profile.integrationMode !== 'external-handoff' && <DropdownMenuItem onSelect={() => void checkProfile(profile)}>Check connection</DropdownMenuItem>}
                      {!isDefault && <DropdownMenuItem onSelect={() => void saveDefault('global', profile.id)}>Use by default</DropdownMenuItem>}
                      <DropdownMenuItem onSelect={() => setDraft(profile)}>Edit</DropdownMenuItem>
                      <DropdownMenuItem variant="destructive" onSelect={() => setRemoving(profile)}>Remove</DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </li>
              );
            })}
          </ul>
          )}
        </SettingsCard>

        <SettingsCard title="Defaults and resolution" description="Omvra uses exactly the runtime chosen here and never switches to another one by itself.">
          <SettingsField label="Global default" htmlFor="runtime-global-default">
            <NativeSelect id="runtime-global-default" value={state?.defaults.globalProfileId || ''} onChange={event => void saveDefault('global', event.target.value)}><option value="">Not configured</option>{profileOptions}</NativeSelect>
          </SettingsField>
          <SettingsField label="Global working location" htmlFor="global-runtime-workspace" hint="Fallback for tasks in any project that have no task or project folder. Leave empty to require a folder on the task or its project.">
            <div className="settings-line">
              <Input id="global-runtime-workspace" value={globalWorkspacePath} placeholder="/absolute/path/to/shared-workspace" spellCheck={false} onChange={event => setGlobalWorkspacePath(event.target.value)} />
              <Button type="button" variant="tertiary" onClick={() => void saveGlobalWorkspacePath()} disabled={busy}>Save</Button>
            </div>
          </SettingsField>
          <div className="settings-fields">
            <SettingsField label="Project" htmlFor="runtime-project">
              <NativeSelect id="runtime-project" value={selectedProjectId} onChange={event => setSelectedProjectId(event.target.value)}><option value="">No project</option>{projects.map(project => <option key={project.id} value={project.id}>{project.name}</option>)}</NativeSelect>
            </SettingsField>
            <SettingsField label="Project default" htmlFor="runtime-project-default">
              <NativeSelect id="runtime-project-default" disabled={!selectedProjectId} value={selectedProjectId ? state?.defaults.projectProfileIds[selectedProjectId] || '' : ''} onChange={event => void saveDefault('project', event.target.value)}><option value="">Use global default</option>{profileOptions}</NativeSelect>
            </SettingsField>
          </div>
          <SettingsField label="Execution override" htmlFor="runtime-override" hint={<>Resolved runtime: {resolved?.name || 'Missing'}{resolved && !resolved.enabled ? ' (off)' : ''}</>}>
            <NativeSelect id="runtime-override" value={executionProfileId} onChange={event => setExecutionProfileId(event.target.value)}><option value="">Use configured default</option>{profileOptions}</NativeSelect>
          </SettingsField>
        </SettingsCard>

        <SettingsCard title="Connection and handoff" description="Local folder used as the agent runtime’s working directory.">
          <div className="settings-line">
            <Input aria-label="Project or repository folder" value={workspacePath} placeholder="/absolute/path/to/project" spellCheck={false} onChange={event => setWorkspacePath(event.target.value)} />
            {!isHandoff && <Button type="button" variant="tertiary" onClick={() => void testResolvedConnection()} disabled={busy || !resolved || !workspacePath.trim()}>Test connection</Button>}
          </div>
          {!resolved && <p className="omvra-hint">Choose a default runtime before testing or handing off.</p>}
        </SettingsCard>

        {isHandoff && (
          <SettingsCard title="Work to hand off" description="Hand work to an agent that runs outside Omvra." actions={(
            <Button type="button" variant="primary" onClick={() => void openExternal()} disabled={busy || !workspacePath.trim() || !selectedTask || !contextReference.trim() || !prompt.trim()}>Open externally</Button>
          )}>
            <SettingsField label="Task" htmlFor="handoff-task">
              <NativeSelect id="handoff-task" value={selectedTaskId} onChange={event => {
                const task = tasks.find(item => item.id === event.target.value);
                setSelectedTaskId(event.target.value);
                setContextReference(task ? `omvra://task/${task.id}` : '');
                setPrompt(task ? `Continue work on task: ${task.title}` : '');
              }}><option value="">Select task</option>{tasks.map(task => <option key={task.id} value={task.id}>{task.title}</option>)}</NativeSelect>
            </SettingsField>
            <SettingsField label="Context reference" htmlFor="handoff-context"><Input id="handoff-context" value={contextReference} onChange={event => setContextReference(event.target.value)} /></SettingsField>
            <SettingsField label="Bounded prompt" htmlFor="handoff-prompt"><Textarea id="handoff-prompt" className="min-h-20" maxLength={4000} value={prompt} onChange={event => setPrompt(event.target.value)} /></SettingsField>
          </SettingsCard>
        )}
      </>}
      <AgentSetupWizard
        open={wizardOpen}
        defaultFolder={state?.defaults.globalWorkspacePath || ''}
        onClose={() => setWizardOpen(false)}
        onConnected={profile => { setWizardOpen(false); toast.success(`${profile.name} is connected`); void load(); }}
      />
      <DeleteConfirmDialog
        isOpen={Boolean(removing)}
        title={`Remove ${removing?.name || 'connection'}?`}
        description="Omvra forgets this connection and any project that uses it goes back to the default. The app, its sign-in and past work are kept."
        confirmLabel="Remove"
        onOpenChange={open => { if (!open) setRemoving(null); }}
        onCancel={() => setRemoving(null)}
        onConfirm={() => void removeProfile()}
      />
    </SettingsPage>
  );
}

const MODE_HINTS: Partial<Record<AgentRuntimeProfile['integrationMode'], string>> = {
  'codex-app-server-stdio': 'Select the installed Codex executable. Omvra launches its native app-server protocol automatically; no ACP adapter is required.',
  'claude-stream-json-stdio': 'Select the installed Claude executable. Omvra uses Claude’s native stream-json protocol; no ACP adapter is required.',
  'acp-local-stdio': 'Works with any native ACP executable. Add required launch arguments one per line. For OpenCode, use acp.',
};

/** One runtime connection, on a page of its own until it is saved or cancelled. */
function RuntimeProfilePage({ profile, observation, busy, onSave, onCancel }: {
  profile: AgentRuntimeProfile;
  observation?: AgentRuntimeObservation;
  busy: boolean;
  onSave: (profile: AgentRuntimeProfile) => void;
  onCancel: () => void;
}) {
  const [draft, setDraft] = useState(profile);
  const [fixedArgs, setFixedArgs] = useState(profile.fixedArgs.join('\n'));
  const change = (changes: Partial<AgentRuntimeProfile>) => setDraft(current => ({ ...current, ...changes }));
  const mode = draft.integrationMode;
  const models = observation?.models;
  const nameField = useRef<HTMLInputElement>(null);
  // The menu that opened this page gives focus back to its button first.
  useEffect(() => {
    const timer = setTimeout(() => { nameField.current?.closest('.settings-scroll')?.scrollTo(0, 0); nameField.current?.focus(); }, 50);
    return () => clearTimeout(timer);
  }, []);
  const save = () => onSave({
    ...draft,
    name: draft.name.trim(),
    fixedArgs: fixedArgs.split('\n').map(value => value.trim()).filter(Boolean),
    executablePath: draft.executablePath?.trim() || undefined,
    externalUrlScheme: draft.externalUrlScheme?.trim() || undefined,
    modelPreference: draft.modelPreference?.trim() || undefined,
  });

  return (
    <form onSubmit={event => { event.preventDefault(); save(); }}>
      <SettingsPage title={profile.id ? `${profile.name} profile` : 'New profile'} description="Runtime profiles contain configuration only, never credentials.">
        <SettingsCard title="Connection">
          <SettingsField label="Name" htmlFor="profile-name"><Input ref={nameField} id="profile-name" value={draft.name} onChange={event => change({ name: event.target.value })} /></SettingsField>
          <SettingsField label="Mode" htmlFor="profile-mode">
            <NativeSelect id="profile-mode" value={mode} onChange={event => {
              const integrationMode = event.target.value as AgentRuntimeProfile['integrationMode'];
              change({
                integrationMode,
                ...(integrationMode === 'codex-app-server-stdio' ? {} : { approvalPolicy: undefined }),
                ...(integrationMode === 'claude-stream-json-stdio' ? {} : { permissionMode: undefined }),
              });
            }}>
              <option value="codex-app-server-stdio">Codex app-server over stdio</option>
              <option value="claude-stream-json-stdio">Claude stream-json over stdio</option>
              <option value="acp-local-stdio">ACP agent over stdio</option>
              <option value="external-handoff">External handoff</option>
            </NativeSelect>
          </SettingsField>
          <SettingsField label="Exact executable path" htmlFor="profile-path" hint={MODE_HINTS[mode]}><Input id="profile-path" value={draft.executablePath || ''} placeholder="/absolute/path/to/agent" spellCheck={false} onChange={event => change({ executablePath: event.target.value })} /></SettingsField>
          {mode === 'external-handoff' && <SettingsField label="Approved URL scheme (optional)" htmlFor="profile-scheme"><Input id="profile-scheme" value={draft.externalUrlScheme || ''} placeholder="codex" onChange={event => change({ externalUrlScheme: event.target.value })} /></SettingsField>}
        </SettingsCard>

        <SettingsCard title="Session options">
          {mode === 'codex-app-server-stdio' && (
            <SettingsField label="Approval prompts" htmlFor="profile-approval" hint="Controls Codex’s own approval prompts for sessions started with this profile. Omvra lifecycle approval gates remain separate.">
              <NativeSelect id="profile-approval" value={draft.approvalPolicy || ''} onChange={event => change({ approvalPolicy: (event.target.value || undefined) as AgentRuntimeProfile['approvalPolicy'] })}>
                <option value="">Use Codex default</option>
                <option value="on-request">Ask when needed</option>
                <option value="untrusted">Ask for untrusted actions</option>
                <option value="never">Never ask</option>
              </NativeSelect>
            </SettingsField>
          )}
          {draft.approvalPolicy === 'never' && <p className="omvra-notice omvra-notice--sm omvra-tone-warning">Codex will not ask before permitted actions. Sandbox, filesystem, network, and Omvra MCP access restrictions still apply.</p>}
          {mode === 'claude-stream-json-stdio' && (
            <SettingsField label="Claude permission mode" htmlFor="profile-permission" hint="Uses Claude’s native --permission-mode flag. Omvra lifecycle approval gates remain separate.">
              <NativeSelect id="profile-permission" value={draft.permissionMode || ''} onChange={event => change({ permissionMode: (event.target.value || undefined) as AgentRuntimeProfile['permissionMode'] })}>
                <option value="">Use Claude default</option>
                <option value="default">Default</option>
                <option value="acceptEdits">Accept edits</option>
                <option value="plan">Plan only</option>
                <option value="auto">Auto</option>
                <option value="dontAsk">Don’t ask (deny unapproved tools)</option>
                <option value="bypassPermissions">Bypass permissions</option>
              </NativeSelect>
            </SettingsField>
          )}
          {draft.permissionMode === 'bypassPermissions' && <p className="omvra-notice omvra-notice--sm omvra-tone-danger">Bypass permissions disables Claude’s safety checks. Use only in an isolated workspace.</p>}
          {mode !== 'external-handoff' && (
            <SettingsField label="Preferred model (optional)" htmlFor="profile-model" hint={`${observation?.modelSelection === 'unsupported' ? 'This runtime does not advertise model selection.' : models?.length ? 'Choose one of the models advertised by this runtime.' : 'Check the connection to load advertised models. Claude uses its native --model option when configured.'} A missing model blocks the session instead of silently switching models.`}>
              {models?.length ? (
                <NativeSelect id="profile-model" value={draft.modelPreference || ''} onChange={event => change({ modelPreference: event.target.value || undefined })}>
                  <option value="">Use runtime default</option>
                  {models.map(model => <option key={model.id} value={model.id}>{model.id}{model.isDefault ? ' (default)' : ''}</option>)}
                </NativeSelect>
              ) : <Input id="profile-model" value={draft.modelPreference || ''} placeholder="Use runtime default" disabled={draft.id !== '' && mode !== 'claude-stream-json-stdio' && observation?.modelSelection !== 'supported'} onChange={event => change({ modelPreference: event.target.value })} />}
            </SettingsField>
          )}
          <SettingsField label="Fixed arguments (one per line)" htmlFor="profile-args"><Textarea id="profile-args" className="min-h-20" value={fixedArgs} placeholder="Enter fixed arguments…" spellCheck={false} onChange={event => setFixedArgs(event.target.value)} /></SettingsField>
        </SettingsCard>

        <SettingsCard tone="plain" actions={(
          <>
            <Button type="button" variant="tertiary" onClick={onCancel}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={busy || !draft.name.trim()}>Save profile</Button>
          </>
        )}>
          <SettingsSwitch title="Enabled" description="Make this profile available when starting work." checked={draft.enabled} onChange={enabled => change({ enabled })} />
        </SettingsCard>
      </SettingsPage>
    </form>
  );
}
