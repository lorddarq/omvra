import { Button } from './ui/button';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Folder, Play, Server, Minimize2, ShieldCheck, Hourglass } from 'lucide-react';
import { AtomSpinner } from './ui/AtomSpinner';
import { toast } from 'sonner';
import type { Task } from '../types';
import { agentRuntimeTurnState, hasAgentRuntimeTaskStarted, isAgentRuntimeTurnInFlight, projectAgentRuntimeSession, projectDeliveryActivity, type AgentRuntimeTurnProjection } from '../utils/agentRuntimeActivity';
import { primaryDeliveryAttention, type DeliveryControl, type DeliveryOutput } from '../utils/agentRuntimeDelivery.ts';
import {
  agentRuntimeWorkspaceSourceLabel,
  resolveAgentRuntimeWorkspace,
  resolveConfiguredAgentWorkspace,
  type AgentRuntimeWorkspaceResolution,
} from '../utils/agentRuntimeWorkspace';
import {
  ContextMenuItem,
} from './ui/context-menu';
import { getTaskExecutionPresentation, taskNeedsProviderSignIn } from '../utils/taskExecutionPresentation.ts';
import { TaskSessionComposer } from './TaskSessionComposer';
import { RuntimePermissionCard, requestValueKey, type RuntimePermissionField, type RuntimePermissionRequest } from './RuntimePermissionCard';
import { buildPermissionResponse } from './runtimePermissionResponse';
import { ExecutionNotice } from './ExecutionNotice';
import { AgentSetupWizard, type AgentSetupTask } from './AgentSetupWizard';
import { getAttentionState } from '../utils/attention';
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetHeader, SheetTitle } from './ui/sheet';
import { measurePerformanceOperation } from '../services/performanceLogging.ts';

interface RuntimeState {
  profiles?: Array<{ id: string; name: string; integrationMode: string; enabled: boolean }>;
  defaults?: { globalProfileId?: string | null; globalWorkspacePath?: string | null; projectProfileIds?: Record<string, string> };
  observations?: Record<string, { availability?: string; authentication?: string; state?: string; error?: string }>;
}

interface RuntimeResolution {
  ok: boolean;
  state?: string;
  source?: string;
  profile?: { id: string; name: string; integrationMode: string };
  error?: string;
}

const MODEL_SOURCE_LABELS = { task: 'chosen for this task', agent: 'from the agent', connection: 'from the connection' };
// The agent's own model will not be used, so the person decides before anything starts.
const MODEL_FALLBACK_CODES = ['ACP_AGENT_PROVIDER_MISMATCH', 'ACP_PERSONA_MODEL_UNAVAILABLE'];

interface ExecutionPreflight {
  ok?: boolean;
  blockers?: Array<{ code?: string; message: string }>;
  warnings?: Array<{ code?: string; message: string }>;
  model?: { requested?: string | null; effective?: string | null; source?: keyof typeof MODEL_SOURCE_LABELS };
  contractDigest?: string;
  contractSnapshot?: { taskRevision?: number; contributionId?: string | null };
  connection?: { ok?: boolean; error?: string; state?: string };
}

interface SessionBinding {
  id: string;
  state: string;
  revision: number;
  workspacePath?: string;
  latestSummary?: string | null;
  recoveryRequired?: boolean;
  capabilities?: Array<{ id: string; support: string }>;
  scope?: { kind?: string; taskId?: string };
  updatedAt?: string;
  lastObservedAt?: string;
  taskExecution?: { state?: string; batchNumber?: number; reason?: string; updatedAt?: string };
  turn?: AgentRuntimeTurnProjection & { updatedAt?: string };
}

interface SessionFailureEvent {
  failureClass?: string;
}

/** Bounded supervision projection owned by the app-level supervisor. Hidden supervision receives control only. */
export interface TaskSupervisionDelivery {
  bindingId: string | null;
  control: (DeliveryControl & { turnId: string | null }) | null;
  output: (DeliveryOutput & { turnId: string | null }) | null;
}

const requestFieldValue = (request: RuntimePermissionRequest, field: RuntimePermissionField, values: Record<string, unknown>) =>
  values[requestValueKey(request, field.name)] ?? field.defaultValue ?? (field.type === 'boolean' ? false : '');
const requestFieldIsMissing = (request: RuntimePermissionRequest, field: RuntimePermissionField, values: Record<string, unknown>) => {
  if (!field.required) return false;
  const value = requestFieldValue(request, field, values);
  if (field.type === 'boolean') return typeof value !== 'boolean';
  if (field.type === 'number' || field.type === 'integer') return value === '' || !Number.isFinite(Number(value));
  return typeof value !== 'string' || value.trim() === '';
};

interface TaskExecutionActionProps {
  task: Task;
  repositoryFolder?: string;
  trigger?: ReactNode;
  openRequest?: number;
  onOpenRequestHandled?: () => void;
  onVisibilityChange?: (visible: boolean) => void;
  onBindingChange?: (bindingId: string | undefined) => void;
  delivery?: TaskSupervisionDelivery;
  onBlockedByBinding?: (binding: SessionBinding) => void;
  startOnTrigger?: boolean;
  startOnOpenRequest?: boolean;
  onOpen?: () => void;
}

function runtimeLabel(mode?: string) {
  if (mode === 'acp-local-stdio') return 'Native ACP';
  if (mode === 'codex-app-server-stdio') return 'Native Codex app-server';
  if (mode === 'claude-stream-json-stdio') return 'Native Claude stream-json';
  if (mode === 'external-handoff') return 'External handoff';
  return 'Not resolved';
}

function taskStatusLabel(status: Task['status']) {
  if (status === 'in-progress') return 'In progress';
  if (status === 'under-review') return 'Under review';
  if (status === 'done') return 'Done';
  return 'Open';
}

function ExecutionHint({ tone, title, body }: { tone: 'info' | 'warning' | 'danger'; title: string; body: string }) {
  return <ExecutionNotice tone={tone} title={title}>{body}</ExecutionNotice>;
}

export function TaskExecutionAction({ task, repositoryFolder, trigger, openRequest, onOpenRequestHandled, onVisibilityChange, onBindingChange, delivery, onBlockedByBinding, startOnTrigger = false, startOnOpenRequest = true, onOpen }: TaskExecutionActionProps) {
  const [open, setOpen] = useState(false);
  const [startRequested, setStartRequested] = useState(false);
  const [modelDifference, setModelDifference] = useState<{ expected: string; actual: string } | null>(null);
  const [sessionLoaded, setSessionLoaded] = useState(false);
  const [loading, setLoading] = useState(false);
  const [runtimeState, setRuntimeState] = useState<RuntimeState | null>(null);
  const [workspace, setWorkspace] = useState<AgentRuntimeWorkspaceResolution | null>(null);
  const [resolution, setResolution] = useState<RuntimeResolution | null>(null);
  const [preflight, setPreflight] = useState<ExecutionPreflight | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [binding, setBinding] = useState<SessionBinding | null>(null);
  // Only the projection for this task's binding applies; a stale one from a previous request is ignored.
  const deliveryControl = binding && delivery?.bindingId === binding.id ? delivery.control : null;
  const deliveredOutput = deliveryControl ? delivery?.output ?? null : null;
  const deliveryAttention = primaryDeliveryAttention(deliveryControl);
  // A safe failure classification, not an event log; ordinary output never accumulates here.
  const [latestFailureClass, setLatestFailureClass] = useState<string | undefined>();
  const [pendingRequests, setPendingRequests] = useState<RuntimePermissionRequest[]>([]);
  const [requestValues, setRequestValues] = useState<Record<string, unknown>>({});
  const [mcpReadOnly, setMcpReadOnly] = useState<boolean | null>(null);
  const [operationBusy, setOperationBusy] = useState(false);
  const [requestBusy, setRequestBusy] = useState(false);
  const [steerText, setSteerText] = useState('');
  const [showSignInHelp, setShowSignInHelp] = useState(false);
  const [checkingAuthentication, setCheckingAuthentication] = useState(false);
  const [authenticationRechecked, setAuthenticationRechecked] = useState(false);
  const activityRef = useRef<HTMLDivElement>(null);
  const [awayFromLatest, setAwayFromLatest] = useState(false);
  const refreshSequence = useRef(0);
  // Null until it is known if an agent is connected; the panel waits for that so it never flashes behind the wizard.
  const [agentSetup, setAgentSetup] = useState<AgentSetupTask | false | null>(null);
  const [setupsFinished, setSetupsFinished] = useState(0);
  useEffect(() => { if (!open) setAgentSetup(null); }, [open]);
  const taskAlreadyComplete = task.status === 'done';

  const activeContribution = task.collaboration?.contributions?.find(contribution => contribution.state === 'working');
  const startableContribution = task.collaboration?.contributions?.find(contribution =>
    contribution.state === 'pending' || contribution.state === 'revision-requested'
  );
  const terminalBinding = binding?.state === 'closed' || binding?.state === 'failed';
  const activeAttempt = isAgentRuntimeTurnInFlight(binding || undefined) || (Boolean(activeContribution?.latestAttemptId) && (
    !preflight || preflight.blockers?.some(blocker => blocker.code === 'ACP_EXECUTION_ALREADY_ACTIVE') === true
  ));
  const executionContributionId = preflight?.contractSnapshot?.contributionId || startableContribution?.id || activeContribution?.id;
  const resolvedRepositoryFolder = workspace?.workspacePath || '';
  const repositorySource = workspace ? agentRuntimeWorkspaceSourceLabel(workspace.source) : loading ? 'Resolving' : 'Not configured';
  const reportRuntimeError = (operation: string, caught: unknown, fallback: string) => {
    const message = caught instanceof Error ? caught.message : fallback;
    console.error(`[agent-runtime:ui] ${operation}.failed`, { taskId: task.id, bindingId: binding?.id || null, message, error: caught });
    setError(message);
  };

  useEffect(() => {
    onVisibilityChange?.(open && agentSetup === false);
  }, [agentSetup, onVisibilityChange, open]);

  useEffect(() => {
    onBindingChange?.(binding?.id);
  }, [binding?.id, onBindingChange]);
  useEffect(() => () => onBindingChange?.(undefined), [onBindingChange]);

  useEffect(() => {
    if (openRequest) {
      setStartRequested(startOnOpenRequest);
      setOpen(true);
      onOpenRequestHandled?.();
    }
  }, [onOpenRequestHandled, openRequest, startOnOpenRequest]);

  useEffect(() => {
    if (!open) return;
    if (!window.electron?.agentRuntime) { setAgentSetup(false); return; }
    let cancelled = false;
    setLoading(true);
    setError(null);
    setWorkspace(null);
    setResolution(null);
    setPreflight(null);
    void (async () => {
      try {
        if (taskAlreadyComplete) {
          setPreflight({ ok: false, blockers: [{ code: 'TASK_ALREADY_COMPLETE', message: 'This task is already complete. Reopen it or move it back to In progress before starting new work.' }] });
          return;
        }
        const stateResult = await window.electron.agentRuntime.getState();
        if (cancelled) return;
        if (!stateResult.ok || !stateResult.value) throw new Error(stateResult.error || 'Agent connections could not be loaded.');
        const state = stateResult.value as RuntimeState;
        setRuntimeState(state);
        const mcpCapabilities = await window.electron.mcp.getCapabilities();
        if (!cancelled) setMcpReadOnly(mcpCapabilities.ok ? Boolean(mcpCapabilities.data?.readOnly) : null);
        const canonicalWorkspace = await window.electron.agentRuntime.resolveTaskWorkspace(task.id);
        const projectId = task.projectIds?.[0] || task.swimlaneId;
        const resolutionResult = await window.electron.agentRuntime.resolve({ projectId });
        if (startRequested && resolutionResult.value?.state === 'missing') {
          const configured = resolveConfiguredAgentWorkspace(
            task.repositoryFolder,
            canonicalWorkspace.ok ? canonicalWorkspace.value?.repositoryFolder || repositoryFolder : repositoryFolder,
            state.defaults?.globalWorkspacePath,
          );
          const sources: Record<string, string> = { 'task-override': 'the task', 'project-default': 'the task’s project', 'global-default': 'your settings' };
          if (!cancelled) setAgentSetup({ title: task.title, folder: configured?.workspacePath || '', folderSource: configured ? sources[configured.source] : '' });
          return;
        }
        if (!cancelled) setAgentSetup(false);
        const resolvedWorkspace = resolveAgentRuntimeWorkspace(
          task.repositoryFolder,
          canonicalWorkspace.ok ? canonicalWorkspace.value?.repositoryFolder || repositoryFolder : repositoryFolder,
          state.defaults?.globalWorkspacePath,
        );
        if (!cancelled) setWorkspace(resolvedWorkspace);
        if (!resolutionResult.ok || !resolutionResult.value) throw new Error(resolutionResult.error || 'The selected agent connection is unavailable.');
        const resolved = resolutionResult.value as RuntimeResolution;
        if (!cancelled) setResolution(resolved);
        const prepared = await window.electron.agentRuntime.prepareExecution({
          taskId: task.id,
          contributionId: startableContribution?.id,
          projectId,
          executionProfileId: resolved.profile?.id,
          workspacePath: resolvedWorkspace.workspacePath,
          expectedRevision: task.__mcpRevision ?? 0,
        });
        if (!cancelled) setPreflight(prepared as ExecutionPreflight);
      } catch (caught) {
        if (!cancelled) reportRuntimeError('preflight', caught, 'Checks before starting failed.');
      } finally {
        // Any other outcome, a failure included, is explained in the panel.
        if (!cancelled) { setLoading(false); setAgentSetup(current => current ?? false); }
      }
    })();
    return () => { cancelled = true; };
  }, [open, setupsFinished, repositoryFolder, startableContribution?.id, task.__mcpRevision, task.id, task.projectIds, task.repositoryFolder, task.swimlaneId, taskAlreadyComplete]);

  useEffect(() => {
    if (!open) return;
    setSessionLoaded(false);
    void refreshSession();
    // Lifecycle only: output and activity arrive through the supervisor's bounded projection.
    const unsubscribe = window.electron?.agentRuntime?.sessions?.onEvent?.((payload) => {
      if (payload?.kind === 'event') return;
      const nextBinding = payload?.binding as SessionBinding | undefined;
      if (nextBinding?.scope?.taskId === task.id) {
        refreshSequence.current += 1;
        setBinding(nextBinding);
        if (['interrupted', 'closed', 'failed'].includes(nextBinding.state)) {
          setPendingRequests([]);
          setRequestValues({});
        }
        if (agentRuntimeTurnState(nextBinding) === 'waiting-input') {
          const sequence = refreshSequence.current;
          void window.electron?.agentRuntime?.sessions?.requests?.(nextBinding.id).then(requests => {
            if (sequence === refreshSequence.current && Array.isArray(requests)) setPendingRequests(requests as RuntimePermissionRequest[]);
          });
        }
      }
    });
    return () => unsubscribe?.();
  }, [open, task.id]);

  // The projection can report a request before the binding update lands; load its details once per request.
  const deliveryRequestKey = deliveryAttention?.request ? `${deliveryAttention.id}:${deliveryAttention.pendingCount ?? 1}` : null;
  useEffect(() => {
    const bindingId = binding?.id;
    if (!open || !deliveryRequestKey || !bindingId) return;
    const sequence = refreshSequence.current;
    void window.electron?.agentRuntime?.sessions?.requests?.(bindingId).then(requests => {
      if (sequence === refreshSequence.current && Array.isArray(requests)) setPendingRequests(requests as RuntimePermissionRequest[]);
    }).catch(() => {});
  }, [binding?.id, deliveryRequestKey, open]);

  const observation = resolution?.profile ? runtimeState?.observations?.[resolution.profile.id] : undefined;
  const blockers = [...new Set([
    ...(taskAlreadyComplete ? ['This task is already complete. Reopen it or move it back to In progress before starting new work.'] : []),
    ...(!resolvedRepositoryFolder && !loading ? ['A working directory could not be resolved.'] : []),
    ...(resolution?.profile?.integrationMode === 'external-handoff' ? ['The selected connection opens work externally and cannot be supervised in Omvra.'] : []),
    ...(resolution && !resolution.ok ? [resolution.error || 'The selected agent connection is unavailable.'] : []),
    ...(preflight?.connection?.ok === false ? [preflight.connection.error || `Agent connection is ${preflight.connection.state || 'unavailable'}.`] : []),
    ...(preflight?.blockers || []).map(blocker => blocker.message),
  ])];
  const warnings = preflight?.warnings || [];
  const modelFallbacks = warnings.filter(warning => MODEL_FALLBACK_CODES.includes(warning.code || ''));
  const modelLabel = preflight?.model?.effective || 'The connection’s default model';
  const hasCapability = (id: string) => binding?.capabilities?.some(capability => capability.id === id && capability.support === 'supported') ?? false;
  const taskExecutionState = binding?.taskExecution?.state;
  const latestTurnCompleted = deliveryAttention?.category === 'completed' || binding?.turn?.state === 'completed';
  const sessionProjection = projectAgentRuntimeSession(binding || undefined, [], { turnCompleted: latestTurnCompleted });
  const { lastBatchCompleted, turnState } = sessionProjection;
  const [requestLookupSettled, setRequestLookupSettled] = useState(false);
  useEffect(() => {
    setRequestLookupSettled(false);
    if (!open || turnState !== 'waiting-input' || !binding?.id || pendingRequests.length) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      void window.electron?.agentRuntime?.sessions?.requests?.(binding.id).then(requests => {
        if (cancelled) return;
        if (Array.isArray(requests)) { setPendingRequests(requests); setRequestLookupSettled(true); }
      }).catch(() => {});
    }, 500);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [open, binding?.id, turnState, deliveryRequestKey, pendingRequests.length]);
  const inputRequestUnavailable = requestLookupSettled && !terminalBinding && turnState === 'waiting-input' && sessionLoaded && pendingRequests.length === 0 && Boolean(binding);
  const sessionSummary = sessionProjection.summary;
  const taskExecutionLabel: Record<string, string> = { starting: 'Starting', ready: 'Ready', working: 'Working', continuing: 'Continuing', waiting: 'Waiting for input', stopping: 'Stopping', 'batch-finished': 'Batch finished', interrupted: 'Interrupted', stopped: 'Stopped', failed: 'Failed', 'ready-for-review': 'Ready for review', 'outcome-unreconciled': 'Outcome needs review', complete: 'Complete' };
  // Model output and activity arrive only as bounded main-process projections, never as per-event streams.
  const agentOutput = deliveredOutput?.text ?? '';
  const activity = projectDeliveryActivity(deliveryControl?.activity);
  const taskStarted = hasAgentRuntimeTaskStarted(turnState, []) || Boolean(binding?.turn?.id);
  const visibleActivity = inputRequestUnavailable ? [] : activity.length > 0 ? activity : binding?.state === 'interrupted'
    ? [{ id: `${binding.id}-interrupted`, label: 'Work was interrupted', detail: 'Start work again to reconnect and continue with the task instructions.', count: 1, tone: 'warning' as const }]
    : binding?.state === 'failed'
      ? [{ id: `${binding.id}-failed`, label: 'Previous runtime unavailable', detail: 'Start a new session to reconnect; the current task context is preserved.', count: 1, tone: 'danger' as const }]
      : taskStarted && binding
        ? [{ id: `${binding.id}-working`, label: 'Agent work is in progress', detail: 'The runtime accepted the task instructions. Detailed activity will appear when it is reported.', count: 1, tone: 'neutral' as const }]
        : [];
  const isTurnActive = sessionSummary?.isTurnActive === true;
  const instructionsSent = taskStarted;
  const lastObservedAt = binding?.lastObservedAt || binding?.updatedAt;
  const lastObservedLabel = lastObservedAt
    ? new Date(lastObservedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
    : null;
  const executionNotice = task.status === 'under-review' || taskExecutionState === 'ready-for-review'
    ? { tone: 'warning' as const, title: 'Review the outcome', body: 'Inspect the completed work and acceptance checklist. Mark the task complete when the result is verified.' }
    : (binding?.state === 'failed' || taskExecutionState === 'failed')
    ? { tone: 'danger' as const, title: getAttentionState('failed').label, body: getAttentionState('failed').description }
    : taskExecutionState === 'outcome-unreconciled'
      ? { tone: 'warning' as const, title: 'Outcome needs review', body: 'The agent delivered an outcome, but the task status was not updated automatically. Review the result and move the task to Under Review when appropriate.' }
    : binding?.state === 'closed' && lastBatchCompleted
    ? { tone: 'info' as const, title: 'Last batch completed', body: 'The agent completed its latest work batch. The session is closed, but you can continue the task from its saved context.' }
    : binding?.state === 'closed'
      ? { tone: 'warning' as const, title: 'No agent is working right now', body: 'This task is still in progress, but the session shown here was closed. Start a new session to continue from the saved task context.' }
    : binding?.state === 'ready' && !isAgentRuntimeTurnInFlight(binding)
      ? { tone: 'info' as const, title: 'Last batch completed', body: 'The agent completed its latest work batch. Continue the task if more work is needed.' }
      : turnState === 'active'
        ? { tone: 'info' as const, title: 'Agent is working now', body: lastObservedLabel ? `The runtime last reported activity at ${lastObservedLabel}.` : 'The runtime is actively reporting work.' }
        : binding?.state === 'starting' || turnState === 'queued' || turnState === 'starting'
          ? { tone: 'info' as const, title: 'Connecting to the agent', body: 'The session is being created. Activity will appear here as soon as the runtime reports it.' }
          : turnState === 'waiting-input'
            ? { tone: 'warning' as const, title: 'Agent is waiting', body: 'The agent cannot continue until the pending request above is answered.' }
            : null;
  const copyAgentOutput = async () => {
    if (!agentOutput) return;
    try {
      await navigator.clipboard.writeText(agentOutput);
      toast.success('Agent output copied');
    } catch {
      toast.error('Could not copy agent output');
    }
  };
  const executionTitle = binding
    ? 'Open supervision'
    : loading
      ? 'Preparing work'
      : blockers.length > 0
        ? taskAlreadyComplete ? 'Task already complete' : 'Action needed before work starts'
        : preflight
          ? 'Ready to start'
          : 'Start work';
  const executionDescription = binding
    ? 'Follow the agent’s task progress, blockers, and outcome. Guidance is optional.'
    : loading
      ? 'Omvra is checking the assigned agent, working folder, model, and task instructions.'
      : blockers.length > 0
        ? taskAlreadyComplete ? 'Move the task back to In progress if more agent work is needed.' : 'Resolve the item below before Omvra can start the assigned work.'
        : 'Omvra has checked the task context and will open supervision when work begins.';

  const refreshSession = async () => {
    const sequence = ++refreshSequence.current;
    const listSessions = window.electron?.agentRuntime?.sessions?.list;
    if (!listSessions) {
      setSessionLoaded(true);
      return null;
    }
    const index = await measurePerformanceOperation('acp', 'task-execution.sessions.index', async () => (
      listSessions({ taskId: task.id, limit: 100 })
    ));
    if (sequence !== refreshSequence.current) return null;
    if (!index?.ok) {
      console.warn('[agent-runtime:ui] session-refresh.rejected', { taskId: task.id, error: index?.error || 'Session list unavailable.' });
      setSessionLoaded(true);
      return null;
    }
    const taskBindings = (index.bindings || []).filter((candidate: SessionBinding) => candidate.scope?.kind === 'task' && candidate.scope?.taskId === task.id);
    const newestFirst = (items: SessionBinding[]) => [...items].sort((left, right) => Date.parse(right.updatedAt || '') - Date.parse(left.updatedAt || ''));
    const nextBinding = newestFirst(taskBindings.filter(candidate => isAgentRuntimeTurnInFlight(candidate) || candidate.state === 'ready' || candidate.state === 'starting'))[0]
      || newestFirst(taskBindings)[0]
      || null;
    if (!nextBinding) {
      setBinding(null);
      setLatestFailureClass(undefined);
      setPendingRequests([]);
      setSessionLoaded(true);
      return null;
    }
    const detail = await measurePerformanceOperation('acp', 'task-execution.sessions.detail', async () => (
      window.electron?.agentRuntime?.sessions?.list?.({ bindingId: nextBinding.id, limit: 100 })
    ));
    const resolvedBinding = (detail?.bindings || [nextBinding])[0] || nextBinding;
    const requests = agentRuntimeTurnState(resolvedBinding) === 'waiting-input'
      ? await measurePerformanceOperation('acp', 'task-execution.requests.list', async () => (
          window.electron?.agentRuntime?.sessions?.requests?.(nextBinding.id)
        ))
      : [];
    if (sequence !== refreshSequence.current) return null;
    setBinding(resolvedBinding);
    // One bounded read keeps only the latest safe failure class; the event list itself is not retained.
    setLatestFailureClass([...((detail?.events || []) as SessionFailureEvent[])].reverse().find(event => event.failureClass)?.failureClass);
    setPendingRequests(Array.isArray(requests) ? requests as RuntimePermissionRequest[] : []);
    setSessionLoaded(true);
    return resolvedBinding;
  };

  const resetTaskSessionCache = async () => {
    const reset = await window.electron?.agentRuntime?.sessions?.resetTaskCache?.(task.id);
    if (!reset?.ok) throw new Error(reset?.message || reset?.error || 'The task session cache could not be reset.');
    setBinding(null);
    setLatestFailureClass(undefined);
    setPendingRequests([]);
    setRequestValues({});
    await refreshSession();
    return reset;
  };

  const startWork = async (replaceBinding = false) => {
    if (!resolvedRepositoryFolder || !resolution?.profile || (!replaceBinding && blockers.length > 0) || operationBusy) return;
    setModelDifference(null);
    setOperationBusy(true);
    setError(null);
    console.info('[agent-runtime:ui] session-start.requested', { taskId: task.id, executionProfileId: resolution.profile.id });
    try {
      let currentPreflight = preflight;
      if (replaceBinding) {
        await resetTaskSessionCache();
        const refreshed = await window.electron?.agentRuntime?.prepareExecution?.({
          taskId: task.id,
          contributionId: executionContributionId,
          projectId: task.projectIds?.[0] || task.swimlaneId,
          executionProfileId: resolution.profile.id,
          workspacePath: resolvedRepositoryFolder,
          expectedRevision: task.__mcpRevision ?? 0,
        }) as ExecutionPreflight | undefined;
        if (!refreshed?.ok) {
          setPreflight(refreshed || null);
          const blocker = refreshed?.blockers?.[0];
          const nextStep = blocker?.code === 'CONTRIBUTION_NOT_STARTABLE'
            ? 'The cache is clear; return to the task and choose Start task to refresh its contribution state.'
            : '';
          throw new Error([blocker?.message, nextStep].filter(Boolean).join(' ')
            || 'The task cache was cleared, but Omvra could not prepare a fresh attempt. Return to the task and choose Start task.');
        }
        currentPreflight = refreshed;
        setPreflight(refreshed);
      }
      const result = await window.electron?.agentRuntime?.sessions?.start?.({
        confirmed: true,
        taskId: task.id,
        contributionId: executionContributionId,
        actorPersonId: task.assigneeId,
        projectId: task.projectIds?.[0] || task.swimlaneId,
        executionProfileId: resolution.profile.id,
        workspacePath: resolvedRepositoryFolder,
        expectedRevision: currentPreflight?.contractSnapshot?.taskRevision ?? task.__mcpRevision ?? 0,
        expectedContractDigest: currentPreflight?.contractDigest,
        idempotencyKey: `renderer-start-${task.id}-${Date.now()}`,
      });
      if (!result?.ok) {
        if (result.error === 'ACP_EXECUTION_ALREADY_ACTIVE') {
          if (result.binding && onBlockedByBinding) {
            onBlockedByBinding(result.binding as SessionBinding);
            toast.info('Opened the blocking task turn', { description: 'Omvra switched supervision to the exact task turn that is using execution capacity.' });
            return;
          }
          const current = await refreshSession();
          if (current && isAgentRuntimeTurnInFlight(current)) {
            setError(null);
            toast.info('This task is already open', { description: 'The active runtime session is now shown in this supervision window.' });
            return;
          }
        }
        throw new Error(result?.message || result?.blockers?.[0]?.message || result?.error || 'The work session could not be started.');
      }
      setBinding(result.binding as SessionBinding);
      setModelDifference(result.modelDifference || null);
      await refreshSession();
      toast.success('Agent started working', { description: `${task.title} · ${result.modelDifference?.actual || currentPreflight?.model?.effective || 'default model'}` });
      console.info('[agent-runtime:ui] session-start.completed', { taskId: task.id, bindingId: result.binding?.id || null });
    } catch (caught) {
      reportRuntimeError('session-start', caught, 'The work session could not be started.');
    } finally {
      setOperationBusy(false);
    }
  };

  const runSessionOperation = async (operation: 'prompt' | 'steer' | 'cancel' | 'close') => {
    if (!binding || operationBusy) return;
    setOperationBusy(true);
    setError(null);
    try {
      if (operation === 'close') {
        const result = await window.electron?.agentRuntime?.sessions?.close?.(binding.id);
        if (!result?.ok) throw new Error(result?.message || result?.error || 'The session could not be closed.');
      } else {
        const text = steerText.trim();
        if (operation !== 'cancel' && !text) return;
        const sessions = window.electron?.agentRuntime?.sessions;
        const result = operation === 'cancel'
          ? await sessions?.cancel?.({ bindingId: binding.id })
          : await sessions?.[operation]?.({ bindingId: binding.id, text });
        if (!result?.ok) {
          if (result.error === 'ACP_SESSION_NOT_FOUND') {
            await resetTaskSessionCache();
            return;
          }
          throw new Error(result?.message || result?.error || 'The requested action failed.');
        }
        setSteerText('');
      }
      await refreshSession();
    } catch (caught) {
      reportRuntimeError(`session-${operation}`, caught, 'The requested action failed.');
    } finally {
      setOperationBusy(false);
    }
  };

  const respondToRequest = async (request: RuntimePermissionRequest, action: 'accept' | 'decline', optionId?: string) => {
    if (!binding || requestBusy) return;
    setRequestBusy(true);
    setError(null);
    try {
      const response = buildPermissionResponse(request, action, Object.fromEntries(request.fields.map(field => [field.name, requestFieldValue(request, field, requestValues)])), optionId);
      const result = await window.electron?.agentRuntime?.sessions?.respond?.({
        bindingId: binding.id,
        requestId: request.requestId,
        result: response,
      });
      if (!result?.ok) {
        if (result.error === 'ACP_SESSION_NOT_FOUND') {
          setRequestValues({});
          await resetTaskSessionCache();
          return;
        }
        throw new Error(result.message || result.error || 'Your response could not be submitted.');
      }
      setPendingRequests(current=>current.filter(item=>item.requestId!==request.requestId));
      setRequestValues({});
      if (result.storageFailure) setError('Response sent. Agent history still needs reconciliation.');
      await refreshSession();
    } catch (caught) {
      reportRuntimeError('request-response', caught, 'Your response could not be submitted.');
    } finally {
      setRequestBusy(false);
    }
  };

  const resumeSession = async () => {
    if (!binding || !resolvedRepositoryFolder || operationBusy) return;
    setOperationBusy(true);
    setError(null);
    try {
      const result = await window.electron?.agentRuntime?.sessions?.resume?.({ bindingId: binding.id, workspacePath: resolvedRepositoryFolder });
      if (!result?.ok) {
        if (result.error === 'ACP_SESSION_NOT_FOUND') {
          await resetTaskSessionCache();
          return;
        }
        throw new Error(result?.message || result?.error || 'Work could not be resumed.');
      }
      await refreshSession();
      toast.success('Agent resumed work', { description: task.title });
    } catch (caught) {
      reportRuntimeError('session-resume', caught, 'Work could not be resumed.');
    } finally {
      setOperationBusy(false);
    }
  };

  const continueTaskSession = async () => {
    if (!binding || operationBusy) return;
    setOperationBusy(true);
    setError(null);
    try {
      const result = await window.electron?.agentRuntime?.sessions?.continueTask?.(binding.id);
      if (!result?.ok) {
        if (result.error === 'ACP_SESSION_NOT_FOUND') {
          await resetTaskSessionCache();
          return;
        }
        throw new Error(result.message || result.error || 'Work could not be continued.');
      }
      await refreshSession();
      toast.success('Agent continued work', { description: task.title });
    } catch (caught) {
      reportRuntimeError('session-continue-task', caught, 'Work could not be continued.');
    } finally {
      setOperationBusy(false);
    }
  };

  const openExternal = async () => {
    if (!resolution?.profile || !resolvedRepositoryFolder || operationBusy) return;
    setOperationBusy(true);
    setError(null);
    try {
      const result = await window.electron?.agentRuntime?.openExternal?.({
        executionProfileId: resolution.profile.id,
        projectId: task.projectIds?.[0] || task.swimlaneId,
        workspacePath: resolvedRepositoryFolder,
        taskId: task.id,
        contextReference: `omvra://task/${task.id}`,
        prompt: `Review task ${task.title} in Omvra before starting work.`,
      });
      if (!result?.ok) throw new Error(result?.error || 'The external handoff could not be opened.');
    } catch (caught) {
      reportRuntimeError('external-handoff', caught, 'The external handoff could not be opened.');
    } finally {
      setOperationBusy(false);
    }
  };

  useEffect(() => {
    if (!open || !startRequested || loading || !sessionLoaded || operationBusy) return;
    if (binding) {
      setStartRequested(false);
      if (binding.workspacePath !== resolvedRepositoryFolder && !activeAttempt && ['ready', 'interrupted'].includes(binding.state)) {
        void startWork(true);
        return;
      }
      if (binding.state === 'interrupted') void resumeSession();
      else if (binding.state === 'ready') void continueTaskSession();
      return;
    }
    if (!preflight || !resolution?.profile || !workspace) return;
    setStartRequested(false);
    if (blockers.length > 0 || modelFallbacks.length > 0) {
      return;
    }
    void startWork();
  }, [activeAttempt, binding?.id, binding?.state, binding?.workspacePath, loading, open, operationBusy, preflight, resolution?.profile?.id, resolvedRepositoryFolder, sessionLoaded, startRequested, workspace]);

  const authenticationRequired = observation?.authentication === 'required' || preflight?.connection?.state === 'signed-out' || !authenticationRechecked && taskNeedsProviderSignIn(binding, latestFailureClass, agentOutput);
  const presentation = getTaskExecutionPresentation({ binding, taskStatus: task.status, loading,
    authenticationRequired, blocked: !binding && blockers.length > 0, conflict: binding?.state === 'failed' && latestFailureClass === 'conflict',
    mcpUnavailable: mcpReadOnly === true || preflight?.blockers?.some(blocker => blocker.code?.includes('MCP')) === true,
    waitingForPermission: !terminalBinding && pendingRequests.some(request => request.responseKind === 'codex-approval' || request.fields.length === 0),
  });
  const responseLabel = lastBatchCompleted
    ? binding?.taskExecution?.batchNumber ? `Batch ${binding.taskExecution.batchNumber} completed` : 'Last batch completed'
    : isTurnActive ? 'Latest update' : 'Latest response';
  const checkAuthentication = async () => {
    if (!resolution?.profile || !resolvedRepositoryFolder || checkingAuthentication) return;
    setCheckingAuthentication(true);
    try {
      const result = await window.electron.agentRuntime.testConnection({ executionProfileId: resolution.profile.id, workspacePath: resolvedRepositoryFolder });
      const state = await window.electron.agentRuntime.getState();
      if (state.ok && state.value) setRuntimeState(state.value);
      const prepared = await window.electron.agentRuntime.prepareExecution({ taskId: task.id, contributionId: startableContribution?.id, executionProfileId: resolution.profile.id, workspacePath: resolvedRepositoryFolder, expectedRevision: task.__mcpRevision ?? 0 });
      setPreflight(prepared);
      if (result.ok) { setAuthenticationRechecked(true); setShowSignInHelp(false); setError(null); }
      else setError(result.error || 'The provider still requires sign-in.');
    } catch (caught) { reportRuntimeError('sign-in-check', caught, 'Could not check provider sign-in.'); }
    finally { setCheckingAuthentication(false); }
  };

  return (
    <>
      {trigger !== undefined ? (trigger ? <button type="button" onClick={() => { onOpen?.(); if (startOnTrigger) setStartRequested(true); setOpen(true); }} className="text-left">{trigger}</button> : null) : <ContextMenuItem onSelect={() => { onOpen?.(); setStartRequested(true); setOpen(true); }}>
        <Play />
        {activeAttempt ? 'Open supervision' : 'Start work'}
      </ContextMenuItem>}
      <AgentSetupWizard
        open={open && Boolean(agentSetup)}
        task={agentSetup || undefined}
        onClose={() => { setStartRequested(false); setOpen(false); }}
        onConnected={() => {
          // The checks run again with the new connection, and the pending start then begins the one session.
          setPreflight(null);
          setStartRequested(true);
          setAgentSetup(false);
          setSetupsFinished(count => count + 1);
        }}
      />
      <Sheet open={open && agentSetup === false} onOpenChange={nextOpen => { setOpen(nextOpen); if (!nextOpen) setStartRequested(false); }}>
        <SheetContent
          className="omvra-settings-sheet !bottom-2 !left-auto !right-2 !top-2 !h-auto !w-[min(650px,calc(100vw-16px))] !translate-x-0 !translate-y-0 gap-0 overflow-hidden rounded-[24px] border border-slate-200 bg-card p-0 shadow-[0_12px_32px_rgba(0,0,0,0.07)] sm:max-w-none"
          overlayClassName="omvra-settings-overlay"
          showClose={false}
        >
          <SheetHeader className="shrink-0 flex-row items-center justify-between gap-3 px-[18px] pb-2 pt-[18px] text-left">
            <SheetTitle className="min-w-0 truncate text-sm font-medium tracking-[-0.14px] text-[var(--omvra-color-text-body)]" title={task.title}>{task.title}</SheetTitle>
            <SheetDescription className="sr-only">{executionDescription}</SheetDescription>
            <SheetClose aria-label="Minimize supervision" className="flex shrink-0 items-center gap-1 rounded-lg bg-ink/5 px-2 py-1.5 text-xs font-semibold text-[var(--omvra-color-text-secondary)] outline-none hover:bg-ink/10 focus-visible:ring-2 focus-visible:ring-[var(--omvra-color-focus)]">
              <Minimize2 className="size-4" strokeWidth={1.25} aria-hidden="true" />Minimize
            </SheetClose>
          </SheetHeader>
          <div ref={activityRef} onScroll={event => { const node = event.currentTarget; setAwayFromLatest(node.scrollHeight - node.scrollTop - node.clientHeight > 40); }} className="min-h-0 flex-1 space-y-5 overflow-y-auto px-3 pb-3 pt-3 text-xs text-[var(--omvra-color-text-body)]" aria-label="Agent activity">
            {!agentOutput && binding?.latestSummary && <p className="rounded-xl bg-muted p-3 text-sm">{binding.latestSummary}</p>}
            {agentOutput && <div className="rounded-xl bg-card p-3 shadow-[0_1px_3px_rgba(0,0,0,0.1),0_0_0.5px_1px_rgba(113,113,113,0.15)]">
              <span className="inline-flex rounded-full bg-[light-dark(#f9f9f9,var(--omvra-color-surface-subtle))] px-2 py-1 text-xs shadow-[0_0_1px_1px_rgba(0,0,0,0.15)]">{responseLabel}</span>
              <p className="mt-5 whitespace-pre-wrap break-words leading-5">{agentOutput}</p>
            </div>}
            {visibleActivity.length ? visibleActivity.map(item => <div key={item.id} className="flex items-start justify-between gap-4" title={item.detail}>
              <span className={`min-w-0 font-semibold ${item.tone === 'danger' ? 'text-red-600' : ''}`}>{item.label === 'Task instructions accepted' ? item.detail : item.label}{item.count > 1 ? ` × ${item.count}` : ''}</span>
              {'observedAt' in item && item.observedAt && <time className="shrink-0 text-[var(--omvra-color-text-muted)]" dateTime={item.observedAt}>{new Date(item.observedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</time>}
            </div>) : !agentOutput && !binding?.latestSummary && <p className="px-3">{loading ? 'Preparing your work session…' : inputRequestUnavailable ? 'The session is waiting for a request Omvra can no longer retrieve.' : binding ? 'The agent has not started work yet.' : 'No session is running. Choose Start task to create a fresh work session.'}</p>}
            {mcpReadOnly && <ExecutionNotice tone="warning" title="Task access is read-only">The agent can inspect this task but cannot change its description or status. Select Task Write under Settings → MCP Access, then restart the listener.</ExecutionNotice>}
            {error && <div className="mb-3"><ExecutionNotice tone="danger" title={getAttentionState('failed').label} nextStep={getAttentionState('failed').nextStep}>{error}</ExecutionNotice></div>}
            {!error && !authenticationRequired && blockers.length > 0 && <div className="mb-3"><ExecutionHint tone={taskAlreadyComplete ? 'warning' : 'danger'} title={taskAlreadyComplete ? 'Task already complete' : 'Action needed before work starts'} body={`${blockers.join(' ')} ${taskAlreadyComplete ? 'Reopen or move the task to In progress, then start work.' : getAttentionState('blocked').nextStep}`} /></div>}
            {inputRequestUnavailable && <ExecutionNotice tone="warning" title="Input request unavailable" nextStep={!resolvedRepositoryFolder ? 'Check the repository folder on this task or its project, and confirm that the folder exists.' : !resolution?.profile ? 'Choose an available agent runtime before restarting.' : 'Restart clears this task’s session cache and starts a fresh work session.'} assertive>
              <div>Omvra no longer has an answerable request for this session. The unanswered turn cannot continue.</div>
              {resolvedRepositoryFolder && resolution?.profile && <Button variant="tertiary" size="sm" className="mt-3" type="button" onClick={() => void startWork(true)} disabled={operationBusy || loading}>Restart task</Button>}
            </ExecutionNotice>}
            {!binding && !loading && preflight?.model && blockers.length === 0 && (
              <ExecutionNotice tone={modelFallbacks.length ? 'warning' : 'info'} title={modelFallbacks.length ? 'The agent’s model is not available here' : 'Model'} nextStep={modelFallbacks.length ? 'Choose Start task to go ahead, or change the agent or its connection.' : undefined}>
                {modelFallbacks.length
                  ? modelFallbacks.map(warning => warning.message).join(' ')
                  : `${modelLabel} · ${MODEL_SOURCE_LABELS[preflight.model.source || 'connection']}`}
              </ExecutionNotice>
            )}
            {modelDifference && (
              <ExecutionNotice tone="warning" title="A different model is running">
                The connection started {modelDifference.actual} instead of {modelDifference.expected}.
              </ExecutionNotice>
            )}
            {/* Retained diagnostics for a future detail view; no underlying task/session data is removed. */}
            <div hidden>
            {!binding && <div className="grid gap-2 sm:grid-cols-2">
              <div className="rounded-md border border-slate-200 p-3">
                <div className="flex items-center gap-2 text-xs font-semibold text-[var(--omvra-color-text-secondary)]"><Server className="size-3.5" />Agent connection</div>
                <div className="mt-1 font-medium text-[var(--omvra-color-text-heading)]">{loading ? 'Checking…' : resolution?.profile?.name || 'Not configured'}</div>
                {resolution?.profile && <div className="text-xs text-[var(--omvra-color-text-secondary)]">{runtimeLabel(resolution.profile.integrationMode)} · {resolution.source}</div>}
              </div>
              <div className="rounded-md border border-slate-200 p-3">
                <div className="flex items-center gap-2 text-xs font-semibold text-[var(--omvra-color-text-secondary)]"><Folder className="size-3.5" />Working directory</div>
                <div className={`mt-1 truncate font-medium ${resolvedRepositoryFolder ? 'text-[var(--omvra-color-text-heading)]' : 'text-amber-700'}`} title={resolvedRepositoryFolder || undefined}>{resolvedRepositoryFolder || (loading ? 'Resolving…' : 'Not configured')}</div>
                <div className="text-xs text-[var(--omvra-color-text-secondary)]">{repositorySource}</div>
              </div>
            </div>}
            {!binding && observation && (
              <ExecutionNotice tone={observation.error ? 'warning' : 'info'} title="Connection details">
                <span>{observation.availability || 'unknown'} · sign-in {observation.authentication || 'unknown'} · {observation.state || 'unknown'}.</span>
                {observation.error && <span className="mt-1 block text-rose-700">Last connection check: {observation.error}</span>}
              </ExecutionNotice>
            )}
            {!binding && warnings.length > 0 && (
              <ExecutionNotice tone="info" title="Check before starting">
                <ul className="space-y-1">{warnings.map(warning => <li key={`${warning.code || 'warning'}-${warning.message}`}>{warning.message}</li>)}</ul>
              </ExecutionNotice>
            )}
              {binding && <div>                <div className="mt-3 rounded-lg bg-slate-50 p-3">
                  <div className="text-xs font-semibold text-[var(--omvra-color-text-body)]">Work stages</div>
                  <div className="mt-3 grid gap-2 text-xs">
                    <div className="flex items-center gap-2"><span className={`size-2 rounded-full ${binding.state === 'starting' ? 'bg-blue-500' : ['closed', 'failed', 'interrupted'].includes(binding.state) ? 'bg-slate-300' : 'bg-emerald-500'}`} /><span className="font-medium text-[var(--omvra-color-text-body)]">Agent connection</span><span className="ml-auto text-[var(--omvra-color-text-secondary)]">{binding.state === 'starting' ? 'Connecting' : ['closed', 'failed'].includes(binding.state) ? 'Closed' : binding.state === 'interrupted' ? 'Interrupted' : 'Connected'}</span></div>
                    <div className="flex items-center gap-2"><span className={`size-2 rounded-full ${instructionsSent ? 'bg-emerald-500' : 'bg-slate-300'}`} /><span className="font-medium text-[var(--omvra-color-text-body)]">Task instructions</span><span className="ml-auto text-[var(--omvra-color-text-secondary)]">{instructionsSent ? 'Sent and accepted' : 'Not sent yet'}</span></div>
                    <div className="flex items-center gap-2"><span className={`size-2 rounded-full ${isTurnActive ? 'bg-emerald-500' : latestTurnCompleted ? 'bg-amber-400' : 'bg-slate-300'}`} /><span className="font-medium text-[var(--omvra-color-text-body)]">Agent work</span><span className="ml-auto text-[var(--omvra-color-text-secondary)]">{isTurnActive ? 'In progress' : latestTurnCompleted ? 'Batch finished' : binding.state === 'closed' ? 'Session closed' : 'Not started'}</span></div>
                  </div>
                </div>
</div>}
              {executionNotice && <ExecutionHint tone={executionNotice.tone} title={executionNotice.title} body={executionNotice.body} />}
              <span>{executionTitle} · {taskStatusLabel(task.status)} · {taskExecutionLabel[taskExecutionState || '']} · {sessionSummary?.detail}</span>
              <button type="button" onClick={() => void copyAgentOutput()}>Copy output</button>
            </div>
          </div>
          <div className="shrink-0 space-y-3 px-[18px] pb-[18px]">
            {authenticationRequired && <div className="max-h-[35vh] overflow-y-auto rounded-xl bg-card p-3.5 text-[var(--omvra-color-text-body)] shadow-[0_0_1px_1px_rgba(0,0,0,0.1),0_6px_14px_rgba(0,0,0,0.05)]">
              <div className="flex items-center gap-1 text-sm font-medium"><ShieldCheck className="size-[18px]" strokeWidth={1.25} />Model provider authentication</div>
              <p className="mt-3 text-xs leading-4">Sign in to {resolution?.profile?.name || 'your model provider'} to connect the agent and continue this task.</p>
              {showSignInHelp && <p className="mt-3 text-xs leading-4">Sign in using your provider’s CLI or app on this computer, then select Check connection. Omvra will use that existing sign-in.</p>}
              <div className="omvra-action-bar mt-4">
                <Button variant="tertiary" size="sm" type="button" onClick={() => setOpen(false)}>Later</Button>
                <Button variant="tertiary" size="sm" type="button" onClick={() => showSignInHelp ? void checkAuthentication() : setShowSignInHelp(true)} disabled={checkingAuthentication}>{checkingAuthentication ? 'Checking…' : showSignInHelp ? 'Check connection' : 'Sign In'}</Button>
              </div>
            </div>}
            {!terminalBinding && pendingRequests.length > 0 && <div className="max-h-[35vh] overflow-y-auto"><RuntimePermissionCard
              requests={pendingRequests}
              busy={requestBusy}
              getValue={(request, field) => requestFieldValue(request, field, requestValues)}
              isMissing={(request, field) => requestFieldIsMissing(request, field, requestValues)}
              onValueChange={(request, field, value) => setRequestValues(current => ({ ...current, [requestValueKey(request, field.name)]: value }))}
              onRespond={(request, action, optionId) => void respondToRequest(request, action, optionId)}
            /></div>}
            <div>
              <div className="mx-0.5 -mb-2 flex min-h-[39px] flex-wrap items-center justify-between gap-x-2 rounded-t-xl bg-[light-dark(#eaebec,var(--omvra-color-surface-muted))] px-2.5 pb-3 pt-1 text-xs font-medium text-[var(--omvra-color-text-secondary)]">
                <div className="flex min-w-0 flex-wrap items-center gap-3" role="status">
                  <span className="inline-flex items-center gap-1.5" title={sessionSummary?.detail || observation?.error}>
                    <span className={`flex size-4 items-center justify-center rounded-full ${presentation.connection === 'Connected' ? 'bg-emerald-500/10 text-emerald-500' : 'bg-slate-400/10 text-[var(--omvra-color-text-muted)]'}`}><span className="size-2 rounded-full bg-current" /></span>{presentation.connection}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    {presentation.status === 'Working' ? <AtomSpinner size={16} /> : presentation.status === 'Waiting for approval' || presentation.status === 'Waiting for input' ? <Hourglass className="size-4" strokeWidth={1.25} aria-hidden="true" /> : null}{presentation.status}
                  </span>
                </div>
                <div className="ml-auto flex items-center gap-1">
                  {awayFromLatest && <Button variant="ghost" size="sm" type="button" onClick={() => activityRef.current?.scrollTo({ top: activityRef.current.scrollHeight, behavior: 'instant' })}>Jump to latest</Button>}
              {resolution?.profile?.integrationMode === 'external-handoff' && <Button variant="ghost" size="sm" type="button" onClick={() => void openExternal()} disabled={operationBusy || !resolvedRepositoryFolder}>Open externally</Button>}
              {!awayFromLatest && !inputRequestUnavailable && task.status !== 'done' && binding && <Button variant="ghost" size="sm" type="button" onClick={() => void startWork(true)} disabled={operationBusy || loading || blockers.length > 0 || !resolvedRepositoryFolder || isAgentRuntimeTurnInFlight(binding)} title="Clear this task’s session cache and start a fresh work attempt">Restart</Button>}
              {!awayFromLatest && task.status !== 'done' && binding?.state === 'ready' && <Button variant="ghost" size="sm" type="button" onClick={() => void continueTaskSession()} disabled={operationBusy || isAgentRuntimeTurnInFlight(binding)}>{operationBusy ? 'Continuing…' : 'Continue'}</Button>}
              {task.status !== 'done' && !authenticationRequired && (binding?.state === 'interrupted' || binding?.state === 'failed' || binding?.state === 'closed' || !binding) && <Button variant="ghost" size="sm" type="button" onClick={() => void (binding?.state === 'interrupted' && hasCapability('resume') ? resumeSession() : startWork(Boolean(binding && !terminalBinding)))} disabled={operationBusy || (binding?.state === 'interrupted' ? !resolvedRepositoryFolder : loading || blockers.length > 0 || activeAttempt)}>{binding?.state === 'interrupted' && hasCapability('resume') ? 'Resume' : binding?.state === 'closed' ? 'Restart' : binding?.state === 'failed' ? 'Restart' : activeAttempt ? 'Work in progress' : operationBusy ? 'Starting…' : 'Start task'}</Button>}

                </div>
              </div>
              <TaskSessionComposer
                value={steerText}
                running={isAgentRuntimeTurnInFlight(binding)}
                busy={operationBusy || requestBusy}
                disabled={!binding || terminalBinding || binding.state === 'interrupted' || taskAlreadyComplete || authenticationRequired || pendingRequests.length > 0}
                canSubmit={!taskAlreadyComplete && Boolean(binding) && !terminalBinding && pendingRequests.length === 0 && !authenticationRequired && Boolean(steerText.trim()) && (isTurnActive ? hasCapability('steer') : hasCapability('prompt'))}
                canStop={!terminalBinding && turnState !== 'cancelling' && isAgentRuntimeTurnInFlight(binding) && hasCapability('cancel')}
                placeholder="Write optional follow-ups"
                onChange={setSteerText}
                onSubmit={() => void runSessionOperation(isTurnActive && hasCapability('steer') ? 'steer' : 'prompt')}
                onStop={() => void runSessionOperation('cancel')}
              />
            </div>
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}
