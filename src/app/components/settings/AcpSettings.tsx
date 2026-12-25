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
import { ModelInput } from '../ModelInput';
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
    else toast.error(result.error || 'Omvra couldn’t load your agent apps.');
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
    if (!runtimeBridge) return toast.error('Open the Omvra desktop app to save this.');
    setBusy(true);
    const result = await runtimeBridge.saveProfile({ ...profile, id: profile.id || crypto.randomUUID() });
    setBusy(false);
    if (!result.ok) return toast.error(result.error || 'Omvra couldn’t save this agent app. Try again.');
    closeDraft();
    toast.success('Agent app saved.');
    await load();
  };

  const saveDefault = async (scope: 'global' | 'project', profileId: string) => {
    if (!state || !runtimeBridge) return toast.error('Open the Omvra desktop app to save this.');
    const defaults = {
      ...state.defaults,
      globalProfileId: scope === 'global' ? (profileId || null) : state.defaults.globalProfileId,
      projectProfileIds: scope === 'project' && selectedProjectId
        ? { ...state.defaults.projectProfileIds, [selectedProjectId]: profileId }
        : state.defaults.projectProfileIds,
    };
    if (scope === 'project' && selectedProjectId && !profileId) delete defaults.projectProfileIds[selectedProjectId];
    const result = await runtimeBridge.saveDefaults(defaults);
    if (!result.ok) return toast.error(result.error || 'Omvra couldn’t save this. Try again.');
    toast.success('Saved.');
    await load();
  };

  const saveGlobalWorkspacePath = async () => {
    if (!state || !runtimeBridge) return toast.error('Open the Omvra desktop app to save this.');
    setBusy(true);
    const result = await runtimeBridge.saveDefaults({
      ...state.defaults,
      globalWorkspacePath: globalWorkspacePath.trim() || null,
    });
    setBusy(false);
    if (!result.ok) return toast.error(result.error || 'Omvra couldn’t save the folder. Try again.');
    toast.success(globalWorkspacePath.trim() ? 'Folder saved.' : 'Folder removed. Tasks now need a folder of their own or on their project.');
    await load();
  };

  const toggleAcpRuntimeAccess = async (enabled: boolean) => {
    if (!state || !runtimeBridge) return toast.error('Open the Omvra desktop app to change this.');
    setBusy(true);
    const result = await runtimeBridge.saveDefaults({ ...state.defaults, acpRuntimeAccessEnabled: enabled });
    setBusy(false);
    if (!result.ok) return toast.error(result.error || 'Omvra couldn’t change this. Try again.');
    toast.success(enabled ? 'Omvra can now start agents.' : 'Omvra no longer starts agents. Connected apps still work.');
    await load();
  };

  const checkProfile = async (profile: AgentRuntimeProfile) => {
    if (!runtimeBridge) return;
    setBusy(true);
    const result = await runtimeBridge.setup.check({ profile, workspacePath: state?.defaults.globalWorkspacePath || '' });
    const stopped = result.value?.checks.find(item => item.status === 'failed' || item.status === 'attention');
    setBusy(false);
    if (result.ok && result.value?.ok) toast.success(`${profile.name} is ready`);
    else toast.error(stopped?.title || `Omvra couldn’t check ${profile.name}`, { description: stopped?.detail || result.error });
    await load();
  };

  const removeProfile = async () => {
    if (!removing || !runtimeBridge) return;
    const result = await runtimeBridge.deleteProfile(removing.id);
    setRemoving(null);
    if (!result.ok) return toast.error(result.error || 'Omvra couldn’t remove this app. Try again.');
    toast.success(`${removing.name} removed`);
    await load();
  };

  const testResolvedConnection = async () => {
    if (!runtimeBridge) return toast.error('Open the Omvra desktop app to test this.');
    setBusy(true);
    const result = await runtimeBridge.testConnection({
      workspacePath,
      projectId: selectedProjectId || undefined,
      executionProfileId: executionProfileId || undefined,
    });
    setBusy(false);
    (result.ok ? toast.success : toast.error)(result.ok ? `Ready: ${result.observation?.implementationName || resolved?.name || 'agent app'}.` : result.error || `Connection state: ${result.state}.`);
    await load();
  };

  const openExternal = async () => {
    if (!selectedTask || !runtimeBridge) return toast.error('Open the Omvra desktop app to do this.');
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
    (result.ok ? toast.success : toast.error)(result.ok ? 'The app was opened. The task itself hasn’t changed.' : result.error || `Result: ${result.state}.`);
  };

  if (draft) {
    return <RuntimeProfilePage key={draft.id} profile={draft} observation={state?.observations[draft.id]} busy={busy} onSave={profile => void saveProfile(profile)} onCancel={closeDraft} />;
  }

  const profileOptions = profiles.map(profile => <option key={profile.id} value={profile.id}>{profile.name}</option>);
  const isHandoff = resolved?.integrationMode === 'external-handoff';
  return (
    <SettingsPage title="Agent apps" description="The AI apps Omvra starts on this computer when you choose Start work, like Claude Code or Codex.">
      {!runtimeBridge && <p className="omvra-notice omvra-notice--sm omvra-tone-neutral">Open the Omvra desktop app to start agents.</p>}
      <SettingsCard tone="plain">
        <SettingsSwitch
          title="Let Omvra start agents"
          description="When off, you can’t start agents from a task. Everything else keeps working, including connected apps."
          checked={acpRuntimeAccessEnabled}
          disabled={busy}
          onChange={enabled => void toggleAcpRuntimeAccess(enabled)}
        />
      </SettingsCard>

      {acpRuntimeAccessEnabled && <>
        <SettingsCard title={profiles.length ? 'Your agent apps' : undefined} actions={(
          <>
            <Button type="button" variant="tertiary" disabled={!runtimeBridge || !state} onClick={() => setDraft(EMPTY_PROFILE)}>Set up by hand</Button>
            <Button ref={connectButton} type="button" variant={profiles.length ? 'tertiary' : 'primary'} disabled={!runtimeBridge || !state} onClick={() => setWizardOpen(true)}>{profiles.length ? 'Add another agent app' : 'Add an agent app'}</Button>
          </>
        )}>
          {!state ? <p className="omvra-hint" role="status">Looking for your agent apps…</p> : profiles.length === 0 ? (
            <SettingsEmpty icon={<Bot strokeWidth={1.25} aria-hidden="true" />} title="No agent app yet" description="Add one to start tasks from Omvra." />
          ) : (
          <ul aria-label="Your agent apps">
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

        <SettingsCard title="What Omvra uses" description="Omvra only uses the app you choose here. It never switches to another one by itself.">
          <SettingsField label="Usual agent app" htmlFor="runtime-global-default">
            <NativeSelect id="runtime-global-default" value={state?.defaults.globalProfileId || ''} onChange={event => void saveDefault('global', event.target.value)}><option value="">None chosen</option>{profileOptions}</NativeSelect>
          </SettingsField>
          <SettingsField label="Shared folder" htmlFor="global-runtime-workspace" hint="Agents work here when a task and its project have no folder of their own. Leave it empty to always ask for one.">
            <div className="settings-line">
              <Input id="global-runtime-workspace" value={globalWorkspacePath} placeholder="/Users/you/Documents/Agent work" spellCheck={false} onChange={event => setGlobalWorkspacePath(event.target.value)} />
              <Button type="button" variant="tertiary" onClick={() => void saveGlobalWorkspacePath()} disabled={busy}>Save</Button>
            </div>
          </SettingsField>
          <div className="settings-fields">
            <SettingsField label="Project" htmlFor="runtime-project">
              <NativeSelect id="runtime-project" value={selectedProjectId} onChange={event => setSelectedProjectId(event.target.value)}><option value="">No project</option>{projects.map(project => <option key={project.id} value={project.id}>{project.name}</option>)}</NativeSelect>
            </SettingsField>
            <SettingsField label="Agent app for this project" htmlFor="runtime-project-default">
              <NativeSelect id="runtime-project-default" disabled={!selectedProjectId} value={selectedProjectId ? state?.defaults.projectProfileIds[selectedProjectId] || '' : ''} onChange={event => void saveDefault('project', event.target.value)}><option value="">Use the usual one</option>{profileOptions}</NativeSelect>
            </SettingsField>
          </div>
          <SettingsField label="Agent app to test" htmlFor="runtime-override" hint={<>Omvra will use: {resolved?.name || 'none chosen'}{resolved && !resolved.enabled ? ' (off)' : ''}</>}>
            <NativeSelect id="runtime-override" value={executionProfileId} onChange={event => setExecutionProfileId(event.target.value)}><option value="">Use the one set above</option>{profileOptions}</NativeSelect>
          </SettingsField>
        </SettingsCard>

        <SettingsCard title="Test an agent app" description="Choose a folder and check that the app can start in it.">
          <div className="settings-line">
            <Input aria-label="Folder to test in" value={workspacePath} placeholder="/Users/you/Projects/website" spellCheck={false} onChange={event => setWorkspacePath(event.target.value)} />
            {!isHandoff && <Button type="button" variant="tertiary" onClick={() => void testResolvedConnection()} disabled={busy || !resolved || !workspacePath.trim()}>Test connection</Button>}
          </div>
          {!resolved && <p className="omvra-hint">Choose your usual agent app first.</p>}
        </SettingsCard>

        {isHandoff && (
          <SettingsCard title="Hand over a task" description="Open a task in an agent app that runs outside Omvra." actions={(
            <Button type="button" variant="primary" onClick={() => void openExternal()} disabled={busy || !workspacePath.trim() || !selectedTask || !contextReference.trim() || !prompt.trim()}>Open in the app</Button>
          )}>
            <SettingsField label="Task" htmlFor="handoff-task">
              <NativeSelect id="handoff-task" value={selectedTaskId} onChange={event => {
                const task = tasks.find(item => item.id === event.target.value);
                setSelectedTaskId(event.target.value);
                setContextReference(task ? `omvra://task/${task.id}` : '');
                setPrompt(task ? `Continue work on task: ${task.title}` : '');
              }}><option value="">Select task</option>{tasks.map(task => <option key={task.id} value={task.id}>{task.title}</option>)}</NativeSelect>
            </SettingsField>
            <SettingsField label="Link to the task" htmlFor="handoff-context"><Input id="handoff-context" value={contextReference} onChange={event => setContextReference(event.target.value)} /></SettingsField>
            <SettingsField label="Message to the agent" htmlFor="handoff-prompt"><Textarea id="handoff-prompt" className="min-h-20" maxLength={4000} value={prompt} onChange={event => setPrompt(event.target.value)} /></SettingsField>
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
        description="Omvra forgets this app, and projects that use it go back to the usual one. The app, its sign-in and past work are kept."
        confirmLabel="Remove"
        onOpenChange={open => { if (!open) setRemoving(null); }}
        onCancel={() => setRemoving(null)}
        onConfirm={() => void removeProfile()}
      />
    </SettingsPage>
  );
}

const MODE_HINTS: Partial<Record<AgentRuntimeProfile['integrationMode'], string>> = {
  'codex-app-server-stdio': 'Where the Codex app’s command is on this computer. Omvra handles the rest.',
  'claude-stream-json-stdio': 'Where the Claude Code command is on this computer. Omvra handles the rest.',
  'acp-local-stdio': 'Works with any app that supports ACP (Agent Client Protocol). If it needs extra start options, add them below. For OpenCode, add acp.',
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
      <SettingsPage title={profile.id ? profile.name : 'New agent app'} description="Omvra never stores your sign-in here. You sign in to the app itself.">
        <SettingsCard title="Connection">
          <SettingsField label="Name" htmlFor="profile-name"><Input ref={nameField} id="profile-name" value={draft.name} onChange={event => change({ name: event.target.value })} /></SettingsField>
          <SettingsField label="Kind of app" htmlFor="profile-mode">
            <NativeSelect id="profile-mode" value={mode} onChange={event => {
              const integrationMode = event.target.value as AgentRuntimeProfile['integrationMode'];
              change({
                integrationMode,
                ...(integrationMode === 'codex-app-server-stdio' ? {} : { approvalPolicy: undefined }),
                ...(integrationMode === 'claude-stream-json-stdio' ? {} : { permissionMode: undefined }),
              });
            }}>
              <option value="codex-app-server-stdio">Codex</option>
              <option value="claude-stream-json-stdio">Claude Code</option>
              <option value="acp-local-stdio">Another app (ACP)</option>
              <option value="external-handoff">An app that opens outside Omvra</option>
            </NativeSelect>
          </SettingsField>
          <SettingsField label="App location" htmlFor="profile-path" hint={MODE_HINTS[mode]}><Input id="profile-path" value={draft.executablePath || ''} placeholder="/usr/local/bin/claude" spellCheck={false} onChange={event => change({ executablePath: event.target.value })} /></SettingsField>
          {mode === 'external-handoff' && <SettingsField label="App link name (optional)" htmlFor="profile-scheme"><Input id="profile-scheme" value={draft.externalUrlScheme || ''} placeholder="codex" onChange={event => change({ externalUrlScheme: event.target.value })} /></SettingsField>}
        </SettingsCard>

        <SettingsCard title="How it works">
          {mode === 'codex-app-server-stdio' && (
            <SettingsField label="When Codex asks you" htmlFor="profile-approval" hint="How often Codex asks before it does something. Approvals in Omvra workflows still apply.">
              <NativeSelect id="profile-approval" value={draft.approvalPolicy || ''} onChange={event => change({ approvalPolicy: (event.target.value || undefined) as AgentRuntimeProfile['approvalPolicy'] })}>
                <option value="">Use Codex default</option>
                <option value="on-request">Ask when needed</option>
                <option value="untrusted">Ask for anything not known to be safe</option>
                <option value="never">Never ask</option>
              </NativeSelect>
            </SettingsField>
          )}
          {draft.approvalPolicy === 'never' && <p className="omvra-notice omvra-notice--sm omvra-tone-warning">Codex won’t ask you before it acts. Its own limits on files and internet use, and the access you set in Omvra, still apply.</p>}
          {mode === 'claude-stream-json-stdio' && (
            <SettingsField label="What Claude may do without asking" htmlFor="profile-permission" hint="This is Claude Code’s own permission setting. Approvals in Omvra workflows still apply.">
              <NativeSelect id="profile-permission" value={draft.permissionMode || ''} onChange={event => change({ permissionMode: (event.target.value || undefined) as AgentRuntimeProfile['permissionMode'] })}>
                <option value="">Use Claude default</option>
                <option value="default">Ask when needed</option>
                <option value="acceptEdits">Edit files without asking</option>
                <option value="plan">Plan only</option>
                <option value="auto">Let Claude decide when to ask</option>
                <option value="dontAsk">Never ask, and refuse anything not allowed</option>
                <option value="bypassPermissions">Allow everything</option>
              </NativeSelect>
            </SettingsField>
          )}
          {draft.permissionMode === 'bypassPermissions' && <p className="omvra-notice omvra-notice--sm omvra-tone-danger">Claude won’t ask you about anything, even risky actions. Use this only on a computer or folder you can afford to lose.</p>}
          {mode !== 'external-handoff' && (
            <SettingsField label="Preferred model (optional)" htmlFor="profile-model" hint={`${observation?.modelSelection === 'unsupported' ? 'This app doesn’t let Omvra choose a model.' : mode === 'claude-stream-json-stdio' ? (models?.length ? 'Choose a suggestion, or type another Claude model.' : 'Check the connection to see which models this app offers, or type a Claude model.') : models?.length ? 'Choose one of the models this app offers.' : 'Check the connection to see which models this app offers.'} If the model isn’t available, the agent won’t start. Omvra never switches models without telling you.`}>
              {models?.length && mode !== 'claude-stream-json-stdio' ? (
                <NativeSelect id="profile-model" value={draft.modelPreference || ''} onChange={event => change({ modelPreference: event.target.value || undefined })}>
                  <option value="">Use the app’s usual model</option>
                  {models.map(model => <option key={model.id} value={model.id}>{model.id}{model.isDefault ? ' (default)' : ''}</option>)}
                </NativeSelect>
              ) : <ModelInput id="profile-model" value={draft.modelPreference || ''} provider={mode === 'claude-stream-json-stdio' ? 'claude' : mode === 'codex-app-server-stdio' ? 'codex' : 'acp'} listed={mode === profile.integrationMode ? models : undefined} placeholder="Use the app’s usual model" disabled={draft.id !== '' && mode !== 'claude-stream-json-stdio' && observation?.modelSelection !== 'supported'} onChange={modelPreference => change({ modelPreference })} />}
            </SettingsField>
          )}
          <SettingsField label="Extra start options (one per line)" htmlFor="profile-args"><Textarea id="profile-args" className="min-h-20" value={fixedArgs} placeholder="Only if the app needs them" spellCheck={false} onChange={event => setFixedArgs(event.target.value)} /></SettingsField>
        </SettingsCard>

        <SettingsCard tone="plain" actions={(
          <>
            <Button type="button" variant="tertiary" onClick={onCancel}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={busy || !draft.name.trim()}>Save</Button>
          </>
        )}>
          <SettingsSwitch title="Enabled" description="Offer this app when you start work." checked={draft.enabled} onChange={enabled => change({ enabled })} />
        </SettingsCard>
      </SettingsPage>
    </form>
  );
}
