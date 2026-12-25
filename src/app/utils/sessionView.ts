import { agentRuntimeTurnState, type AgentRuntimeTurnProjection } from './agentRuntimeActivity.ts';
import type { TerminalStep } from './agentRuntimeDelivery.ts';

export type SessionStateId = 'not-started' | 'blocked' | 'connecting' | 'working' | 'needs-you' | 'stopping' | 'ready' | 'batch-finished' | 'interrupted' | 'failed' | 'closed' | 'review' | 'complete';

interface SessionLike {
  state: string;
  updatedAt?: string;
  turn?: AgentRuntimeTurnProjection & { updatedAt?: string; startedAt?: string };
  taskExecution?: { state?: string };
}

/**
 * The one session state people see. A run in progress wins over the task's own status,
 * and the end of a session never makes a task complete.
 */
export function getSessionState({ binding, taskStatus, loading, blocked }: { binding?: SessionLike | null; taskStatus: string; loading: boolean; blocked: boolean }): SessionStateId {
  const turn = agentRuntimeTurnState(binding || undefined);
  if (turn === 'waiting-input') return 'needs-you';
  if (turn === 'cancelling') return 'stopping';
  if (turn === 'active') return 'working';
  if (turn === 'queued' || turn === 'starting' || binding?.state === 'starting') return 'connecting';
  // The session carries the task's current status; the task passed in can be the copy from when the window opened.
  if (taskStatus === 'done' || binding?.taskExecution?.state === 'complete') return 'complete';
  if (binding && (taskStatus === 'under-review' || binding.taskExecution?.state === 'ready-for-review')) return 'review';
  if (!binding) return blocked && !loading ? 'blocked' : 'not-started';
  if (binding.state === 'closed') return 'closed';
  if (binding.state === 'failed' || binding.turn?.state === 'failed') return 'failed';
  if (binding.state === 'interrupted' || binding.turn?.state === 'interrupted') return 'interrupted';
  return binding.turn?.state === 'completed' ? 'batch-finished' : 'ready';
}

export const SESSION_BADGES: Record<SessionStateId, { label: string; tone: 'neutral' | 'info' | 'positive' | 'warning' | 'danger' }> = {
  'not-started': { label: 'Not started', tone: 'neutral' },
  blocked: { label: 'Can’t start yet', tone: 'warning' },
  connecting: { label: 'Connecting', tone: 'info' },
  working: { label: 'Working', tone: 'positive' },
  'needs-you': { label: 'Needs you', tone: 'warning' },
  stopping: { label: 'Stopping', tone: 'neutral' },
  ready: { label: 'Ready', tone: 'neutral' },
  'batch-finished': { label: 'Finished for now', tone: 'info' },
  interrupted: { label: 'Interrupted', tone: 'warning' },
  failed: { label: 'Failed', tone: 'danger' },
  closed: { label: 'Session closed', tone: 'neutral' },
  review: { label: 'Ready for review', tone: 'warning' },
  complete: { label: 'Complete', tone: 'positive' },
};

export const SESSION_BADGE_VARIANTS = { neutral: 'default', info: 'info', positive: 'positive', warning: 'warning', danger: 'destructive' } as const;

/** The step being worked on: the active one, or the first that is not done. */
export function currentStepIndex(steps: TerminalStep[]): number {
  const active = steps.findIndex(step => step.state === 'active');
  return active >= 0 ? active : steps.findIndex(step => step.state !== 'done');
}

export interface SessionText {
  title: string;
  detail: string;
  /** The terminal's closing line, and a quieter one under it. */
  note?: [string, string?];
  placeholder: string;
}

const clock = (value?: string) => value ? ` ${new Date(value).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : '';

export function describeSession(state: SessionStateId, { agent, provider, binding, steps, canResume, needsInput, setup, taskStatus }: {
  agent: string; provider: string; binding?: SessionLike | null; steps: TerminalStep[]; canResume: boolean; needsInput: boolean; setup: string; taskStatus: string;
}): SessionText {
  const index = currentStepIndex(steps);
  const total = steps.length;
  const done = steps.filter(step => step.state === 'done').length;
  const at = total ? ` at step ${index < 0 ? total : index + 1} of ${total}` : '';
  const paused = total ? `Paused on step ${index < 0 ? total : index + 1} of ${total}` : 'Paused until you answer';
  const ended = clock(binding?.turn?.updatedAt || binding?.updatedAt);
  switch (state) {
    case 'not-started': return { title: 'Ready to start', detail: setup, note: ['No session yet.', `Starting sends the task and ${agent}’s instructions.`], placeholder: 'Start the task first' };
    case 'blocked': return { title: 'Can’t start yet', detail: 'See what is needed below', note: ['No session yet.'], placeholder: 'Start the task first' };
    case 'connecting': return { title: `Connecting to ${provider}`, detail: 'Setting up the session', placeholder: `Waiting for ${provider}` };
    case 'working': return { title: total ? `Step ${index < 0 ? total : index + 1} of ${total}` : 'Working', detail: total ? steps[index < 0 ? total - 1 : index].text : '', placeholder: `Message ${agent}` };
    case 'needs-you': return { title: needsInput ? `${agent} has a question` : `${agent} needs your permission`, detail: paused, placeholder: 'Answer above to continue' };
    case 'stopping': return { title: 'Stopping', detail: `${provider} is finishing its current action`, placeholder: 'Stopping' };
    case 'ready': return { title: 'Connected', detail: 'Nothing is running', note: ['The session is open. Nothing is running.'], placeholder: `Continue, or tell ${agent} what to change` };
    case 'batch-finished': return { title: total ? `Finished for now · ${done} of ${total} steps` : 'Finished for now', detail: index >= 0 ? `Next: ${steps[index].text}` : 'Nothing is running', note: [`Finished for now${ended}. Nothing is running.`], placeholder: `Continue, or tell ${agent} what to change` };
    case 'interrupted': return { title: `Interrupted${at}`, detail: binding?.state === 'ready' ? 'Continue keeps the same session' : canResume ? 'Resume reconnects the session' : 'Restart keeps the task’s details', note: [`The work was interrupted${ended ? ` at${ended}` : ''}.`], placeholder: binding?.state === 'ready' ? `Continue, or tell ${agent} what to change` : canResume ? 'Resume to send messages' : 'Restart to send messages' };
    case 'failed': return { title: `${provider} stopped unexpectedly`, detail: 'Your task is kept', note: ['Something went wrong.', 'Restart opens a new session for this task.'], placeholder: binding?.state === 'ready' ? `Message ${agent}` : 'Restart to send messages' };
    case 'closed': return { title: `Session closed${at}`, detail: 'Restart keeps the task’s details', note: [`Session closed${clock(binding?.updatedAt)}.${taskStatus === 'in-progress' ? ' The task is still in progress.' : ''}`, 'Its live output wasn’t saved.'], placeholder: 'Restart to send messages' };
    case 'review': return { title: 'Ready for your review', detail: total ? `${done} of ${total} steps` : 'The agent asked for a review', note: ['Check the result, then mark the task complete.'], placeholder: binding?.state === 'ready' ? `Tell ${agent} what to change` : 'Restart to ask for changes' };
    case 'complete': return { title: 'Complete', detail: total ? `${done} of ${total} steps` : 'Nothing is running', note: ['Task complete.'], placeholder: 'This task is complete' };
  }
}

export function formatElapsed(milliseconds: number, precise = true): string {
  const seconds = Math.max(0, Math.floor(milliseconds / 1000));
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  if (!precise) return minutes < 1 ? 'less than a minute' : hours ? `${hours} h ${minutes % 60} min` : `${minutes} min`;
  const pad = (value: number) => String(value).padStart(2, '0');
  return hours ? `${hours}h ${pad(minutes % 60)}m` : minutes ? `${minutes}m ${pad(seconds % 60)}s` : `${seconds}s`;
}
