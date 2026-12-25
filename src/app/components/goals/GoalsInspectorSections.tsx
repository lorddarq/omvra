import { Textarea } from '../ui/textarea';
import { NativeSelect } from '../ui/native-select';
import { NativeCheckbox } from '../ui/native-checkbox';
import { Button } from '../ui/button';
import type { ReactNode } from 'react';
import { Input } from '../ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select';
import { LinkIcon as Link2 } from '../icons/LinkIcon';
import type { GoalAgentConfiguration, GoalAgentMode, GoalElement, GoalRecord, GoalRetryExhaustionPolicy, Person, TimelineSwimlane } from '../../types.ts';
import type { GoalSchedule, GoalScheduleOccurrence } from '../../types.ts';
import { scheduleStatus } from '../../utils/goalSchedules.ts';

interface GoalsAgentSectionProps {
  element?: GoalElement;
  people: Person[];
  selectedAgent?: Person;
  selectedAgentMissing: boolean;
  selectedAgentConfiguration?: GoalAgentConfiguration;
  selectedAgentMode?: GoalAgentMode;
  onUpdateConfiguration: (updates: Partial<GoalAgentConfiguration>) => void;
}

export function GoalsAgentSection({ element, people, selectedAgent, selectedAgentMissing, selectedAgentConfiguration, selectedAgentMode, onUpdateConfiguration }: GoalsAgentSectionProps) {
  if (!element || element.type !== 'agent') return null;
  return <section className="mt-5 border-t border-slate-100 pt-4">
    <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--omvra-color-text-muted)]">Instructions</p>
    <label className="mt-3 block text-sm font-medium text-[var(--omvra-color-text-body)]">What this agent must do
      <Textarea className="mt-1 resize-y" value={selectedAgentConfiguration?.instructions ?? ''} onChange={event => onUpdateConfiguration({ instructions: event.target.value })} rows={8} autoFocus={false} placeholder="Say what to do, what to leave alone and what the result should be." />
    </label>
    <p className="mt-2 text-[11px] text-[var(--omvra-color-text-muted)]">The agent gets these on top of its own profile.</p>
    <label className="mt-3 flex items-start gap-2 text-xs font-medium text-[var(--omvra-color-text-body)]"><NativeCheckbox className="mt-0.5" checked={selectedAgentConfiguration?.workAsSubagent === true} onChange={event => onUpdateConfiguration({ workAsSubagent: event.target.checked })} /> <span>Let the lead agent start a helper for this<span className="mt-1 block text-[11px] font-normal text-[var(--omvra-color-text-muted)]">The lead agent starts and looks after the helper in its own app. Omvra doesn’t start it.</span></span></label>
    <div className="mt-5 border-t border-slate-100 pt-4">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--omvra-color-text-muted)]">Agent setup</p>
      <label className="mt-3 block text-xs font-medium text-[var(--omvra-color-text-body)]">Which agent
        <Select value={selectedAgentMode} onValueChange={value => onUpdateConfiguration({ mode: value as GoalAgentMode, ...(value === 'existing' ? { requestedName: undefined, requestedType: undefined } : { assigneeId: undefined }) })}>
          <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
          <SelectContent><SelectItem value="existing">One of your agents</SelectItem><SelectItem value="ephemeral">A temporary agent</SelectItem></SelectContent>
        </Select>
      </label>
      {selectedAgentMode === 'existing' ? <>
        <label className="mt-3 block text-xs font-medium text-[var(--omvra-color-text-body)]">Agent
          <Select value={selectedAgentConfiguration?.assigneeId ?? element.assigneeId ?? '__none__'} onValueChange={value => onUpdateConfiguration({ assigneeId: value === '__none__' ? undefined : value })}>
            <SelectTrigger className="mt-1"><SelectValue placeholder="Select an agent" /></SelectTrigger>
            <SelectContent><SelectItem value="__none__">Select an agent</SelectItem>{people.filter(person => person.kind === 'agentic').map(person => <SelectItem key={person.id} value={person.id}>{person.name} · {person.role}</SelectItem>)}</SelectContent>
          </Select>
        </label>
        {selectedAgent && <p className="mt-2 rounded-md bg-slate-50 px-2.5 py-2 text-[11px] text-[var(--omvra-color-text-secondary)]">When it starts, it gets: {selectedAgent.agentInstructions ? 'its behaviour' : 'no behaviour'} + {selectedAgent.agentOperationalInstructions ? 'its operational instructions' : 'no operational instructions'}.</p>}
        {selectedAgentMissing && <p role="alert" className="omvra-notice omvra-notice--sm omvra-tone-warning mt-2">Choose an agent before this step can start.</p>}
        <label className="mt-3 flex items-center gap-2 text-xs font-medium text-[var(--omvra-color-text-body)]"><NativeCheckbox checked={selectedAgentConfiguration?.spawnIfUnavailable === true} onChange={event => onUpdateConfiguration({ spawnIfUnavailable: event.target.checked })} /> Use a temporary agent if this one isn’t available</label>
      </> : <>
        <label className="mt-3 flex items-start gap-2 text-xs font-medium text-[var(--omvra-color-text-body)]"><NativeCheckbox className="mt-0.5" checked={selectedAgentConfiguration?.autoGenerateName === true} onChange={event => onUpdateConfiguration({ autoGenerateName: event.target.checked, ...(event.target.checked ? { requestedName: undefined } : {}) })} /> <span>Let the lead agent choose the name<span className="mt-1 block text-[11px] font-normal text-[var(--omvra-color-text-muted)]">Handy when the job matters more than the name.</span></span></label>
        <label className="mt-3 block text-xs font-medium text-[var(--omvra-color-text-body)]">What kind of agent<Input value={selectedAgentConfiguration?.requestedType ?? ''} onChange={event => onUpdateConfiguration({ requestedType: event.target.value || undefined })} className="mt-1" placeholder="e.g. accessibility researcher" /></label>
      </>}
    </div>
    <p className="mt-3 text-[11px] text-[var(--omvra-color-text-muted)]">A temporary agent knows only its job and these instructions. Your own agents also bring their profile.</p>
  </section>;
}

interface GoalsControlFlowSectionProps {
  element?: GoalElement;
  retryTargetTitle?: string;
  onUpdateElement: (updates: Partial<GoalElement>) => void;
}

export function GoalsControlFlowSection({ element, retryTargetTitle, onUpdateElement }: GoalsControlFlowSectionProps) {
  if (!element || (element.type !== 'human-input' && element.type !== 'retry')) return null;
  if (element.type === 'human-input') return <section className="mt-5 border-t border-slate-100 pt-4">
    <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--omvra-color-text-muted)]">Question for a person</p>
    <label className="mt-3 block text-xs font-medium text-[var(--omvra-color-text-body)]">Question<Textarea className="mt-1 resize-y" value={element.humanInputPrompt ?? ''} onChange={event => onUpdateElement({ humanInputPrompt: event.target.value })} rows={4} placeholder="What should the agent ask?" /></label>
    <p className="mt-2 text-[11px] text-[var(--omvra-color-text-muted)]">The workflow waits here for an answer, then continues.</p>
  </section>;
  return <section className="mt-5 border-t border-slate-100 pt-4">
    <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--omvra-color-text-muted)]">Try again</p>
    <label className="mt-3 block text-xs font-medium text-[var(--omvra-color-text-body)]">How many times
      <Input type="number" min={1} step={1} value={element.retryMaxAttempts ?? ''} onChange={event => { const value = Number(event.target.value); onUpdateElement({ retryMaxAttempts: Number.isFinite(value) && value > 0 ? Math.floor(value) : undefined }); }} className="mt-1" aria-describedby="retry-attempts-help" />
      <span id="retry-attempts-help" className="mt-1 block text-[11px] font-normal text-[var(--omvra-color-text-muted)]">Draw a line from here to the step it should go back to.</span>
    </label>
    <label className="mt-3 block text-xs font-medium text-[var(--omvra-color-text-body)]">If it still doesn’t work
      <Select value={element.retryExhaustionPolicy ?? 'human-review'} onValueChange={value => onUpdateElement({ retryExhaustionPolicy: value as GoalRetryExhaustionPolicy })}>
        <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
        <SelectContent><SelectItem value="human-review">Ask a person</SelectItem><SelectItem value="fail-goal">Stop the workflow</SelectItem></SelectContent>
      </Select>
    </label>
    <div className="mt-3 rounded-md bg-zinc-50 px-2.5 py-2 text-[11px] text-[var(--omvra-color-text-body)]"><span className="font-semibold">Goes back to:</span> {retryTargetTitle ?? 'Connect this to an earlier step.'}</div>
  </section>;
}

export function GoalsRequirementsSection({ goal, element }: { goal?: GoalRecord; element?: GoalElement }) {
  const inputs = [...(goal?.inputs ?? []), ...(element?.inputs ?? [])];
  const capabilities = [...(goal?.capabilities ?? []), ...(element?.capabilities ?? [])];
  if (inputs.length === 0 && capabilities.length === 0) return null;
  return <section className="mt-5 border-t border-slate-100 pt-4">
    <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--omvra-color-text-muted)]">What this needs</p>
    <p className="mt-1 text-[11px] text-[var(--omvra-color-text-muted)]">Omvra checks these before the workflow starts. File contents and passwords are never shown here.</p>
    <div className="mt-3 space-y-2">
      {inputs.map(input => <div key={`input-${input.id}`} className="rounded-md bg-slate-50 px-2.5 py-2"><p className="text-xs font-medium text-[var(--omvra-color-text-body)]">Needs · {input.label ?? input.id}</p><p className="mt-0.5 text-[11px] capitalize text-[var(--omvra-color-text-muted)]">{input.kind.replace('-', ' ')} · {input.scope}{input.required === false ? ' · optional' : ''}</p></div>)}
      {capabilities.map(capability => <div key={`capability-${capability.id}`} className="rounded-md bg-slate-50 px-2.5 py-2"><p className="text-xs font-medium text-[var(--omvra-color-text-body)]">Ability · {capability.label ?? capability.capabilityId}</p><p className="mt-0.5 text-[11px] text-[var(--omvra-color-text-muted)]">{capability.source ?? 'any source'}{capability.version ? ` · ${capability.version}` : ''} · {capability.permission ?? 'permission unknown'}</p></div>)}
    </div>
  </section>;
}

export function GoalsProjectBindingsSection({ goal, projects }: { goal?: GoalRecord; projects: TimelineSwimlane[] }) {
  const bindings = goal?.projectBindings ?? [];
  const projectById = new Map(projects.map(project => [project.id, project]));
  return <section className="mt-5 border-t border-slate-100 pt-4">
    <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--omvra-color-text-muted)]">Projects</p>
    {bindings.length === 0 ? <p className="mt-2 rounded-md border border-dashed border-slate-200 px-2.5 py-2 text-[11px] text-[var(--omvra-color-text-muted)]">This workflow isn’t linked to a project.</p> : <div className="mt-3 space-y-2">{bindings.map(binding => {
      const project = projectById.get(binding.projectId);
      const state = binding.projection?.state ?? (project ? 'active' : 'stale-project');
      return <div key={binding.id} className={`rounded-md px-2.5 py-2 ${state === 'active' ? 'bg-slate-50' : 'bg-amber-50'}`}>
        <p className="text-xs font-medium text-[var(--omvra-color-text-body)]">{project?.name ?? binding.projection?.name ?? binding.projectId}</p>
        <p className="mt-0.5 text-[11px] capitalize text-[var(--omvra-color-text-muted)]">{binding.role} · {state.replace('-', ' ')}{project?.description ? ` · ${project.description}` : ''}</p>
      </div>;
    })}</div>}
  </section>;
}

interface GoalsConnectionsSectionProps {
  element: GoalElement;
  connections: GoalElement[];
  elements: GoalElement[];
  onDeleteConnection: (connectionId: string) => void;
}

export function GoalsConnectionsSection({ element, connections, elements, onDeleteConnection }: GoalsConnectionsSectionProps) {
  return <section className="mt-5 border-t border-slate-100 pt-4">
    <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--omvra-color-text-muted)]">Connections</p>
    {connections.length === 0 ? <p className="mt-2 text-[11px] text-[var(--omvra-color-text-muted)]">Nothing connected yet.</p> : <div className="mt-2 space-y-2">{connections.map(connection => {
      const isSource = connection.sourceId === element.id;
      const otherId = isSource ? connection.targetId : connection.sourceId;
      const other = elements.find(candidate => candidate.id === otherId);
      const branch = connection.conditionBranch ? ` · ${connection.conditionBranch}` : '';
      return <div key={connection.id} className="flex items-center justify-between gap-2 rounded-md border border-slate-200 px-2.5 py-2"><span className="min-w-0"><span className="block truncate text-xs font-medium text-[var(--omvra-color-text-body)]">{isSource ? 'To' : 'From'} · {other?.title ?? 'Missing step'}</span><span className="block truncate text-[11px] capitalize text-[var(--omvra-color-text-muted)]">{connection.title}{branch}</span></span><Button variant="ghost" size="icon-sm" type="button" onClick={() => onDeleteConnection(connection.id)} aria-label={`Remove connection ${connection.title}`} title="Remove connection"><Link2 className="size-3.5 rotate-45" /></Button></div>;
    })}</div>}
  </section>;
}

interface GoalsConditionSectionProps {
  element?: GoalElement;
  positiveLabel: string;
  negativeLabel: string;
  onUpdateElement: (updates: Partial<GoalElement>) => void;
}

export function GoalsConditionSection({ element, positiveLabel, negativeLabel, onUpdateElement }: GoalsConditionSectionProps) {
  if (!element || element.type !== 'condition') return null;
  return <section className="mt-5 border-t border-slate-100 pt-4">
    <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--omvra-color-text-muted)]">Branches</p>
    <div className="mt-3 rounded-lg bg-zinc-50 p-3">
      <p className="text-[11px] font-semibold text-[var(--omvra-color-text-body)]">If yes</p>
      <label className="mt-2 block text-xs font-medium text-[var(--omvra-color-text-body)]">Branch name<Input value={positiveLabel} onChange={event => onUpdateElement({ conditionPositiveLabel: event.target.value })} className="mt-1" /></label>
      <label className="mt-2 block text-xs font-medium text-[var(--omvra-color-text-body)]">Outcome<Textarea className="mt-1 resize-y" value={element.conditionPositiveOutcome ?? ''} onChange={event => onUpdateElement({ conditionPositiveOutcome: event.target.value })} rows={2} placeholder="What happens when the answer is yes?" /></label>
    </div>
    <div className="mt-3 rounded-lg bg-zinc-50 p-3">
      <p className="text-[11px] font-semibold text-[var(--omvra-color-text-body)]">If no</p>
      <label className="mt-2 block text-xs font-medium text-[var(--omvra-color-text-body)]">Branch name<Input value={negativeLabel} onChange={event => onUpdateElement({ conditionNegativeLabel: event.target.value })} className="mt-1" /></label>
      <label className="mt-2 block text-xs font-medium text-[var(--omvra-color-text-body)]">Outcome<Textarea className="mt-1 resize-y" value={element.conditionNegativeOutcome ?? ''} onChange={event => onUpdateElement({ conditionNegativeOutcome: event.target.value })} rows={2} placeholder="What happens when the answer is no?" /></label>
    </div>
    <p className="mt-2 text-[11px] font-normal text-[var(--omvra-color-text-muted)]">Give each answer a name, then connect each to its own next step.</p>
  </section>;
}

interface GoalsScheduleSectionProps {
  schedule?: GoalSchedule;
  latestOccurrence?: GoalScheduleOccurrence;
  onCreate: () => void;
  onUpdate: (updates: Partial<GoalSchedule> | { rule: Partial<GoalSchedule['rule']> }) => void;
  onDelete: () => void;
}

export function GoalsScheduleSection({ schedule, latestOccurrence, onCreate, onUpdate, onDelete }: GoalsScheduleSectionProps) {
  return <section className="mt-5 border-t border-slate-100 pt-4">
    <div className="flex items-center justify-between gap-2"><div><p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--omvra-color-text-muted)]">Schedule</p><p className="mt-1 text-[11px] text-[var(--omvra-color-text-muted)]">Run this workflow on a date, or again and again.</p></div>{!schedule && <Button variant="link" type="button" onClick={onCreate}>Add</Button>}</div>
    {schedule ? <div className="mt-3 space-y-3">
      <label className="flex items-center gap-2 text-xs font-medium text-[var(--omvra-color-text-body)]"><NativeCheckbox checked={schedule.enabled} onChange={event => onUpdate({ enabled: event.target.checked })} /> Enabled</label>
      <label className="block text-xs font-medium text-[var(--omvra-color-text-body)]">How often<NativeSelect className="mt-1" value={schedule.rule.mode} onChange={event => onUpdate({ rule: { mode: event.target.value as GoalSchedule['rule']['mode'] } })}><option value="one-time">Once</option><option value="recurring">Repeats</option></NativeSelect></label>
      {schedule.rule.mode === 'recurring' && <label className="block text-xs font-medium text-[var(--omvra-color-text-body)]">Repeats every<NativeSelect className="mt-1" value={schedule.rule.frequency ?? 'weekly'} onChange={event => onUpdate({ rule: { frequency: event.target.value as 'weekly' | 'monthly' } })}><option value="weekly">Week</option><option value="monthly">Month</option></NativeSelect></label>}
      {schedule.rule.mode === 'recurring' && schedule.rule.frequency === 'weekly' && <label className="block text-xs font-medium text-[var(--omvra-color-text-body)]">Day of week<NativeSelect className="mt-1" value={schedule.rule.dayOfWeek ?? 1} onChange={event => onUpdate({ rule: { dayOfWeek: Number(event.target.value) } })}>{['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'].map((day, index) => <option key={day} value={index}>{day}</option>)}</NativeSelect></label>}
      {schedule.rule.mode === 'recurring' && schedule.rule.frequency === 'monthly' && <label className="block text-xs font-medium text-[var(--omvra-color-text-body)]">Day of month<Input type="number" min={1} max={31} value={schedule.rule.dayOfMonth ?? 1} onChange={event => onUpdate({ rule: { dayOfMonth: Math.min(31, Math.max(1, Number(event.target.value) || 1)) } })} className="mt-1" /></label>}
      {schedule.rule.mode === 'one-time' && <label className="block text-xs font-medium text-[var(--omvra-color-text-body)]">Date<Input type="date" value={schedule.rule.date ?? ''} onChange={event => onUpdate({ rule: { date: event.target.value } })} className="mt-1" /></label>}
      <label className="block text-xs font-medium text-[var(--omvra-color-text-body)]">Time<Input type="time" value={schedule.rule.time} onChange={event => onUpdate({ rule: { time: event.target.value } })} className="mt-1" /></label>
      <label className="block text-xs font-medium text-[var(--omvra-color-text-body)]">Which data to use on a retry<NativeSelect className="mt-1" value={schedule.temporalMode} onChange={event => onUpdate({ temporalMode: event.target.value as GoalSchedule['temporalMode'] })}><option value="anchored">The same data as the first try</option><option value="latest">The latest data</option></NativeSelect></label>
      <div className="rounded-md bg-slate-50 px-2.5 py-2 text-[11px] text-[var(--omvra-color-text-secondary)]"><span className="font-semibold text-[var(--omvra-color-text-body)]">Timezone:</span> {schedule.timezone}<br /><span className="font-semibold text-[var(--omvra-color-text-body)]">Status:</span> {scheduleStatus(schedule)}</div>
      {latestOccurrence && <div className="rounded-md border border-slate-200 bg-card px-2.5 py-2 text-[11px] text-[var(--omvra-color-text-secondary)]"><span className="font-semibold text-[var(--omvra-color-text-body)]">Last run:</span> {latestOccurrence.state.replace(/-/g, ' ')} · {latestOccurrence.attempts} attempt{latestOccurrence.attempts === 1 ? '' : 's'}<br /><span className="font-semibold text-[var(--omvra-color-text-body)]">Scheduled for:</span> {latestOccurrence.scheduledFor}{latestOccurrence.error && <><br /><span className="font-semibold text-red-700">Outcome:</span> {latestOccurrence.error}</>}</div>}
      <div className="grid grid-cols-2 gap-2"><label className="block text-xs font-medium text-[var(--omvra-color-text-body)]">Starts<Input className="mt-1" type="date" value={schedule.startsAt?.slice(0, 10) ?? ''} onChange={event => onUpdate({ startsAt: event.target.value || undefined })} /></label><label className="block text-xs font-medium text-[var(--omvra-color-text-body)]">Ends<Input className="mt-1" type="date" value={schedule.endsAt?.slice(0, 10) ?? ''} onChange={event => onUpdate({ endsAt: event.target.value || undefined })} /></label></div>
      <Button variant="destructive-subtle" size="sm" type="button" onClick={onDelete}>Remove schedule</Button>
    </div> : <p className="mt-3 rounded-md border border-dashed border-slate-200 px-2.5 py-2 text-[11px] text-[var(--omvra-color-text-muted)]">No schedule. You start this workflow yourself.</p>}
  </section>;
}

export function GoalsDeliverableSection({ children }: { children: ReactNode }) {
  return <section className="mt-5 border-t border-slate-100 pt-4">{children}</section>;
}

export function GoalsArtifactSection({ children }: { children: ReactNode }) {
  return <section className="mt-5 border-t border-slate-100 pt-4">{children}</section>;
}

export function GoalsRuntimeStatusSection({ children }: { children: ReactNode }) {
  return <section className="mt-4 text-xs font-medium text-[var(--omvra-color-text-body)]">{children}</section>;
}
