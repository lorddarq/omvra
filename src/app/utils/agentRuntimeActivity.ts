import { getAttentionState, getSessionAttentionState, type AttentionState } from './attention.ts';
import type { DeliveryActivity, DeliveryAttention } from './agentRuntimeDelivery.ts';

export interface AgentRuntimeActivityEvent {
  id: string;
  type: string;
  turnId?: string;
  state?: string;
  outcome?: string;
  nativeEventType?: string;
  observedAt?: string;
  toolName?: string;
  usage?: { totalTokens?: number; inputTokens?: number; outputTokens?: number; cost?: number; currency?: string };
  messagePreview?: string;
}

export interface AgentRuntimeActivityItem {
  id: string;
  label: string;
  detail?: string;
  observedAt?: string;
  count: number;
  tone: 'neutral' | 'positive' | 'warning' | 'danger';
}

export interface AgentRuntimeTurnProjection {
  id?: string;
  state?: string;
  terminalReason?: string;
  requestId?: string;
}

export type AgentRuntimeDockState = 'none' | 'starting' | 'working' | 'hidden-active' | 'ready' | 'needs-input' | 'interrupted' | 'failed' | 'history' | 'blocked';

export interface AgentRuntimeSessionProjection {
  turnState?: string;
  isTurnInFlight: boolean;
  lastBatchCompleted: boolean;
  summary?: ReturnType<typeof describeAgentRuntimeSession>;
  dockState: AgentRuntimeDockState;
}

export const IN_FLIGHT_AGENT_RUNTIME_TURN_STATES = new Set(['queued', 'starting', 'active', 'waiting-input', 'cancelling']);
const TERMINAL_AGENT_RUNTIME_SESSION_STATES = new Set(['interrupted', 'closed', 'failed', 'complete', 'completed']);

export function agentRuntimeTurnState(binding?: { state?: string; turn?: AgentRuntimeTurnProjection }): string | undefined {
  if (TERMINAL_AGENT_RUNTIME_SESSION_STATES.has(binding?.state || '')) return undefined;
  return binding?.turn?.state || ({ active: 'active', 'needs-input': 'waiting-input', cancelling: 'cancelling' } as Record<string, string>)[binding?.state || ''];
}

export function isAgentRuntimeTurnInFlight(binding?: { state?: string; turn?: AgentRuntimeTurnProjection }): boolean {
  return IN_FLIGHT_AGENT_RUNTIME_TURN_STATES.has(agentRuntimeTurnState(binding) || '');
}

export function hasAgentRuntimeTaskStarted(turnState: string | undefined, events: AgentRuntimeActivityEvent[]): boolean {
  return ['active', 'waiting-input', 'cancelling'].includes(turnState || '')
    || events.some(event => event.nativeEventType === 'turn/started' || event.nativeEventType === 'omvra/taskInstructions/sent');
}

export function selectCurrentAgentRuntimeTurnEvents(events: AgentRuntimeActivityEvent[], turnId?: string): AgentRuntimeActivityEvent[] {
  if (turnId) {
    const currentTurnStartIndex = events.findLastIndex(event => event.nativeEventType === 'turn/started' && event.turnId === turnId);
    const currentTurnEvents = currentTurnStartIndex >= 0 ? events.slice(currentTurnStartIndex) : events;
    return currentTurnEvents.filter(event => event.turnId === turnId);
  }
  const latestTurnStartIndex = events.findLastIndex(event => event.nativeEventType === 'turn/started');
  return latestTurnStartIndex >= 0 ? events.slice(latestTurnStartIndex) : [];
}

export function joinAgentMessageDeltas(deltas: string[]): string {
  const cleaned = deltas.filter(delta => delta.length > 0);
  if (cleaned.length < 2) return cleaned.join('').trim();

  const hasPreservedBoundary = cleaned.slice(1).some((delta, index) => /\s$/.test(cleaned[index]) || /^\s/.test(delta));
  if (hasPreservedBoundary) return cleaned.join('').trim();

  return cleaned
    .join(' ')
    .replace(/\s+([,.;:!?])/g, '$1')
    .replace(/([([{])\s+/g, '$1')
    .replace(/\s+([)\]}])/g, '$1')
    .trim();
}

function describeEvent(event: AgentRuntimeActivityEvent): Omit<AgentRuntimeActivityItem, 'id' | 'observedAt' | 'count'> {
  const native = event.nativeEventType || '';
  const state = event.state || event.outcome || '';
  if (native === 'thread/started') return { label: 'Session started', detail: 'The agent is ready to work on this task.', tone: 'positive' };
  if (native === 'turn/started') return { label: 'Agent read the task', detail: 'The agent began working on the task.', tone: 'positive' };
  if (native === 'turn/completed') return state === 'failed'
    ? { label: 'Agent ran into a problem', detail: event.outcome, tone: 'danger' }
    : state === 'interrupted'
      ? { label: 'Agent was interrupted', tone: 'warning' }
      : { label: 'Agent finished this round', tone: 'positive' };
  if (native === 'item/agentMessage/delta') return { label: 'Agent shared an update', detail: event.messagePreview, tone: 'neutral' };
  if (native === 'item/started') {
    const labels: Record<string, string> = { reasoning: 'Thinking through the task', commandExecution: 'Running a command', fileSearch: 'Searching project files', fileChange: 'Editing files', mcpToolCall: 'Using a task tool', webSearch: 'Researching', agentMessage: 'Preparing an update' };
    return { label: labels[event.toolName || ''] || 'Working on a task step', tone: 'neutral' };
  }
  if (native === 'item/completed') {
    const labels: Record<string, string> = { reasoning: 'Finished thinking', commandExecution: 'Command finished', fileSearch: 'Project search finished', fileChange: 'File changes finished', mcpToolCall: 'Task tool finished', webSearch: 'Research finished', agentMessage: 'Update prepared' };
    return { label: labels[event.toolName || ''] || 'Task step finished', tone: 'positive' };
  }
  if (native === 'hook/started') return { label: 'Agent setup step started', tone: 'neutral' };
  if (native === 'hook/completed') return { label: 'Agent setup step finished', tone: 'positive' };
  if (native === 'mcpServer/startupStatus/updated') {
    const connection = event.toolName ? `: ${event.toolName}` : '';
    if (state === 'failed') {
      const detail = event.outcome === 'reauthenticationRequired'
        ? 'You need to sign in before this connection can start.'
        : event.toolName ? 'This connection didn’t start.' : 'The names of these connections weren’t saved.';
      return { label: `Tool connection failed${connection}`, detail, tone: 'danger' };
    }
    if (state === 'ready') return { label: `Tool connection ready${connection}`, tone: 'positive' };
    return { label: `Tool connection starting${connection}`, tone: 'neutral' };
  }
  if (native === 'thread/tokenUsage/updated' || event.type === 'usage-reported') return { label: 'Token use updated', tone: 'neutral' };
  if (native === 'warning') return { label: 'The agent gave a warning', detail: 'It didn’t say why.', tone: 'warning' };
  if (native === 'error') return { label: 'The agent had an error', detail: event.outcome || 'It didn’t say more.', tone: 'danger' };
  if (native === 'account/rateLimits/updated') return { label: 'Usage limits updated', tone: 'neutral' };
  if (native === 'thread/status/changed') return { label: 'Session changed', tone: 'neutral' };
  if (native === 'thread/goal/cleared') return { label: 'Agent finished its current aim', tone: 'neutral' };
  if (native === 'omvra/taskBatch/automatic-continuing') return { label: 'Continuing with the next part', detail: event.outcome, tone: 'positive' };
  if (native === 'omvra/taskBatch/automatic-limit-reached') return { label: 'Paused before continuing on its own', detail: event.outcome, tone: 'warning' };
  if (event.type === 'permission-request') return { label: 'Needs your permission', detail: event.toolName, tone: 'warning' };
  if (event.type === 'input-request') return { label: 'The agent has a question', tone: 'warning' };
  if (event.type === 'tool-state') return { label: event.toolName ? `Tool activity: ${event.toolName}` : 'Tool activity', tone: 'neutral' };
  if (event.type === 'turn-state') return { label: state ? `Agent: ${state}` : 'Agent update', tone: state === 'failed' ? 'danger' : 'neutral' };
  if (event.type === 'session-state') return { label: state ? `Session: ${state}` : 'Session update', tone: state === 'failed' ? 'danger' : state === 'ready' ? 'positive' : 'neutral' };
  return { label: 'Agent activity', detail: native || event.type, tone: 'neutral' };
}

export function summarizeAgentRuntimeActivity(events: AgentRuntimeActivityEvent[]): AgentRuntimeActivityItem[] {
  const grouped = new Map<string, AgentRuntimeActivityItem>();
  for (const event of events) {
    const description = describeEvent(event);
    const key = [description.label, description.detail || '', event.toolName || ''].join('|');
    const existing = grouped.get(key);
    if (existing) {
      existing.count += 1;
      existing.observedAt = event.observedAt || existing.observedAt;
      continue;
    }
    grouped.set(key, { id: event.id, ...description, observedAt: event.observedAt, count: 1 });
  }
  return [...grouped.values()].sort((left, right) => (left.observedAt || '').localeCompare(right.observedAt || ''));
}

export function describeAgentRuntimeSession(bindingState: string, events: AgentRuntimeActivityEvent[], executionState?: string, turnState?: string) {
  if (executionState === 'complete') return { label: 'Work finished', detail: 'The agent finished the task.', tone: 'positive' as const, isTurnActive: false };
  if (executionState === 'outcome-unreconciled') return { label: 'Check the result', detail: 'The agent handed something in but didn’t move the task. Check it, then move the task yourself.', tone: 'warning' as const, isTurnActive: false };
  if (executionState === 'batch-finished' && !IN_FLIGHT_AGENT_RUNTIME_TURN_STATES.has(turnState || '')) {
    return { label: 'Finished for now', detail: 'The agent finished this round of work. Continue if more is needed.', tone: 'positive' as const, isTurnActive: false };
  }
  if (bindingState === 'failed') return { label: 'The last session is gone', detail: 'Omvra lost contact with it. Start a new session. The task’s details are kept.', tone: 'danger' as const, isTurnActive: false };
  if (turnState === 'waiting-input' || bindingState === 'needs-input') return { label: 'Agent is waiting for you', detail: 'It can’t continue until you answer.', tone: 'warning' as const, isTurnActive: false };
  if (bindingState === 'interrupted') return { label: 'Work was interrupted', detail: 'Resume it if you can, or start a new session. The task’s details are kept.', tone: 'warning' as const, isTurnActive: false };
  if (turnState === 'active' || bindingState === 'active') return { label: 'Agent is working', detail: 'It’s working on the task now.', tone: 'positive' as const, isTurnActive: true };
  if (turnState === 'cancelling' || bindingState === 'cancelling') return { label: 'Agent is stopping', detail: 'It’s finishing its current action.', tone: 'warning' as const, isTurnActive: false };
  if (turnState === 'queued' || turnState === 'starting') return { label: 'Agent is starting', detail: 'Omvra is starting the agent.', tone: 'neutral' as const, isTurnActive: false };
  if (turnState === 'failed') return { label: 'Something went wrong', detail: 'The last try failed, but the session is still open. You can try again.', tone: 'danger' as const, isTurnActive: false };
  if (turnState === 'interrupted') return { label: 'Interrupted', detail: 'You may be able to resume this session.', tone: 'warning' as const, isTurnActive: false };
  if (bindingState === 'starting') return { label: 'Agent is starting', detail: 'Omvra is connecting to the agent.', tone: 'neutral' as const, isTurnActive: false };
  if (bindingState === 'closed') return { label: 'No agent is working', detail: 'This session is closed. The task may still need work.', tone: 'warning' as const, isTurnActive: false };
  const latestTurn = [...events].reverse().find(event => event.nativeEventType === 'turn/started' || event.nativeEventType === 'turn/completed');
  if (latestTurn?.nativeEventType === 'turn/completed') return { label: 'Finished for now', detail: 'This round of work ended. The task may not be done yet.', tone: 'warning' as const, isTurnActive: false };
  return { label: 'The agent is ready', detail: 'It’s connected but not working. Choose Continue to start.', tone: 'warning' as const, isTurnActive: false };
}

export function projectAgentRuntimeSession(
  binding?: { state?: string; turn?: AgentRuntimeTurnProjection; taskExecution?: { state?: string } },
  events: AgentRuntimeActivityEvent[] = [],
  options: { blocked?: boolean; supervisionVisible?: boolean; turnCompleted?: boolean } = {},
): AgentRuntimeSessionProjection {
  const turnState = agentRuntimeTurnState(binding);
  const isTurnInFlight = IN_FLIGHT_AGENT_RUNTIME_TURN_STATES.has(turnState || '');
  const executionState = binding?.taskExecution?.state;
  // `turnCompleted` comes from the bounded projection or binding; `events` remains for legacy callers.
  const lastBatchCompleted = executionState === 'batch-finished' || (options.turnCompleted === true && !isTurnInFlight) || events.some(event =>
    event.nativeEventType === 'turn/completed' && !['failed', 'interrupted'].includes(event.state || '')
  );
  const summary = binding?.state
    ? describeAgentRuntimeSession(binding.state, events, lastBatchCompleted ? (executionState || 'batch-finished') : executionState, turnState)
    : undefined;
  const dockState: AgentRuntimeDockState = options.blocked ? 'blocked'
    : isTurnInFlight
      ? ['queued', 'starting'].includes(turnState || '') ? 'starting'
        : turnState === 'waiting-input' ? 'needs-input'
          : options.supervisionVisible ? 'working' : 'hidden-active'
      : binding?.state === 'ready' ? 'ready'
        : binding?.state === 'interrupted' ? 'interrupted'
          : binding?.state === 'failed' ? 'failed'
            : binding ? 'history' : 'none';

  return { turnState, isTurnInFlight, lastBatchCompleted, summary, dockState };
}

// Bounded main-process activity summaries, rendered as-is; the renderer never re-derives them from native events.
export function projectDeliveryActivity(activity: DeliveryActivity | null | undefined): AgentRuntimeActivityItem[] {
  return (activity?.entries || []).map(entry => ({ id: entry.id, label: entry.label, observedAt: entry.at, count: entry.count, tone: 'neutral' as const }));
}

export interface AgentTaskPendingRequest {
  requestId: string | number;
  message: string;
  kind: 'permission' | 'input';
}

const OUTCOME_KINDS = new Set(['complete', 'review', 'outcome-review']);
const CANCEL_REASONS = new Set(['cancelled']);

/**
 * One attention answer for an agent task, shared by Notifications, Agents and task details.
 * Governed task state wins over runtime state; runtime completion never implies task completion.
 */
export function resolveAgentTaskAttention({ binding, taskStatus, pendingRequest, deliveryAttention, blockedReason }: {
  binding?: { state?: string; turn?: AgentRuntimeTurnProjection; taskExecution?: { state?: string } };
  taskStatus?: string;
  pendingRequest?: AgentTaskPendingRequest;
  deliveryAttention?: Pick<DeliveryAttention, 'category'>;
  blockedReason?: string;
}): AttentionState | undefined {
  if (blockedReason) return { ...getAttentionState('blocked'), description: blockedReason };
  const base = getSessionAttentionState({ bindingState: binding?.state, turnState: agentRuntimeTurnState(binding), executionState: binding?.taskExecution?.state, taskStatus });
  if (base && OUTCOME_KINDS.has(base.kind)) return base;
  const category = deliveryAttention?.category;
  if (category === 'blocked') return getAttentionState('blocked');
  const waiting = base?.kind === 'needs-input' || category === 'permission' || category === 'input';
  if (waiting) {
    const permission = pendingRequest ? pendingRequest.kind === 'permission' : category !== 'input';
    const attention = getAttentionState(permission ? 'permission-required' : 'needs-input');
    if (pendingRequest) return { ...attention, description: pendingRequest.message };
    // Main reported a request reference but details are not loaded yet; keep the request state, not a stale warning.
    if (category === 'permission' || category === 'input') return attention;
    return { ...getAttentionState('interrupted'), label: 'The question is gone', description: 'The agent was waiting for an answer, but Omvra no longer has its question.', nextStep: 'Open the session and restart it.' };
  }
  // Live work and explicit session end are current facts; they outrank the previous turn's outcome.
  if (base && ['active', 'starting', 'stopping', 'failed', 'closed'].includes(base.kind)) return base;
  if (category === 'failure') return getAttentionState('failed');
  const turn = binding?.turn;
  const cancelled = category === 'cancelled' || binding?.taskExecution?.state === 'stopped'
    || (turn?.state === 'interrupted' && CANCEL_REASONS.has(turn.terminalReason || ''));
  if (cancelled) return getAttentionState('cancelled');
  if (category === 'recovery') return getAttentionState('interrupted');
  if (category === 'completed' || (turn?.state === 'completed' && (!base || base.kind === 'ready'))) return getAttentionState('batch-finished');
  return base;
}
