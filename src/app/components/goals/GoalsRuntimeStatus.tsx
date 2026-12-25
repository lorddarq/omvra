import { Button } from '../ui/button';
import { CircleDot, LoaderCircle } from 'lucide-react';
import type { GoalElement, GoalRuntimeProjection } from '../../types.ts';
import { ReadyIcon, StatusIcon, compactChipClass, isCompletionElement, readinessChipClass, readinessDescription, readinessForElement, readinessLabel, statusChipClass, statusDescription, statusLabel, statusNextStep } from './GoalsPresentation';
import { GoalsRuntimeStatusSection } from './GoalsInspectorSections';
import { getExecutionAttentionState } from '../../utils/attention';

function runtimeLabel(state: string): string {
  return state === 'approval-required' ? 'Needs approval' : state === 'evidence-required' ? 'Needs proof' : state === 'permission-denied' ? 'Not allowed' : state === 'ready' ? 'Ready to start' : state.replaceAll('-', ' ');
}

function runtimeChipClass(state: string): string {
  if (state === 'working') return 'border-blue-200 bg-blue-50 text-blue-700';
  if (state === 'blocked' || state === 'permission-denied') return 'border-red-200 bg-red-50 text-red-700';
  if (state === 'approval-required' || state === 'evidence-required') return 'border-amber-200 bg-amber-50 text-amber-800';
  if (state === 'complete') return 'border-emerald-200 bg-emerald-50 text-emerald-700';
  if (state === 'abandoned') return 'border-slate-300 bg-slate-100 text-[var(--omvra-color-text-body)]';
  return 'border-slate-200 bg-slate-100 text-[var(--omvra-color-text-body)]';
}

function runtimeDescription(state: string): string {
  if (state === 'working') return 'An agent is working on this workflow.';
  if (state === 'blocked') return 'Something is in the way. It needs your help to continue.';
  if (state === 'approval-required') return 'Waiting for someone to approve.';
  if (state === 'evidence-required') return 'Waiting for proof that the work is done.';
  if (state === 'complete') return 'This run is finished. You can run the workflow again.';
  if (state === 'abandoned') return 'This run was given up. You can start the workflow again.';
  return 'This is the latest status of the run.';
}

function workerDelegationDescription(status?: string): string | undefined {
  if (status === 'required') return 'The lead agent needs to start its helpers before the next steps can begin.';
  if (status === 'blocked') return 'The lead agent couldn’t start its helpers. It needs to say how it will continue.';
  if (status === 'fulfilled') return 'The lead agent’s helpers are working or done.';
  return undefined;
}

export function GoalsRuntimeStatus({ element, connected, runtimeProjection, onResetExecution }: { element: GoalElement; connected: boolean; runtimeProjection?: GoalRuntimeProjection | null; onResetExecution?: () => void }) {
  const executionState = runtimeProjection?.execution?.state;
  const attention = executionState ? getExecutionAttentionState(executionState) : undefined;
  return <GoalsRuntimeStatusSection>
    {executionState && <div className="mb-4 border-b border-slate-100 pb-4"><div className="flex items-center gap-1"><span>This run</span><span className={`inline-flex w-fit items-center rounded-full border px-2.5 py-1 text-xs font-semibold capitalize ${compactChipClass(runtimeChipClass(executionState))}`}>{executionState === 'working' ? <LoaderCircle className="mr-1 size-3.5 animate-spin" /> : <CircleDot className="mr-1 size-3.5" />}{attention?.label ?? runtimeLabel(executionState)}</span></div><span className="mt-1 block text-[11px] text-[var(--omvra-color-text-muted)]">{attention?.description ?? runtimeDescription(executionState)}</span>{workerDelegationDescription(runtimeProjection?.execution?.workerDelegationStatus) && <span className="omvra-notice omvra-notice--sm omvra-tone-warning mt-2 block">{workerDelegationDescription(runtimeProjection.execution.workerDelegationStatus)}</span>}{attention && <span className="mt-2 block rounded-md border border-slate-200 bg-slate-50 px-2.5 py-2 text-[11px] text-[var(--omvra-color-text-body)]"><span className="font-semibold text-[var(--omvra-color-text-body)]">Next step: </span>{attention.nextStep}</span>}{onResetExecution && <Button variant="tertiary" size="sm" className="mt-3" type="button" onClick={onResetExecution}>Reset run</Button>}</div>}
    {isCompletionElement(element) ? <><div className="flex items-center gap-1"><span>Status</span><span className={`inline-flex w-fit items-center rounded-full border px-2.5 py-1 text-xs font-semibold capitalize ${compactChipClass(statusChipClass(element.status))}`}><StatusIcon status={element.status} className="mr-1 size-3.5" />{statusLabel(element.status)}</span></div><span className="mt-1 block text-[11px] text-[var(--omvra-color-text-muted)]">{statusDescription(element.status)}</span>{statusNextStep(element.status) && <span className="mt-2 block rounded-md border border-slate-200 bg-slate-50 px-2.5 py-2 text-[11px] font-normal text-[var(--omvra-color-text-body)]"><span className="font-semibold text-[var(--omvra-color-text-body)]">Next step: </span>{statusNextStep(element.status)}</span>}</> : (() => { const readiness = readinessForElement(element, connected); return <><div className="flex items-center gap-1"><span>Setup</span>{readiness === 'ready' ? <span className="inline-flex items-center" title="Ready to use"><ReadyIcon /></span> : <span className={`inline-flex w-fit items-center rounded-full border px-2.5 py-1 text-xs font-semibold capitalize ${readinessChipClass(readiness)}`}><CircleDot className="mr-1 size-3.5" />{readinessLabel(readiness)}</span>}</div><span className="mt-1 block text-[11px] text-[var(--omvra-color-text-muted)]">{readinessDescription(element, readiness)}</span></>; })()}
  </GoalsRuntimeStatusSection>;
}
