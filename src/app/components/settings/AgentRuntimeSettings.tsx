import { Textarea } from '../ui/textarea';
import { NativeSelect } from '../ui/native-select';
import { Button } from '../ui/button';
import { toast } from 'sonner';
import { useEffect, useRef, useState } from 'react';
import { Bot, MoreHorizontal, Plus } from 'lucide-react';
import type { Task, TimelineSwimlane } from '../../types';
import { Input } from '../ui/input';
import { Label } from '../ui/label';
import { Switch } from '../ui/switch';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '../ui/dropdown-menu';
import { DeleteConfirmDialog } from '../dialogs/DeleteConfirmDialog';
import { AgentSetupWizard } from '../AgentSetupWizard';
import { ProviderIcon, agentProviderOf } from '../icons/ProviderIcons';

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

export function AgentRuntimeSettings({ projects, tasks }: { projects: TimelineSwimlane[]; tasks: Task[] }) {
  const [state, setState] = useState<AgentRuntimeState | null>(null);
  const [draft, setDraft] = useState<AgentRuntimeProfile>(EMPTY_PROFILE);
  const [fixedArgsText, setFixedArgsText] = useState('');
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
  const advanced = useRef<HTMLDetailsElement>(null);
  const nameField = useRef<HTMLInputElement>(null);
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
  const draftObservation = draft.id ? state?.observations[draft.id] : undefined;
  const selectedTask = tasks.find(task => task.id === selectedTaskId);
  const resolved = (() => {
    if (!state) return null;
    const profileId = executionProfileId
      || (selectedProjectId ? state.defaults.projectProfileIds[selectedProjectId] : '')
      || state.defaults.globalProfileId;
    return profileId ? profiles.find(profile => profile.id === profileId) || null : null;
  })();

  const saveProfile = async () => {
    if (!runtimeBridge) return toast.error('Agent runtime profiles can be saved in the Omvra desktop app.');
    setBusy(true);
    const id = draft.id || (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `runtime-${Date.now()}`);
    const result = await runtimeBridge.saveProfile({
      ...draft,
      id,
      fixedArgs: fixedArgsText.split('\n').map(value => value.trim()).filter(Boolean),
      executablePath: draft.executablePath?.trim() || undefined,
      externalUrlScheme: draft.externalUrlScheme?.trim() || undefined,
      modelPreference: draft.modelPreference?.trim() || undefined,
    });
    setBusy(false);
    if (!result.ok) return toast.error(result.error || 'Unable to save runtime profile.');
    setDraft(EMPTY_PROFILE);
    setFixedArgsText('');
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

  const editProfile = (profile: AgentRuntimeProfile) => {
    setDraft(profile);
    setFixedArgsText(profile.fixedArgs.join('\n'));
    if (advanced.current) advanced.current.open = true;
    // The menu gives focus back to its button first.
    setTimeout(() => { nameField.current?.scrollIntoView({ block: 'center' }); nameField.current?.focus(); }, 50);
  };

  const removeProfile = async () => {
    if (!removing || !runtimeBridge) return;
    const result = await runtimeBridge.deleteProfile(removing.id);
    setRemoving(null);
    if (!result.ok) return toast.error(result.error || 'The connection could not be removed.');
    if (draft.id === removing.id) { setDraft(EMPTY_PROFILE); setFixedArgsText(''); }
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

  return (
    <div className="space-y-8">
      {!runtimeBridge && <p className="text-xs text-[var(--omvra-color-text-muted)]">Agent runtime execution is available in the Omvra desktop app.</p>}
      <section className="omvra-surface space-y-2 p-4" aria-labelledby="runtime-access-toggle-title">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0 space-y-1">
            <h3 id="runtime-access-toggle-title" className="text-base font-medium text-[light-dark(#5f6068,var(--omvra-color-text-secondary))]">Allow runtime connections</h3>
            <p className="text-xs leading-5 text-[var(--omvra-color-text-muted)]">When off, Omvra cannot start or hand off work to configured runtimes. Connected agent access and ordinary task/Goal behavior remain available.</p>
            <p className="text-xs leading-5 text-[var(--omvra-color-text-muted)]">Profiles contain configuration only, never credentials. Omvra uses the exact resolved profile and does not silently fall back to another runtime.</p>
          </div>
          <Switch checked={acpRuntimeAccessEnabled} disabled={busy} aria-label="Toggle runtime connections" onCheckedChange={toggleAcpRuntimeAccess} />
        </div>
      </section>

      {acpRuntimeAccessEnabled && <>
      <section className="space-y-4" aria-label="Connected agents">
        {state && !profiles.length && <div className="flex flex-col items-center gap-1 rounded-2xl bg-[var(--omvra-color-surface-alternate)] px-4 py-8 text-center">
          <Bot className="mb-2 size-5 text-[var(--omvra-color-text-secondary)]" strokeWidth={1.25} aria-hidden="true" />
          <p className="text-sm font-medium text-[var(--omvra-color-text-body)]">No agent connected</p>
          <p className="text-xs text-[var(--omvra-color-text-secondary)]">Connect one to start tasks from Omvra.</p>
        </div>}
        {profiles.length > 0 && <div className="rounded-2xl bg-[var(--omvra-color-surface-alternate)] p-4">
          <h3 className="text-xs font-medium text-[var(--omvra-color-text-secondary)]">Connected agents</h3>
          <ul className="mt-2 space-y-1">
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
                      <DropdownMenuItem onSelect={() => editProfile(profile)}>Edit</DropdownMenuItem>
                      <DropdownMenuItem variant="destructive" onSelect={() => setRemoving(profile)}>Remove</DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </li>
              );
            })}
          </ul>
        </div>}
        <div className="omvra-surface p-2"><Button type="button" variant={profiles.length ? 'tertiary' : 'primary'} className="w-full" onClick={() => setWizardOpen(true)} disabled={!runtimeBridge || !state}>{profiles.length ? 'Connect another agent' : 'Connect an agent'}</Button></div>
      </section>

      <details ref={advanced} className="space-y-6">
        <summary className="cursor-pointer text-sm font-medium text-[var(--omvra-color-text-secondary)]">Advanced settings</summary>
      <section className="mt-4 space-y-4" aria-labelledby="runtime-profiles-title">
        <h3 id="runtime-profiles-title" className="text-base font-medium text-[light-dark(#5f6068,var(--omvra-color-text-secondary))]">{draft.id ? `Edit ${draft.name || 'connection'}` : 'Set up by hand'}</h3>
        <div className="omvra-surface grid gap-3 p-4 sm:grid-cols-2">
          <label className="space-y-1"><span className="text-xs font-semibold text-[var(--omvra-color-text-secondary)]">Name</span><Input ref={nameField} value={draft.name} onChange={event => setDraft({ ...draft, name: event.target.value })} /></label>
          <label className="space-y-1"><span className="text-xs font-semibold text-[var(--omvra-color-text-secondary)]">Mode</span><NativeSelect value={draft.integrationMode} onChange={event => { const integrationMode = event.target.value as AgentRuntimeProfile['integrationMode']; setDraft({ ...draft, integrationMode, ...(integrationMode === 'codex-app-server-stdio' ? {} : { approvalPolicy: undefined }), ...(integrationMode === 'claude-stream-json-stdio' ? {} : { permissionMode: undefined }) }); }}><option value="codex-app-server-stdio">Codex app-server over stdio</option><option value="claude-stream-json-stdio">Claude stream-json over stdio</option><option value="acp-local-stdio">ACP agent over stdio</option><option value="external-handoff">External handoff</option></NativeSelect></label>
          <label className="space-y-1 sm:col-span-2"><span className="text-xs font-semibold text-[var(--omvra-color-text-secondary)]">Exact executable path</span><Input value={draft.executablePath || ''} placeholder="/absolute/path/to/agent" onChange={event => setDraft({ ...draft, executablePath: event.target.value })} />{draft.integrationMode === 'codex-app-server-stdio' && <span className="block text-xs leading-5 text-[var(--omvra-color-text-muted)]">Select the installed Codex executable. Omvra launches its native app-server protocol automatically; no ACP adapter is required.</span>}{draft.integrationMode === 'claude-stream-json-stdio' && <span className="block text-xs leading-5 text-[var(--omvra-color-text-muted)]">Select the installed Claude executable. Omvra uses Claude's native stream-json protocol; no ACP adapter is required.</span>}{draft.integrationMode === 'acp-local-stdio' && <span className="block text-xs leading-5 text-[var(--omvra-color-text-muted)]">Works with any native ACP executable. Add required launch arguments one per line—for OpenCode, use <code>acp</code>.</span>}</label>
          {draft.integrationMode === 'external-handoff' && <label className="space-y-1 sm:col-span-2"><span className="text-xs font-semibold text-[var(--omvra-color-text-secondary)]">Approved URL scheme (optional)</span><Input value={draft.externalUrlScheme || ''} placeholder="codex" onChange={event => setDraft({ ...draft, externalUrlScheme: event.target.value })} /></label>}
          {draft.integrationMode === 'codex-app-server-stdio' && <label className="space-y-1 sm:col-span-2"><span className="text-xs font-semibold text-[var(--omvra-color-text-secondary)]">Approval prompts</span><NativeSelect value={draft.approvalPolicy || ''} onChange={event => setDraft({ ...draft, approvalPolicy: (event.target.value || undefined) as AgentRuntimeProfile['approvalPolicy'] })}><option value="">Use Codex default</option><option value="on-request">Ask when needed</option><option value="untrusted">Ask for untrusted actions</option><option value="never">Never ask</option></NativeSelect><span className="block text-xs leading-5 text-[var(--omvra-color-text-muted)]">Controls Codex runtime approval prompts for sessions started with this profile. Omvra lifecycle approval gates remain separate.</span>{draft.approvalPolicy === 'never' && <span className="omvra-notice omvra-notice--sm omvra-tone-warning block">Codex will not ask before permitted actions. Sandbox, filesystem, network, and Omvra MCP access restrictions still apply.</span>}</label>}
          {draft.integrationMode === 'claude-stream-json-stdio' && <label className="space-y-1 sm:col-span-2"><span className="text-xs font-semibold text-[var(--omvra-color-text-secondary)]">Claude permission mode</span><NativeSelect value={draft.permissionMode || ''} onChange={event => setDraft({ ...draft, permissionMode: (event.target.value || undefined) as AgentRuntimeProfile['permissionMode'] })}><option value="">Use Claude default</option><option value="default">Default</option><option value="acceptEdits">Accept edits</option><option value="plan">Plan only</option><option value="auto">Auto</option><option value="dontAsk">Don't ask (deny unapproved tools)</option><option value="bypassPermissions">Bypass permissions</option></NativeSelect><span className="block text-xs leading-5 text-[var(--omvra-color-text-muted)]">Uses Claude's native --permission-mode flag. Omvra lifecycle approval gates remain separate.</span>{draft.permissionMode === 'bypassPermissions' && <span className="omvra-notice omvra-notice--sm omvra-tone-danger block">Bypass permissions disables Claude's safety checks. Use only in an isolated workspace.</span>}</label>}
          {draft.integrationMode !== 'external-handoff' && <label className="space-y-1 sm:col-span-2"><span className="text-xs font-semibold text-[var(--omvra-color-text-secondary)]">Preferred model (optional)</span>{draftObservation?.models?.length ? <NativeSelect value={draft.modelPreference || ''} onChange={event => setDraft({ ...draft, modelPreference: event.target.value || undefined })}><option value="">Use runtime default</option>{draftObservation.models.map(model => <option key={model.id} value={model.id}>{model.id}{model.isDefault ? ' (default)' : ''}</option>)}</NativeSelect> : <Input value={draft.modelPreference || ''} placeholder="Test connection to load advertised models" disabled={draft.id !== '' && draft.integrationMode !== 'claude-stream-json-stdio' && draftObservation?.modelSelection !== 'supported'} onChange={event => setDraft({ ...draft, modelPreference: event.target.value })} />}<span className="block text-xs leading-5 text-[var(--omvra-color-text-muted)]">{draftObservation?.modelSelection === 'unsupported' ? 'This runtime does not advertise model selection.' : draftObservation?.models?.length ? 'Choose one of the models advertised by this runtime.' : 'Test the connection to load advertised models. Claude uses its native --model option when configured.'} A missing model blocks the session instead of silently switching models.</span></label>}
          <label className="space-y-1 sm:col-span-2"><span className="text-xs font-semibold text-[var(--omvra-color-text-secondary)]">Fixed arguments (one per line)</span><Textarea className="min-h-20" value={fixedArgsText} onChange={event => setFixedArgsText(event.target.value)} /></label>
          <div className="flex items-center justify-between sm:col-span-2"><Label>Enabled</Label><Switch checked={draft.enabled} onCheckedChange={enabled => setDraft({ ...draft, enabled })} /></div>
          <Button variant="primary" className="sm:col-span-2" type="button" onClick={() => void saveProfile()} disabled={busy || !draft.name.trim()}><Plus className="size-4" />{draft.id ? 'Update profile' : 'Add profile'}</Button>
        </div>
      </section>

      <section className="space-y-4 border-t border-[light-dark(#ececf0,var(--omvra-color-border-default))] pt-6" aria-labelledby="runtime-defaults-title">
        <h3 id="runtime-defaults-title" className="text-base font-medium text-[light-dark(#5f6068,var(--omvra-color-text-secondary))]">Defaults and resolution</h3>
        <label className="block space-y-1"><span className="text-xs font-semibold text-[var(--omvra-color-text-secondary)]">Global default</span><NativeSelect value={state?.defaults.globalProfileId || ''} onChange={event => void saveDefault('global', event.target.value)}><option value="">Not configured</option>{profiles.map(profile => <option key={profile.id} value={profile.id}>{profile.name}</option>)}</NativeSelect></label>
        <div className="space-y-2">
          <Label htmlFor="global-runtime-workspace">Global working location</Label>
          <div className="flex gap-2">
            <Input id="global-runtime-workspace" value={globalWorkspacePath} placeholder="/absolute/path/to/shared-workspace" onChange={event => setGlobalWorkspacePath(event.target.value)} className="min-w-0 flex-1" />
            <Button variant="tertiary" type="button" onClick={() => void saveGlobalWorkspacePath()} disabled={busy}>Save location</Button>
          </div>
          <p className="text-xs leading-5 text-[var(--omvra-color-text-muted)]">Fallback for tasks in any project that have no task or project folder. This does not filter project lists. Leave empty to require a folder on the task or its project.</p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="space-y-1"><span className="text-xs font-semibold text-[var(--omvra-color-text-secondary)]">Project</span><NativeSelect value={selectedProjectId} onChange={event => setSelectedProjectId(event.target.value)}><option value="">No project</option>{projects.map(project => <option key={project.id} value={project.id}>{project.name}</option>)}</NativeSelect></label>
          <label className="space-y-1"><span className="text-xs font-semibold text-[var(--omvra-color-text-secondary)]">Project default</span><NativeSelect disabled={!selectedProjectId} value={selectedProjectId ? state?.defaults.projectProfileIds[selectedProjectId] || '' : ''} onChange={event => void saveDefault('project', event.target.value)}><option value="">Use global default</option>{profiles.map(profile => <option key={profile.id} value={profile.id}>{profile.name}</option>)}</NativeSelect></label>
          <label className="space-y-1 sm:col-span-2"><span className="text-xs font-semibold text-[var(--omvra-color-text-secondary)]">Execution override</span><NativeSelect value={executionProfileId} onChange={event => setExecutionProfileId(event.target.value)}><option value="">Use configured default</option>{profiles.map(profile => <option key={profile.id} value={profile.id}>{profile.name}</option>)}</NativeSelect></label>
        </div>
        <div className="rounded-xl bg-[light-dark(#f8f8fa,var(--omvra-color-surface-subtle))] p-3 text-sm text-[light-dark(#5f6068,var(--omvra-color-text-secondary))]">Resolved runtime: <strong>{resolved?.name || 'Missing'}</strong>{resolved && !resolved.enabled ? ' (disabled)' : ''}</div>
      </section>

      <section className="space-y-4 border-t border-[light-dark(#ececf0,var(--omvra-color-border-default))] pt-6" aria-labelledby="runtime-actions-title">
        <h3 id="runtime-actions-title" className="text-base font-medium text-[light-dark(#5f6068,var(--omvra-color-text-secondary))]">Connection and handoff</h3>
        <label className="block space-y-1"><span className="text-xs font-semibold text-[var(--omvra-color-text-secondary)]">Project/repository folder</span><Input value={workspacePath} placeholder="/absolute/path/to/project" onChange={event => setWorkspacePath(event.target.value)} /><span className="block text-xs leading-5 text-[var(--omvra-color-text-muted)]">Local folder used as the agent runtime's working directory.</span></label>
        {!resolved ? (
          <p className="omvra-notice omvra-notice--sm omvra-tone-warning">Configure an enabled runtime before testing or handing off.</p>
        ) : resolved.integrationMode !== 'external-handoff' ? (
          <Button variant="tertiary" type="button" onClick={() => void testResolvedConnection()} disabled={busy || !workspacePath.trim()}>Test connection</Button>
        ) : (
          <div className="space-y-3">
            <label className="block space-y-1"><span className="text-xs font-semibold text-[var(--omvra-color-text-secondary)]">Task</span><NativeSelect value={selectedTaskId} onChange={event => {
              const task = tasks.find(item => item.id === event.target.value);
              setSelectedTaskId(event.target.value);
              setContextReference(task ? `omvra://task/${task.id}` : '');
              setPrompt(task ? `Continue work on task: ${task.title}` : '');
            }}><option value="">Select task</option>{tasks.map(task => <option key={task.id} value={task.id}>{task.title}</option>)}</NativeSelect></label>
            <label className="block space-y-1"><span className="text-xs font-semibold text-[var(--omvra-color-text-secondary)]">Context reference</span><Input value={contextReference} onChange={event => setContextReference(event.target.value)} /></label>
            <label className="block space-y-1"><span className="text-xs font-semibold text-[var(--omvra-color-text-secondary)]">Bounded prompt</span><Textarea className="min-h-20" maxLength={4000} value={prompt} onChange={event => setPrompt(event.target.value)} /></label>
            <Button variant="primary" type="button" onClick={() => void openExternal()} disabled={busy || !workspacePath.trim() || !selectedTask || !contextReference.trim() || !prompt.trim()}>Open externally</Button>
          </div>
        )}
      </section>
      </details>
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
    </div>
  );
}
