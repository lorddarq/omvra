export type AttentionTone = 'success' | 'warning' | 'danger' | 'muted';

export type AttentionKind = 'blocked' | 'review' | 'active' | 'failed' | 'needs-input' | 'permission-required' | 'overdue' | 'ready' | 'complete' | 'batch-finished' | 'outcome-review' | 'interrupted' | 'cancelled' | 'closed' | 'starting' | 'stopping';

export interface AttentionState {
  kind: AttentionKind;
  label: string;
  description: string;
  nextStep: string;
  tone: AttentionTone;
  symbol: string;
}

const ATTENTION_STATES: Record<AttentionKind, AttentionState> = {
  blocked: { kind: 'blocked', label: 'Blocked', description: 'Something is in the way, so this work can’t continue.', nextStep: 'Check what the task is waiting for, then start again.', tone: 'danger', symbol: '!' },
  review: { kind: 'review', label: 'Ready for review', description: 'The work is waiting for someone to check it.', nextStep: 'Open the task and check the result.', tone: 'warning', symbol: '?' },
  active: { kind: 'active', label: 'Working', description: 'An agent is working on this now.', nextStep: 'Open the session to follow along or send a message.', tone: 'success', symbol: '▶' },
  failed: { kind: 'failed', label: 'Failed', description: 'The agent stopped because something went wrong.', nextStep: 'Open the session to see why, then start again.', tone: 'danger', symbol: '×' },
  'needs-input': { kind: 'needs-input', label: 'Needs your answer', description: 'The agent has a question and is waiting for you.', nextStep: 'Open the session and answer.', tone: 'warning', symbol: '?' },
  'permission-required': { kind: 'permission-required', label: 'Needs your permission', description: 'The agent is waiting for you to allow or deny an action.', nextStep: 'Open the session and choose Allow or Deny.', tone: 'warning', symbol: '?' },
  overdue: { kind: 'overdue', label: 'Overdue', description: 'The end date has passed and the work isn’t done.', nextStep: 'Finish it, or choose a new date.', tone: 'danger', symbol: '!' },
  ready: { kind: 'ready', label: 'Ready to start', description: 'Everything the agent needs is in place.', nextStep: 'Start work when you are ready.', tone: 'muted', symbol: '○' },
  complete: { kind: 'complete', label: 'Complete', description: 'This work is done.', nextStep: 'Nothing to do. Reopen it only if more work is needed.', tone: 'success', symbol: '✓' },
  'batch-finished': { kind: 'batch-finished', label: 'Finished for now', description: 'The agent finished this round of work. The task may not be done yet.', nextStep: 'Check the result, then let the agent continue or mark the task done.', tone: 'warning', symbol: '✓' },
  'outcome-review': { kind: 'outcome-review', label: 'Check the result', description: 'The agent handed something in but didn’t move the task.', nextStep: 'Check the result, then move the task yourself.', tone: 'warning', symbol: '?' },
  interrupted: { kind: 'interrupted', label: 'Interrupted', description: 'The session stopped before the work was finished.', nextStep: 'Resume it, or start a new session. The task’s details are kept.', tone: 'warning', symbol: '↻' },
  cancelled: { kind: 'cancelled', label: 'Stopped', description: 'The agent was stopped before it finished. The task stays where it was.', nextStep: 'Continue or restart when you’re ready.', tone: 'muted', symbol: '■' },
  closed: { kind: 'closed', label: 'Session closed', description: 'No agent is working on this task right now.', nextStep: 'Open the session to continue if more work is needed.', tone: 'warning', symbol: '○' },
  starting: { kind: 'starting', label: 'Starting work', description: 'Omvra is starting the agent.', nextStep: 'This can take a moment.', tone: 'muted', symbol: '…' },
  stopping: { kind: 'stopping', label: 'Stopping work', description: 'The agent is stopping.', nextStep: 'Wait until it has stopped before you start again.', tone: 'warning', symbol: 'Ⅱ' },
};

export function getAttentionState(kind: AttentionKind): AttentionState {
  return ATTENTION_STATES[kind];
}

export function getExecutionAttentionState(state: string): AttentionState | undefined {
  if (state === 'working') return getAttentionState('active');
  if (state === 'blocked' || state === 'permission-denied') return getAttentionState('blocked');
  if (state === 'failed') return getAttentionState('failed');
  if (state === 'approval-required' || state === 'evidence-required') return getAttentionState('needs-input');
  if (state === 'handoff-pending') return getAttentionState('review');
  if (state === 'ready-for-review') return getAttentionState('review');
  if (state === 'outcome-unreconciled') return getAttentionState('outcome-review');
  if (state === 'batch-finished') return getAttentionState('batch-finished');
  if (state === 'interrupted') return getAttentionState('interrupted');
  if (state === 'starting') return getAttentionState('starting');
  if (state === 'cancelling' || state === 'stopping') return getAttentionState('stopping');
  if (state === 'complete') return getAttentionState('complete');
  if (state === 'ready') return getAttentionState('ready');
  return undefined;
}

export function getSessionAttentionState({ bindingState, turnState, executionState, taskStatus }: { bindingState?: string; turnState?: string; executionState?: string; taskStatus?: string }): AttentionState | undefined {
  if (taskStatus === 'done' || executionState === 'complete') return getAttentionState('complete');
  if (taskStatus === 'under-review' || executionState === 'ready-for-review') return getAttentionState('review');
  if (executionState) {
    const executionAttention = getExecutionAttentionState(executionState);
    if (executionAttention && !['ready', 'starting'].includes(executionAttention.kind)) return executionAttention;
  }
  if (turnState === 'active' || bindingState === 'active') return getAttentionState('active');
  if (turnState === 'waiting-input' || bindingState === 'needs-input') return getAttentionState('needs-input');
  if (turnState === 'failed') return getAttentionState('failed');
  if (turnState === 'interrupted') return getAttentionState('interrupted');
  if (turnState === 'cancelling') return getAttentionState('stopping');
  if (turnState === 'queued' || turnState === 'starting') return getAttentionState('starting');
  if (bindingState === 'failed') return getAttentionState('failed');
  if (bindingState === 'interrupted') return getAttentionState('interrupted');
  if (bindingState === 'cancelling') return getAttentionState('stopping');
  if (bindingState === 'starting') return getAttentionState('starting');
  if (bindingState === 'closed') return getAttentionState('closed');
  if (bindingState === 'ready') return getAttentionState('ready');
  return undefined;
}
