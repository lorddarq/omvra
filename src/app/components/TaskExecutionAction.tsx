import { Button } from './ui/button';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Play } from 'lucide-react';
import { Badge } from './ui/badge';
import { TabList, TabPanel } from './ui/tabs';
import { MarkdownContent } from './MarkdownContent';
import { agentProviderOf } from './icons/ProviderIcons';
import { SessionBar } from './session/SessionBar';
import { SessionTerminal } from './session/SessionTerminal';
import { TerminalRequest } from './session/TerminalRequest';
import { SESSION_BADGES, describeSession, getSessionState } from '../utils/sessionView.ts';
import { toast } from 'sonner';
import type { Task } from '../types';
import { agentRuntimeTurnState, isAgentRuntimeTurnInFlight, projectAgentRuntimeSession, projectDeliveryActivity, type AgentRuntimeTurnProjection } from '../utils/agentRuntimeActivity';
import { primaryDeliveryAttention, type DeliveryControl, type DeliveryOutput, type TerminalRow, type TerminalStep } from '../utils/agentRuntimeDelivery.ts';
import {
  agentRuntimeWorkspaceSourceLabel,
  resolveAgentRuntimeWorkspace,
  resolveConfiguredAgentWorkspace,
  type AgentRuntimeWorkspaceResolution,
} from '../utils/agentRuntimeWorkspace';
import {
  ContextMenuItem,
} from './ui/context-menu';
import { taskNeedsProviderSignIn } from '../utils/taskExecutionPresentation.ts';
import { TaskSessionComposer } from './TaskSessionComposer';
import { requestValueKey, type RuntimePermissionField, type RuntimePermissionRequest } from './RuntimePermissionCard';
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

// What someone was typing outlives a minimized or reopened window, but not the app.
const drafts = new Map<string, string>();
const NO_ROWS: TerminalRow[] = [];
const NO_STEPS: TerminalStep[] = [];
const TABS = [{ value: 'session', label: 'Session' }, { value: 'details', label: 'Details' }, { value: 'history', label: 'History' }] as const;
type SessionTab = (typeof TABS)[number]['value'];
const BADGE_VARIANTS = { neutral: 'default', info: 'info', positive: 'positive', warning: 'warning', danger: 'destructive' } as const;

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
  /** The summary is the agent's own last message, not a status line. */
  latestSummaryIsMessage?: boolean;
  recoveryRequired?: boolean;
  capabilities?: Array<{ id: string; support: string }>;
  scope?: { kind?: string; taskId?: string };
  updatedAt?: string;
  lastObservedAt?: string;
  taskExecution?: { state?: string; batchNumber?: number; reason?: string; updatedAt?: string };
  turn?: AgentRuntimeTurnProjection & { updatedAt?: string; startedAt?: string; createdAt?: string };
  runtimeProfileId?: string;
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
  agentName?: string;
  /** Where the task belongs, such as its project and milestone. */
  taskPlace?: string;
  repositoryFolder?: string;
  trigger?: ReactNode;
  openRequest?: number;
  onOpenRequestHandled?: () => void;
  onVisibilityChange?: (visible: boolean) => void;
  onOpenMcpSettings?: () => void;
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

export function TaskExecutionAction({ task, agentName, taskPlace, repositoryFolder, trigger, openRequest, onOpenRequestHandled, onVisibilityChange, onOpenMcpSettings, onBindingChange, delivery, onBlockedByBinding, startOnTrigger = false, startOnOpenRequest = true, onOpen }: TaskExecutionActionProps) {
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
  const [steerText, setSteerTextState] = useState(() => drafts.get(task.id) || '');
  const setSteerText = (text: string) => { if (text) drafts.set(task.id, text); else drafts.delete(task.id); setSteerTextState(text); };
  const [tab, setTab] = useState<SessionTab>('session');
  const [runs, setRuns] = useState<SessionBinding[]>([]);
  const [showSignInHelp, setShowSignInHelp] = useState(false);
  const [checkingAuthentication, setCheckingAuthentication] = useState(false);
  const [authenticationRechecked, setAuthenticationRechecked] = useState(false);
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
        if (!isAgentRuntimeTurnInFlight(nextBinding)) {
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
  // Model output and activity arrive only as bounded main-process projections, never as per-event streams.
  // After the run ends, the message kept with it takes over from the live text.
  const agentOutput = deliveredOutput?.text || (binding?.latestSummaryIsMessage ? binding.latestSummary : '') || '';
  const activity = projectDeliveryActivity(deliveryControl?.activity);
  const isTurnActive = sessionSummary?.isTurnActive === true;
  const copyAgentOutput = async () => {
    if (!agentOutput) return;
    try {
      await navigator.clipboard.writeText(agentOutput);
      toast.success('Agent output copied');
    } catch {
      toast.error('Could not copy agent output');
    }
  };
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
    setRuns(newestFirst(taskBindings));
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

  const showBlockingTurn = (blocking: SessionBinding) => {
    onBlockedByBinding?.(blocking);
    toast.info('Opened the blocking task turn', { description: 'Omvra switched supervision to the exact task turn that is using execution capacity.' });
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
            showBlockingTurn(result.binding as SessionBinding);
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
        if (result.error === 'ACP_EXECUTION_ALREADY_ACTIVE' && result.binding && onBlockedByBinding) {
          showBlockingTurn(result.binding as SessionBinding);
          return;
        }
        throw new Error(result?.message || result?.error || 'Work could not be resumed.');
      }
      await refreshSession();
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
        if (result.error === 'ACP_EXECUTION_ALREADY_ACTIVE' && result.binding && onBlockedByBinding) {
          showBlockingTurn(result.binding as SessionBinding);
          return;
        }
        throw new Error(result.message || result.error || 'Work could not be continued.');
      }
      await refreshSession();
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
      // Opening a task whose agent is working only shows it.
      if (isAgentRuntimeTurnInFlight(binding)) return;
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
  const currentProfile = runtimeState?.profiles?.find(profile => profile.id === binding?.runtimeProfileId) || resolution?.profile;
  const provider = currentProfile ? agentProviderOf(currentProfile.integrationMode as AgentRuntimeProfile['integrationMode']) : 'other';
  const providerName = provider === 'claude' ? 'Claude' : provider === 'codex' ? 'Codex' : currentProfile?.name || 'the agent';
  const agent = agentName || providerName;
  const rows = deliveredOutput?.rows ?? NO_ROWS;
  const steps = deliveredOutput?.steps ?? NO_STEPS;
  const about = [modelDifference?.actual || preflight?.model?.effective || providerName, (binding?.workspacePath || resolvedRepositoryFolder).replace(/^\/Users\/[^/]+/, '~')].filter(Boolean).join(' · ');
  const turnInFlight = isAgentRuntimeTurnInFlight(binding || undefined);
  const sessionState = getSessionState({ binding, taskStatus: task.status, loading, blocked: blockers.length > 0 || authenticationRequired });
  const openRequests = terminalBinding ? [] : pendingRequests;
  const canResume = binding?.state === 'interrupted' && hasCapability('resume');
  const sessionText = describeSession(sessionState, {
    agent, provider: providerName, binding, steps, canResume, taskStatus: task.status,
    needsInput: openRequests.some(request => request.fields.length > 0),
    setup: loading ? 'Preparing your work session…' : about,
  });
  const canStop = !terminalBinding && turnState !== 'cancelling' && turnInFlight && hasCapability('cancel');
  const runningSince = turnInFlight ? binding?.turn?.startedAt || binding?.turn?.createdAt : undefined;
  const waitingAction = openRequests.length && openRequests[0].fields.length === 0 ? rows.findLast(row => row.kind === 'action' && row.state === 'running') as Extract<TerminalRow, { kind: 'action' }> | undefined : undefined;
  const messagesOff = !binding || terminalBinding || binding.state === 'interrupted' || taskAlreadyComplete || authenticationRequired || pendingRequests.length > 0 || ['connecting', 'stopping'].includes(sessionState);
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
          className="omvra-settings-sheet !bottom-[var(--omvra-space-window-sheet)] !left-auto !right-[var(--omvra-space-window-sheet)] !top-[var(--omvra-space-window-sheet)] !h-auto !w-[min(650px,calc(100vw-16px))] !translate-x-0 !translate-y-0 gap-3 overflow-hidden rounded-l-[var(--omvra-radius-dialog)] rounded-r-[var(--omvra-radius-sheet)] border border-slate-200 bg-card px-6 pb-5 pt-6 shadow-[0_12px_32px_rgba(0,0,0,0.07)] sm:max-w-none"
          overlayClassName="omvra-settings-overlay"
          showClose={false}
          onEscapeKeyDown={event => {
            // While the agent works, the terminal promises that Esc stops it. Otherwise Esc minimizes.
            if (tab !== 'session' || !canStop) return;
            event.preventDefault();
            void runSessionOperation('cancel');
          }}
        >
          <SheetHeader className="shrink-0 flex-row items-start gap-3 p-0 text-left">
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <div className="flex min-w-0 items-center gap-2">
                <SheetTitle className="min-w-0 truncate text-[0.9375rem] font-medium leading-5 text-[var(--omvra-color-text-body)]" title={task.title}>{task.title}</SheetTitle>
                <Badge variant={BADGE_VARIANTS[SESSION_BADGES[sessionState].tone]}>{SESSION_BADGES[sessionState].label}</Badge>
              </div>
              <p className="truncate text-xs font-medium leading-[1.125rem] text-[var(--omvra-color-text-secondary)]">{[taskPlace, agentName].filter(Boolean).join(' · ')}</p>
              <SheetDescription className="sr-only">{executionDescription}</SheetDescription>
            </div>
            <SheetClose asChild><Button variant="tertiary" type="button" aria-label="Minimize supervision">Minimize</Button></SheetClose>
          </SheetHeader>
          <TabList label="Task session" id="task-session" value={tab} tabs={TABS} className="shrink-0 !gap-5 border-b border-[var(--omvra-color-border-subtle)]" onChange={value => setTab(value as SessionTab)} />
          {tab === 'session' && <TabPanel id="task-session" value={tab} className="flex min-h-0 flex-1 flex-col gap-3">
            <SessionBar state={sessionState} title={sessionText.title} detail={sessionText.detail} steps={steps} since={sessionState === 'working' ? runningSince : undefined}>
              {resolution?.profile?.integrationMode === 'external-handoff' && <Button variant="tertiary" type="button" onClick={() => void openExternal()} disabled={operationBusy || !resolvedRepositoryFolder}>Open externally</Button>}
              {canStop && <Button variant="tertiary" type="button" onClick={() => void runSessionOperation('cancel')} disabled={operationBusy}>Stop</Button>}
              {!inputRequestUnavailable && task.status !== 'done' && binding && !terminalBinding && !turnInFlight && <Button variant="tertiary" type="button" onClick={() => void startWork(true)} disabled={operationBusy || loading || blockers.length > 0 || !resolvedRepositoryFolder || isAgentRuntimeTurnInFlight(binding)} title="Start a new session from the saved task context">Restart</Button>}
              {task.status !== 'done' && binding?.state === 'ready' && !turnInFlight && <Button variant="confirm" type="button" onClick={() => void continueTaskSession()} disabled={operationBusy}>{operationBusy ? 'Continuing…' : 'Continue'}</Button>}
              {task.status !== 'done' && !authenticationRequired && (binding?.state === 'interrupted' || terminalBinding || !binding) && <Button variant="confirm" type="button" onClick={() => void (canResume ? resumeSession() : startWork(Boolean(binding && !terminalBinding)))} disabled={operationBusy || (binding?.state === 'interrupted' ? !resolvedRepositoryFolder : loading || blockers.length > 0 || activeAttempt)}>{canResume ? 'Resume' : binding ? 'Restart' : activeAttempt ? 'Work in progress' : operationBusy ? 'Starting…' : 'Start task'}</Button>}
            </SessionBar>
            <div className="flex max-h-[45%] shrink-0 flex-col gap-2 overflow-y-auto empty:hidden">
              {error && <div><ExecutionNotice tone="danger" title={getAttentionState('failed').label} nextStep={getAttentionState('failed').nextStep}>{error}</ExecutionNotice></div>}
              {!error && !authenticationRequired && blockers.length > 0 && !turnInFlight && <ExecutionNotice tone={taskAlreadyComplete ? 'warning' : 'danger'} title={taskAlreadyComplete ? 'Task already complete' : 'Action needed before work starts'}>{`${blockers.join(' ')} ${taskAlreadyComplete ? 'Reopen or move the task to In progress, then start work.' : getAttentionState('blocked').nextStep}`}</ExecutionNotice>}
              {authenticationRequired && <ExecutionNotice tone="warning" title={`Sign in to ${providerName}`} actionLabel={checkingAuthentication ? 'Checking…' : showSignInHelp ? 'Check connection' : 'How to sign in'} onAction={() => { if (checkingAuthentication) return; if (showSignInHelp) void checkAuthentication(); else setShowSignInHelp(true); }}>
                {showSignInHelp ? 'Sign in using your provider’s CLI or app on this computer, then select Check connection. Omvra will use that sign-in.' : 'The agent needs it to connect and continue this task.'}
              </ExecutionNotice>}
              {inputRequestUnavailable && <ExecutionNotice tone="warning" title="Input request unavailable" nextStep={!resolvedRepositoryFolder ? 'Check the repository folder on this task or its project, and confirm that the folder exists.' : !resolution?.profile ? 'Choose an available agent runtime before restarting.' : 'Restart clears this task’s session cache and starts a fresh work session.'} assertive>
                <div>Omvra no longer has an answerable request for this session. The unanswered turn cannot continue.</div>
                {resolvedRepositoryFolder && resolution?.profile && <Button variant="tertiary" size="sm" className="mt-3" type="button" onClick={() => void startWork(true)} disabled={operationBusy || loading}>Restart task</Button>}
              </ExecutionNotice>}
              {mcpReadOnly && <ExecutionNotice tone="warning" title="Task access is read-only" actionLabel="Change access" onAction={onOpenMcpSettings && (() => { setOpen(false); setStartRequested(false); onOpenMcpSettings(); })}>The agent can inspect this task but cannot change its description or status. Choose Task Write under Settings → MCP to allow that. It applies right away.</ExecutionNotice>}
              {!binding && !loading && blockers.length === 0 && modelFallbacks.length > 0 && <ExecutionNotice tone="warning" title="The agent’s model is not available here" nextStep="Choose Start task to go ahead, or change the agent or its connection.">{modelFallbacks.map(warning => warning.message).join(' ')}</ExecutionNotice>}
              {modelDifference && <ExecutionNotice tone="warning" title="A different model is running">The connection started {modelDifference.actual} instead of {modelDifference.expected}.</ExecutionNotice>}
            </div>
            <SessionTerminal
              state={sessionState}
              provider={provider}
              agent={agent}
              about={about}
              rows={rows}
              steps={steps}
              savedMessage={agentOutput || binding?.latestSummary || undefined}
              since={runningSince}
              canStop={canStop}
              note={sessionText.note}
              request={openRequests.length > 0 && <TerminalRequest
                agent={agent}
                requests={openRequests}
                action={waitingAction}
                busy={requestBusy}
                getValue={(request, field) => requestFieldValue(request, field, requestValues)}
                isMissing={(request, field) => requestFieldIsMissing(request, field, requestValues)}
                onValueChange={(request, field, value) => setRequestValues(current => ({ ...current, [requestValueKey(request, field.name)]: value }))}
                onRespond={(request, action, optionId) => void respondToRequest(request, action, optionId)}
              />}
            >
              <TaskSessionComposer
                value={steerText}
                running={turnInFlight}
                busy={operationBusy || requestBusy}
                disabled={messagesOff}
                canSubmit={!messagesOff && Boolean(steerText.trim()) && (isTurnActive ? hasCapability('steer') : hasCapability('prompt'))}
                placeholder={sessionText.placeholder}
                onChange={setSteerText}
                onSubmit={() => void runSessionOperation(isTurnActive && hasCapability('steer') ? 'steer' : 'prompt')}
              />
            </SessionTerminal>
            <p className="shrink-0 text-xs font-medium leading-[1.125rem] text-[var(--omvra-color-text-secondary)]">Live output. It isn’t saved with the task; only the agent’s last message is kept.</p>
          </TabPanel>}
          {tab === 'details' && <TabPanel id="task-session" value={tab} className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto pb-1">
            <dl className="omvra-session-facts">
              <dt>Status</dt><dd>{taskStatusLabel(task.status)}</dd>
              {agentName && <><dt>Agent</dt><dd>{agentName}</dd></>}
              <dt>Connection</dt><dd>{currentProfile ? `${currentProfile.name} · ${runtimeLabel(currentProfile.integrationMode)}` : loading ? 'Checking…' : 'Not configured'}</dd>
              <dt>Model</dt><dd>{preflight?.model ? `${modelLabel} · ${MODEL_SOURCE_LABELS[preflight.model.source || 'connection']}` : 'Not known yet'}</dd>
              <dt>Folder</dt><dd>{binding?.workspacePath || resolvedRepositoryFolder || (loading ? 'Resolving…' : 'Not configured')}<span className="block text-xs text-[var(--omvra-color-text-secondary)]">{repositorySource}</span></dd>
              {observation?.error && <><dt>Last check</dt><dd>{observation.error}</dd></>}
              {warnings.length > 0 && <><dt>Before you start</dt><dd>{warnings.map(warning => <p key={`${warning.code || 'warning'}-${warning.message}`}>{warning.message}</p>)}</dd></>}
            </dl>
            <div className="text-sm text-[var(--omvra-color-text-body)]">{task.notes ? <MarkdownContent content={task.notes} /> : <p className="text-[var(--omvra-color-text-secondary)]">This task has no description.</p>}</div>
          </TabPanel>}
          {tab === 'history' && <TabPanel id="task-session" value={tab} className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto pb-1">
            {runs.length ? runs.map(run => {
              const badge = SESSION_BADGES[getSessionState({ binding: run.id === binding?.id ? binding : run, taskStatus: 'in-progress', loading: false, blocked: false })];
              const message = run.id === binding?.id ? binding.latestSummary : run.latestSummary;
              return <article key={run.id} className="omvra-session-run">
                <div className="flex items-center justify-between gap-3">
                  <time className="text-xs font-medium text-[var(--omvra-color-text-secondary)]" dateTime={run.updatedAt}>{run.updatedAt ? new Date(run.updatedAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) : 'Unknown time'}</time>
                  <Badge variant={BADGE_VARIANTS[badge.tone]}>{badge.label}</Badge>
                </div>
                <p className="whitespace-pre-wrap text-sm leading-5 text-[var(--omvra-color-text-body)] [overflow-wrap:anywhere]">{message || 'No message from the agent yet.'}</p>
              </article>;
            }) : <p className="text-sm text-[var(--omvra-color-text-secondary)]">No agent has worked on this task yet.</p>}
            {agentOutput && <Button variant="tertiary" size="sm" type="button" className="self-start" onClick={() => void copyAgentOutput()}>Copy last message</Button>}
            <p className="text-xs leading-[1.125rem] text-[var(--omvra-color-text-secondary)]">The agent’s last message is kept on this computer for up to 30 days. Restart replaces the task’s earlier sessions.</p>
          </TabPanel>}
        </SheetContent>
      </Sheet>
    </>
  );
}
