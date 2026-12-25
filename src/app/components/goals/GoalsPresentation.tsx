import { AlertTriangle, CheckCircle2, CircleDot, ClipboardCheck, LockKeyhole, MessageSquareText, RotateCcw, ShieldCheck, Sparkles, Target, UserRoundCheck } from 'lucide-react';
import type { GoalElement, GoalElementReadiness, GoalElementType, GoalRuntimeProjection, Person } from '../../types.ts';
import { AgentIcon as Bot } from '../icons/AgentIcon';
import { AttachmentIcon } from '../icons/AttachmentIcon';
import { PuzzlePieceIcon } from '../icons/PuzzlePieceIcon';

const EXECUTION_LOCKED_STATUSES = new Set(['working', 'blocked', 'evidence-required', 'approval-required', 'permission-denied']);
export type GoalRuntimeNodeStatus = GoalElement['status'] | 'ready';

export function compactChipClass(colorClass: string): string {
  return `${colorClass} !gap-0.5 !rounded-full !border !px-1.5 !py-0 !text-[10px] [&>svg]:!mr-0 [&>svg]:!size-2.5`;
}

export function isExecutionLocked(element: GoalElement | undefined): boolean {
  return Boolean(element?.status && EXECUTION_LOCKED_STATUSES.has(element.status));
}

export function nodeClass(type: GoalElementType, connected = true): string {
  if (!connected && type === 'instructions') return 'border-zinc-200 bg-zinc-50 text-[var(--omvra-color-text-secondary)]';
  if (type === 'goal') return 'border-zinc-700 bg-zinc-800 text-white';
  return 'border-[var(--omvra-color-border-default)] bg-[var(--omvra-color-surface-default)] text-[var(--omvra-color-text-primary)]';
}

export function elementIcon(type: GoalElementType) {
  if (type === 'agent') return <Bot className="size-3.5" />;
  if (type === 'goal') return <Sparkles className="size-3.5" />;
  if (type === 'condition') return <CircleDot className="size-3.5" />;
  if (type === 'approval-gate') return <ShieldCheck className="size-3.5" />;
  if (type === 'human-input') return <MessageSquareText className="size-3.5" />;
  if (type === 'retry') return <RotateCcw className="size-3.5" />;
  if (type === 'deliverable') return <PuzzlePieceIcon className="size-3.5" />;
  if (type === 'artifact') return <AttachmentIcon className="size-3.5" />;
  return <Target className="size-3.5" />;
}

export function getAgentForElement(element: GoalElement, people: Person[]): Person | undefined {
  return element.type === 'agent' ? people.find(person => person.id === element.assigneeId) : undefined;
}

export function getElementTitle(element: GoalElement, people: Person[]): string {
  return getAgentForElement(element, people)?.name ?? element.title;
}

export function getElementBody(element: GoalElement, people: Person[]): string | undefined {
  return getAgentForElement(element, people)?.role ?? element.body;
}

export function statusChipClass(status: GoalElement['status']): string {
  if (status === 'complete') return 'border-emerald-200 bg-emerald-50 text-emerald-700';
  if (status === 'working') return 'border-blue-200 bg-blue-50 text-blue-700';
  if (status === 'blocked') return 'border-red-200 bg-red-50 text-red-700';
  if (status === 'evidence-required') return 'border-amber-200 bg-amber-50 text-amber-800';
  if (status === 'approval-required') return 'border-amber-200 bg-amber-50 text-amber-800';
  if (status === 'permission-denied') return 'border-red-200 bg-red-50 text-red-700';
  if (status === 'human-review') return 'border-amber-200 bg-amber-50 text-amber-800';
  return 'border-slate-200 bg-slate-100 text-[var(--omvra-color-text-body)]';
}

export function statusLabel(status: GoalElement['status']): string {
  return status === 'evidence-required' ? 'Needs proof' : status === 'approval-required' ? 'Needs approval' : status === 'permission-denied' ? 'Not allowed' : status === 'human-review' ? 'Needs a person' : status ?? 'Draft';
}

export function statusDescription(status: GoalElement['status']): string {
  return status === 'blocked' ? 'The lead agent stopped here because something is in the way.' : status === 'evidence-required' ? 'This step needs proof before it can hand over its work.' : status === 'approval-required' ? 'Waiting for someone to approve.' : status === 'permission-denied' ? 'The agent isn’t allowed to do this.' : status === 'human-review' ? 'A person needs to check the work before it continues.' : 'The lead agent updates this after it checks the work.';
}

export function statusNextStep(status: GoalElement['status']): string | undefined {
  return status === 'blocked' ? 'Fix what is in the way, then ask the lead agent to check again.' : status === 'evidence-required' ? 'Add the missing proof.' : status === 'approval-required' ? 'Ask the person or agent who approves.' : status === 'permission-denied' ? 'If you agree, allow it in the workflow’s limits or in Settings → Connected apps.' : status === 'human-review' ? 'Check the work, then accept or reject it.' : undefined;
}

export function runtimeStatusForElement(element: GoalElement, runtimeProjection?: GoalRuntimeProjection | null): GoalRuntimeNodeStatus | undefined {
  const state = runtimeProjection?.execution?.state;
  if (!state || !['goal', 'subgoal', 'agent', 'deliverable'].includes(element.type)) return undefined;
  if (state === 'ready') return 'ready';
  if (state === 'working') return 'working';
  if (state === 'blocked') return 'blocked';
  if (state === 'evidence-required') return 'evidence-required';
  if (state === 'approval-required') return 'approval-required';
  if (state === 'permission-denied') return 'permission-denied';
  if (state === 'handoff-pending') return 'human-review';
  if (state === 'complete') return 'complete';
  return undefined;
}

export function readinessForElement(element: GoalElement, connected: boolean): GoalElementReadiness {
  if (element.readiness) return element.readiness;
  if (element.type === 'agent') {
    const configuration = element.agentConfiguration;
    if (!configuration) return element.assigneeId ? 'unavailable' : 'not-ready';
    if (configuration.mode === 'existing') return configuration.assigneeId ? 'ready' : 'unavailable';
    return configuration.requestedName || configuration.autoGenerateName ? (configuration.instructions.trim() ? 'ready' : 'needs-review') : 'not-ready';
  }
  if (element.type === 'instructions') return connected ? 'ready' : 'not-ready';
  if (element.type === 'human-input') return element.humanInputPrompt?.trim() && connected ? 'ready' : 'needs-review';
  if (element.type === 'retry') return element.retryMaxAttempts && connected ? 'ready' : 'needs-review';
  if (element.type === 'deliverable') return element.deliverySpec?.instructions.trim() && connected ? 'ready' : 'needs-review';
  if (element.type === 'artifact') return (element.artifactReferences?.length ?? 0) > 0 && connected ? 'ready' : 'needs-review';
  if (element.type === 'condition') return element.conditionPositiveOutcome && element.conditionNegativeOutcome ? 'ready' : 'needs-review';
  if (element.type === 'approval-gate') return element.policy?.acceptanceActor ? 'ready' : 'needs-review';
  return 'ready';
}

export function readinessLabel(readiness: GoalElementReadiness): string {
  return readiness === 'not-ready' ? 'Not ready' : readiness === 'needs-review' ? 'Needs review' : readiness === 'unavailable' ? 'Unavailable' : 'Ready';
}

export function readinessChipClass(readiness: GoalElementReadiness): string {
  const colorClass = readiness === 'ready' ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : readiness === 'unavailable' ? 'border-red-200 bg-red-50 text-red-700' : readiness === 'needs-review' ? 'border-amber-200 bg-amber-50 text-amber-800' : 'border-slate-200 bg-slate-100 text-[var(--omvra-color-text-body)]';
  return compactChipClass(colorClass);
}

export function ReadyIcon() {
  return <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 16 16" aria-label="Ready" role="img"><title>Ready</title><path d="M8,0C3.6,0,0,3.6,0,8s3.6,8,8,8,8-3.6,8-8S12.4,0,8,0Zm3.707,6.707l-4,4c-.195,.195-.451,.293-.707,.293s-.512-.098-.707-.293l-2-2c-.391-.391-.391-1.023,0-1.414s1.023-.391,1.414,0l1.293,1.293,3.293-3.293c.391-.391,1.023-.391,1.414,0,0,.391,0,1.023-.391,1.414Z" fill="var(--omvra-color-icon-default)" /></svg>;
}

export function readinessDescription(element: GoalElement, readiness: GoalElementReadiness): string {
  if (element.readinessReason) return element.readinessReason;
  if (readiness === 'ready') return 'This is set up.';
  if (element.type === 'agent') return element.agentConfiguration?.mode === 'ephemeral' ? (element.agentConfiguration.instructions.trim() ? 'The lead agent starts this temporary agent.' : 'Write what this agent should do.') : element.agentConfiguration?.spawnIfUnavailable ? 'This agent isn’t available. The lead agent may use a temporary one.' : 'Choose an agent for this step.';
  if (element.type === 'instructions') return 'Connect this to a step.';
  if (element.type === 'human-input') return 'Write the question and connect this to a step.';
  if (element.type === 'retry') return 'Set how many times to try, and connect this to an earlier step.';
  if (element.type === 'deliverable') return 'Describe the result, and connect this to the step that makes it.';
  if (element.type === 'artifact') return 'Add a file or link, and connect this to a step.';
  if (element.type === 'condition') return 'Say what happens for each answer.';
  if (element.type === 'approval-gate') return 'Choose who approves.';
  return 'This isn’t set up yet.';
}

export function isCompletionElement(element: GoalElement): boolean { return element.type === 'goal' || element.type === 'subgoal'; }
export function conditionPositiveLabel(element: GoalElement): string { return element.conditionPositiveLabel ?? element.conditionTrueLabel ?? 'Yes'; }
export function conditionNegativeLabel(element: GoalElement): string { return element.conditionNegativeLabel ?? element.conditionFalseLabel ?? 'No'; }

export function StatusIcon({ status, className = 'size-3' }: { status: GoalElement['status']; className?: string }) {
  if (status === 'blocked' || status === 'permission-denied') return status === 'permission-denied' ? <LockKeyhole className={className} /> : <AlertTriangle className={className} />;
  if (status === 'evidence-required') return <ClipboardCheck className={className} />;
  if (status === 'approval-required') return <ShieldCheck className={className} />;
  if (status === 'human-review') return <UserRoundCheck className={className} />;
  if (status === 'complete') return <CheckCircle2 className={className} />;
  return <CircleDot className={className} />;
}
