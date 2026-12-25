import { NativeCheckbox } from '../ui/native-checkbox';
import type { GoalBudgetMode, GoalElement, GoalPolicy, GoalPolicyDimension, GoalPolicyDimensionOverride, GoalRuntimeProjection } from '../../types.ts';
import type { GoalPolicyV1 } from '../../utils/goalPolicy.ts';
import { GOAL_POLICY_DIMENSIONS, GOAL_POLICY_SAFE_VALUES, legacyDimensionOverride } from '../../utils/goalPolicy.ts';
import { Input } from '../ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select';
import { GoalsPolicySection } from './GoalsPolicySection';

type GoalsPolicyEditorProps = {
  element: GoalElement;
  policyElement: GoalElement;
  effectivePolicy?: Pick<GoalPolicyV1, 'dimensions' | 'acceptance'> | null;
  runtimeProjection: GoalRuntimeProjectionLike | null;
  workspacePolicy?: GoalPolicyV1;
  policyImpact?: { requiresUserConfirmation?: boolean };
  onUpdateElement: (updates: Partial<GoalElement>) => void;
  onUpdatePolicy: (updates: Partial<GoalPolicy>) => void;
  onUpdatePolicyDimension: (dimension: GoalPolicyDimension, updates: GoalPolicyDimensionOverride | undefined) => void;
};

const BUDGET_MODE_LABELS: Record<Exclude<GoalBudgetMode, 'unbounded'>, string> = { 'hard-cap': 'Stop at the limit', 'goal-pool': 'Share across the workflow', 'approval-required': 'Ask before going over' };
const ACCEPTANCE_LABELS: Record<GoalPolicyV1['acceptance']['actor'], string> = { human: 'a person', agentic: 'an agent', both: 'a person and an agent' };

export function GoalsPolicyEditor({ element, policyElement, effectivePolicy, runtimeProjection, workspacePolicy, policyImpact, onUpdateElement, onUpdatePolicy, onUpdatePolicyDimension }: GoalsPolicyEditorProps) {
  return <GoalsPolicySection>
    <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--omvra-color-text-muted)]">Limits and approval</p>
    <p className="mt-1 text-[11px] text-[var(--omvra-color-text-muted)]">Agents must stay within these.</p>
    {runtimeProjection?.execution && <p className="mt-2 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-2 text-[11px] text-[var(--omvra-color-text-body)]">Status: <span className="font-medium text-[var(--omvra-color-text-heading)]">{runtimeProjection.execution.state ?? 'unknown'}</span></p>}
    {runtimeProjection?.lastChange?.errorCode && <p className="omvra-notice omvra-notice--sm omvra-tone-danger mt-2">A change wasn’t saved: <span className="font-semibold">{runtimeProjection.lastChange.errorCode}</span>. The workflow is as it was before.</p>}
    {runtimeProjection?.execution?.reconciliationRequired && <p className="omvra-notice omvra-notice--sm omvra-tone-warning mt-2">Omvra needs to check what already happened before this can continue.</p>}
    {runtimeProjection?.execution?.state === 'approval-required' && <p className="omvra-notice omvra-notice--sm omvra-tone-warning mt-2">Someone needs to approve this before it can continue.</p>}
    {runtimeProjection?.execution?.state === 'blocked' && <p className="omvra-notice omvra-notice--sm omvra-tone-warning mt-2">This is blocked. Check the limits, what it waits for, and whether its agent is available.</p>}
    {runtimeProjection?.agentAvailability?.some(item => !item.available) && <p className="omvra-notice omvra-notice--sm omvra-tone-danger mt-2">An agent isn’t available. Choose another one, or wait until it is.</p>}
    {workspacePolicy && <p className="omvra-notice omvra-notice--sm omvra-tone-info mt-2">These start from Settings → Workflows. Here you can only make them stricter.</p>}
    {policyImpact && <p className="omvra-notice omvra-notice--sm omvra-tone-warning mt-2">This change affects a run in progress. {policyImpact.requiresUserConfirmation ? 'You need to confirm it before the looser limits apply.' : 'Pause the run and check it before you continue.'}</p>}
    {effectivePolicy && <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50/70 p-2.5">
      <p className="text-[11px] font-medium text-[var(--omvra-color-text-body)]">Limits in use</p>
      <div className="mt-2 space-y-1.5">{GOAL_POLICY_DIMENSIONS.map(dimension => { const explicit = policyElement.policy?.dimensions?.[dimension.key] ?? legacyDimensionOverride(policyElement.policy, dimension.key); const effective = effectivePolicy.dimensions[dimension.key]; const value = effective.constrained ? `${BUDGET_MODE_LABELS[effective.mode]} · ${effective.value} ${unitLabel(dimension.unit)}` : 'No limit'; return <div key={dimension.key} className="flex items-center justify-between gap-2 text-[11px]"><span className="text-[var(--omvra-color-text-secondary)]">{dimension.label}</span><span className="text-right text-[var(--omvra-color-text-body)]"><span>{value}</span><span className="ml-1 text-[var(--omvra-color-text-muted)]">· {explicit ? 'Set here' : 'From Settings'}</span></span></div>; })}</div>
      <p className="mt-2 text-[11px] text-[var(--omvra-color-text-secondary)]">Approved by: <span className="font-medium text-[var(--omvra-color-text-body)]">{ACCEPTANCE_LABELS[effectivePolicy.acceptance.actor]}</span><span className="ml-1 text-[var(--omvra-color-text-muted)]">· {policyElement.policy?.acceptanceActor ? 'Set here' : 'From Settings'}</span></p>
    </div>}
    {policyElement.type === 'goal' && <div className="mt-3 space-y-3">
      <p className="text-[11px] font-medium text-[var(--omvra-color-text-secondary)]">Limits for this workflow</p>
      {GOAL_POLICY_DIMENSIONS.map(dimension => { const explicit = policyElement.policy?.dimensions?.[dimension.key]; const mode = explicit?.constrained === false ? 'unbounded' : explicit?.mode ?? '__default__'; const value = explicit?.constrained === true ? explicit.value : ''; return <div key={dimension.key} className="rounded-lg border border-slate-200 p-2.5"><label className="block text-xs font-medium text-[var(--omvra-color-text-body)]">{dimension.label}<Select value={mode} onValueChange={nextMode => { if (nextMode === '__default__') onUpdatePolicyDimension(dimension.key, undefined); else if (nextMode === 'unbounded') onUpdatePolicyDimension(dimension.key, { constrained: false }); else onUpdatePolicyDimension(dimension.key, { constrained: true, mode: nextMode as Exclude<GoalBudgetMode, 'unbounded'>, value: explicit?.constrained === true ? explicit.value : GOAL_POLICY_SAFE_VALUES[dimension.key], unit: dimension.unit }); }}><SelectTrigger className="mt-1"><SelectValue placeholder="Use the one from Settings" /></SelectTrigger><SelectContent><SelectItem value="__default__">Use the one from Settings</SelectItem><SelectItem value="hard-cap">Stop at the limit</SelectItem><SelectItem value="goal-pool">Share across the workflow</SelectItem><SelectItem value="approval-required">Ask before going over</SelectItem><SelectItem value="unbounded">No limit</SelectItem></SelectContent></Select></label>{explicit?.constrained === true && <div className="mt-2 flex items-center gap-2"><Input type="number" min="0.01" step={dimension.key === 'financial' ? '0.01' : '1'} value={value} onChange={event => { const next = Number(event.target.value); if (Number.isFinite(next) && next > 0 && (dimension.key === 'financial' || Number.isInteger(next))) onUpdatePolicyDimension(dimension.key, { ...explicit, value: next, unit: dimension.unit }); }} aria-label={`${dimension.label} limit`} /><span className="text-[11px] text-[var(--omvra-color-text-muted)]">{unitLabel(dimension.unit)}</span></div>}<span className="mt-1 block text-[11px] text-[var(--omvra-color-text-muted)]">Leave this empty to use the limit from Settings.</span></div>; })}
    </div>}
    <label className="mt-3 block text-xs font-medium text-[var(--omvra-color-text-body)]">{element.type === 'approval-gate' ? 'Who approves' : 'Who accepts the result'}<Select value={policyElement.policy?.acceptanceActor ?? '__default__'} onValueChange={value => onUpdatePolicy({ acceptanceActor: value === '__default__' ? undefined : value as GoalPolicy['acceptanceActor'] })}><SelectTrigger className="mt-1"><SelectValue placeholder="Use the workflow’s choice" /></SelectTrigger><SelectContent><SelectItem value="__default__">Use the workflow’s choice</SelectItem><SelectItem value="human">A person</SelectItem><SelectItem value="agentic">An agent</SelectItem><SelectItem value="both">Both</SelectItem></SelectContent></Select></label>
    {element.type === 'approval-gate' && <label className="mt-3 flex items-center gap-2 text-xs font-medium text-[var(--omvra-color-text-body)]"><NativeCheckbox checked={element.approvalEvidenceRequired !== false} onChange={event => onUpdateElement({ approvalEvidenceRequired: event.target.checked })} /> Ask for proof before approval</label>}
    <label className="mt-3 block text-xs font-medium text-[var(--omvra-color-text-body)]">Limit on retries<Select value={policyElement.policy?.retryBudgetMode ?? '__default__'} onValueChange={value => onUpdatePolicy({ retryBudgetMode: value === '__default__' ? undefined : value as GoalBudgetMode })}><SelectTrigger className="mt-1"><SelectValue placeholder="Use the workflow’s choice" /></SelectTrigger><SelectContent><SelectItem value="__default__">Use the workflow’s choice</SelectItem><SelectItem value="hard-cap">Stop at the limit</SelectItem><SelectItem value="goal-pool">Share across the workflow</SelectItem><SelectItem value="approval-required">Ask before going over</SelectItem><SelectItem value="unbounded">No limit</SelectItem></SelectContent></Select></label>
    {policyElement.policy?.retryBudgetMode !== 'unbounded' && <label className="mt-3 block text-xs font-medium text-[var(--omvra-color-text-body)]">Most retries<Input type="number" min={1} step={1} value={policyElement.policy?.maxRetries ?? ''} onChange={event => onUpdatePolicy({ maxRetries: event.target.value === '' ? undefined : Math.max(1, Math.floor(Number(event.target.value))) })} className="mt-1" aria-describedby="max-retries-help" /><span id="max-retries-help" className="mt-1 block text-[11px] font-normal text-[var(--omvra-color-text-muted)]">Use a whole number. Choose No limit to remove it.</span></label>}
  </GoalsPolicySection>;
}

/** The stored unit of the concurrency limit is `loops`; people read it as runs. */
const unitLabel = (unit: GoalPolicyDimensionOverride['unit']) => unit === 'loops' ? 'runs' : unit;

type GoalRuntimeProjectionLike = { execution?: GoalRuntimeProjection['execution']; policyRevision?: number; agentAvailability?: GoalRuntimeProjection['agentAvailability']; lastChange?: GoalRuntimeProjection['lastChange'] };
