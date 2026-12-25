import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { ChevronRight } from 'lucide-react';
import { toast } from 'sonner';
import { buildAgentEntries, buildAgentsReport, formatSince, groupAgents, SESSION_GROUPS, type AgentEntry, type AgentsReport, type SessionGroupId } from '../../domain/agents';
import { countOf, type HistoryState } from '../../domain/allocationReport';
import { DEFAULT_PERSON_ROLE, getLoad, getTasksLedBy, isFinished, isOverCapacity, type LoadStatuses } from '../../domain/people';
import type { AgentsViewState } from '../../hooks/useViewState';
import type { PersonUpdates } from '../../hooks/usePeopleActions';
import { useWorkspaceFigures } from '../../hooks/useWorkspaceFigures';
import type { GoalRecord, Person, ProjectMilestone, StatusColumn, Task, TimelineSwimlane } from '../../types';
import { buildAgentMarkdown } from '../../utils/agentMarkdown';
import { agentReportSetup } from '../../utils/agentPdfExport';
import { AGENT_PROVIDER_LABELS, readAgentPreferences } from '../../utils/agentPreferences';
import { exportAgentProfiles } from '../../utils/exportAgentProfiles';
import { saveMarkdownFile } from '../../utils/saveMarkdownFile';
import { AgentInstructionFields } from '../AgentInstructionFields';
import { AgentPreferenceFields } from '../AgentPreferenceFields';
import { useAgentSessionSupervisor, type SessionDockItem } from '../AgentSessionSupervisor';
import { ImportAgentsDialog, type AgentImportResult } from '../dialogs/ImportAgentsDialog';
import { AddPersonDialog, DeletePersonDialog } from '../dialogs/PersonDialogs';
import { ReportDialog } from '../dialogs/ReportDialog';
import { EmptyStateCard } from '../EmptyStateCard';
import { EMPTY_STATES } from '../emptyStates';
import { FilterSelect } from '../FilterSelect';
import { DesktopArrowDownIcon } from '../icons/DesktopArrowDownIcon';
import { ProviderIcon } from '../icons/ProviderIcons';
import { TrashIcon } from '../icons/TrashIcon';
import { MarkdownContent } from '../MarkdownContent';
import { OverflowActionMenu } from '../OverflowActionMenu';
import { ContributorAvatar } from '../PersonAvatar';
import { RoundAddButton } from '../RoundAddButton';
import { SessionPeek } from '../session/SessionPeek';
import { SessionStatusIcon } from '../statuses/AppStatusBar';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Label } from '../ui/label';
import { Popover, PopoverAnchor, PopoverContent } from '../ui/popover';
import { SearchInput } from '../ui/search-input';
import { SelectItem } from '../ui/select';
import { Switch } from '../ui/switch';
import { moveInList } from '../ViewList';

type Entry = AgentEntry<SessionDockItem>;
type OpenDialog = { kind: 'add' } | { kind: 'import'; target?: Person } | { kind: 'delete'; person: Person } | { kind: 'report'; agentId?: string };
const MAX_WORK = 30;

interface AgentsViewProps {
  people: Person[];
  tasks: Task[];
  projects: TimelineSwimlane[];
  milestones: ProjectMilestone[];
  statusColumns: StatusColumn[];
  loadStatuses: LoadStatuses;
  initialState: AgentsViewState;
  onStateChange: (state: AgentsViewState) => void;
  onAddPerson: (person: Omit<Person, 'id'>) => string;
  onUpdatePerson: (personId: string, updates: PersonUpdates) => void;
  onDeletePerson: (personId: string, handOverTo?: string) => boolean;
}

export function AgentsView({
  people, tasks, projects, milestones, statusColumns, loadStatuses, initialState, onStateChange, onAddPerson, onUpdatePerson, onDeletePerson,
}: AgentsViewProps) {
  const { sessions, sessionsStatus, openSessionInPlace, inPlaceTaskId, closeInPlace, setInPlaceHost } = useAgentSessionSupervisor();
  const goals = useGoals();
  const [selectedId, setSelectedId] = useState(initialState.selectedAgentId);
  const [query, setQuery] = useState('');
  const [dialog, setDialog] = useState<OpenDialog | null>(null);
  // What was typed stays when someone looks at another agent.
  const [drafts, setDrafts] = useState<Record<string, PersonUpdates | undefined>>({});
  const headingRef = useRef<HTMLHeadingElement>(null);
  const editRef = useRef<HTMLButtonElement>(null);
  const focusProfile = useRef(false);
  const { figures, history, work, today, retry } = useWorkspaceFigures({
    tasks, projects, milestones, people, statusColumns, revision: sessions.map(({ binding }) => `${binding.id}:${binding.state}:${binding.turn?.state}`).join(),
  });

  const entries = buildAgentEntries({ people, sessions, work, goals, projects });
  const isKnown = sessionsStatus === 'ready';
  const everyone = groupAgents(entries, '', isKnown).flatMap(group => group.agents);
  const groups = groupAgents(entries, query, isKnown);
  // A saved agent can be gone by now. Then the first one shows.
  const selected = everyone.find(entry => entry.agent.id === selectedId) ?? everyone[0];
  const buildReport = (agentId?: string) => buildAgentsReport({ agentId, people, tasks, projects, milestones, statusColumns, figures, history, work, today });
  // The same figures as on the page when it opened, so a report does not change while someone sets it up.
  const reportSetup = useMemo(() => (dialog?.kind === 'report' ? agentReportSetup(everyone.map(entry => entry.agent), buildReport) : null), [dialog, history]);

  const select = (agentId: string) => {
    closeInPlace();
    setSelectedId(agentId);
    onStateChange({ selectedAgentId: agentId });
  };
  const setDraft = (agentId: string, draft?: PersonUpdates) => setDrafts(previous => ({ ...previous, [agentId]: draft }));
  const focusSoon = (ref: { current: HTMLElement | null }) => requestAnimationFrame(() => ref.current?.focus());
  const onCloseAutoFocus = (event: Event) => {
    if (!focusProfile.current) return;
    focusProfile.current = false;
    event.preventDefault();
    headingRef.current?.focus();
  };
  const finishImport = ({ updates, added }: AgentImportResult) => {
    updates.forEach(item => { onUpdatePerson(item.id, item.updates); setDraft(item.id); });
    const ids = added.map(item => onAddPerson(item));
    select(ids[0] ?? updates[0].id);
    setQuery('');
    focusProfile.current = true;
    setDialog(null);
    toast.success(`${countOf(updates.length + added.length, 'agent')} imported`, { description: `${added.length} added, ${updates.length} updated. Tasks and history stay as they were.` });
  };
  const goalNote = (person: Person) => {
    const linked = goals.filter(goal => goal.elements?.some(element => element.assigneeId === person.id));
    return linked.length === 0 ? undefined : `${countOf(linked.length, 'workflow')} ${linked.length === 1 ? 'has' : 'have'} steps for ${person.name}, which will need another agent: ${linked.slice(0, 3).map(goal => goal.title).join(', ')}${linked.length > 3 ? ` and ${linked.length - 3} more` : ''}.`;
  };

  return (
    <div className="people-view">
      {selected && (
        <nav className="people-list" aria-label="Agents" onKeyDown={moveInList}>
          <SearchInput className="!h-9" value={query} placeholder="Search agents" aria-label="Search agents" onChange={event => setQuery(event.target.value)} />
          <div className="people-list-scroll">
            {!isKnown && <p className="people-no-match" role="status">{sessionsStatus === 'loading' ? 'Finding out who is working…' : 'Omvra can’t see who is working right now. It keeps trying.'}</p>}
            {groups.map(group => (
              <section key={group.id} aria-labelledby={`agents-group-${group.id}`}>
                <h2 id={`agents-group-${group.id}`} className="people-list-heading">{group.label} <span>{group.agents.length}</span></h2>
                <ul>
                  {group.agents.map(({ agent, badge }) => (
                    <li key={agent.id}>
                      <button type="button" className="people-person" aria-current={agent.id === selected.agent.id || undefined} onClick={() => select(agent.id)}>
                        <AgentAvatar agent={agent} />
                        <span className="min-w-0 flex-1">
                          <span className="people-person-name">{agent.name}</span>
                          <span className="people-person-role">{agent.role || DEFAULT_PERSON_ROLE}</span>
                        </span>
                        {isKnown && badge && <span className="people-pill" data-tone={badge.tone}>{badge.label}</span>}
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
            {groups.length === 0 && (
              <div className="people-no-match" role="status">
                No agent matches “{query.trim()}”.
                <Button type="button" variant="link" onClick={() => setQuery('')}>Clear search</Button>
              </div>
            )}
          </div>
        </nav>
      )}

      <div className="people-card">
        <header className="people-toolbar agents-toolbar">
          <h1>Agents</h1>
          {selected && <Button type="button" variant="tertiary" disabled={history === 'loading'} onClick={() => setDialog({ kind: 'report' })}>Export report</Button>}
          {selected && window.electron?.agentConfigurations && <Button type="button" variant="tertiary" onClick={() => { void exportAgentProfiles(people); }}>Export profiles</Button>}
          <Button type="button" variant="tertiary" onClick={() => setDialog({ kind: 'import' })}>Import</Button>
          <RoundAddButton label="Add an agent" onClick={() => setDialog({ kind: 'add' })} />
        </header>
        {selected ? (
          <div className="people-body">
            {inPlaceTaskId ? <div ref={setInPlaceHost} className="agents-session" /> : drafts[selected.agent.id] ? (
              <EditAgentForm
                key={selected.agent.id}
                agent={selected.agent}
                draft={drafts[selected.agent.id]!}
                isWorking={selected.state === 'working'}
                onChange={draft => setDraft(selected.agent.id, draft)}
                onReplace={() => setDialog({ kind: 'import', target: selected.agent })}
                onCancel={() => { setDraft(selected.agent.id); focusSoon(editRef); }}
                onSave={updates => { onUpdatePerson(selected.agent.id, updates); setDraft(selected.agent.id); focusSoon(editRef); }}
              />
            ) : (
              <AgentProfile
                key={selected.agent.id}
                entry={selected}
                tasks={tasks}
                statusColumns={statusColumns}
                loadStatuses={loadStatuses}
                report={buildReport(selected.agent.id)}
                history={history}
                headingRef={headingRef}
                editRef={editRef}
                onRetry={retry}
                onEdit={() => setDraft(selected.agent.id, toDraft(selected.agent))}
                onReport={() => setDialog({ kind: 'report', agentId: selected.agent.id })}
                onDelete={() => setDialog({ kind: 'delete', person: selected.agent })}
              />
            )}
            <AgentWorkList key={`work-${selected.agent.id}`} entry={selected} isKnown={isKnown} openTaskId={inPlaceTaskId} onOpen={openSessionInPlace} />
          </div>
        ) : (
          <div className="people-empty"><EmptyStateCard {...EMPTY_STATES.agents} onAction={() => setDialog({ kind: 'add' })} /></div>
        )}
      </div>

      {dialog?.kind === 'add' && (
        <AddPersonDialog
          kind="agentic"
          onClose={() => setDialog(null)}
          onCloseAutoFocus={onCloseAutoFocus}
          onAdd={(name, role) => {
            select(onAddPerson({ name, role, kind: 'agentic' }));
            setQuery('');
            focusProfile.current = true;
            setDialog(null);
          }}
        />
      )}
      {dialog?.kind === 'import' && (
        <ImportAgentsDialog
          people={people}
          target={dialog.target}
          workingIds={new Set(entries.filter(entry => entry.state === 'working').map(entry => entry.agent.id))}
          onImport={finishImport}
          onClose={() => setDialog(null)}
        />
      )}
      {reportSetup && dialog?.kind === 'report' && <ReportDialog setup={reportSetup} initialCovers={dialog.agentId} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'delete' && (
        <DeletePersonDialog
          person={dialog.person}
          people={people}
          tasks={tasks}
          statusColumns={statusColumns}
          loadStatuses={loadStatuses}
          note={goalNote(dialog.person)}
          onClose={() => { focusProfile.current = true; setDialog(null); }}
          onCloseAutoFocus={onCloseAutoFocus}
          onDelete={handOverTo => {
            const { person } = dialog;
            const moved = getTasksLedBy(tasks, person.id).filter(task => !isFinished(task, statusColumns)).length;
            if (!onDeletePerson(person.id, handOverTo)) return false;
            const receiver = people.find(item => item.id === handOverTo);
            select(receiver?.id ?? '');
            toast.success(`${person.name} deleted`, { description: receiver ? `${countOf(moved, 'task')} handed to ${receiver.name}.` : undefined });
            focusProfile.current = true;
            setDialog(null);
            return true;
          }}
        />
      )}
    </div>
  );
}

/** Goals can run agents too. Read when the view opens. */
function useGoals(): GoalRecord[] {
  const [goals, setGoals] = useState<GoalRecord[]>([]);
  useEffect(() => {
    let isCurrent = true;
    void window.electron?.storeGet?.('omvra.goals.v1').then(stored => {
      if (isCurrent && Array.isArray(stored)) setGoals(stored as GoalRecord[]);
    }).catch(() => {}); // Without them a Goal's session is only missing its name.
    return () => { isCurrent = false; };
  }, []);
  return goals;
}

const iconOf = (provider: Person['providerPreference']) => (provider === 'acp' ? 'other' : provider);

function AgentAvatar({ agent, size = 'list' }: { agent: Person; size?: 'list' | 'profile' }) {
  const provider = iconOf(agent.providerPreference);
  return (
    <span className="agents-avatar" data-size={size}>
      <ContributorAvatar name={agent.name} kind="agentic" size={size} />
      {provider && <span><ProviderIcon provider={provider} className={size === 'profile' ? 'size-3.5' : 'size-2.5'} /><span className="sr-only">{AGENT_PROVIDER_LABELS[agent.providerPreference!]}</span></span>}
    </span>
  );
}

const toDraft = (agent: Person): PersonUpdates => ({
  name: agent.name,
  role: agent.role,
  kind: 'agentic',
  agentInstructions: agent.agentInstructions ?? '',
  agentOperationalInstructions: agent.agentOperationalInstructions ?? '',
  availableForSubagentDelegation: agent.availableForSubagentDelegation === true,
  ...readAgentPreferences(agent),
});

interface AgentProfileProps {
  entry: Entry;
  tasks: Task[];
  statusColumns: StatusColumn[];
  loadStatuses: LoadStatuses;
  report: AgentsReport;
  history: HistoryState;
  headingRef: { current: HTMLHeadingElement | null };
  editRef: { current: HTMLButtonElement | null };
  onRetry: () => void;
  onEdit: () => void;
  onReport: () => void;
  onDelete: () => void;
}

export function AgentProfile({ entry: { agent, state }, tasks, statusColumns, loadStatuses, report, history, headingRef, editRef, onRetry, onEdit, onReport, onDelete }: AgentProfileProps) {
  const led = getTasksLedBy(tasks, agent.id);
  const load = getLoad(led, loadStatuses);
  const { total, basis } = report;
  const provider = iconOf(agent.providerPreference);
  const isBusy = state === 'working';
  return (
    <div className="people-profile">
      <div className="people-profile-header">
        <AgentAvatar agent={agent} size="profile" />
        <div className="min-w-0 flex-1">
          <h2 ref={headingRef} tabIndex={-1} className="people-profile-name">{agent.name}</h2>
          <p className="people-profile-role">{agent.role || DEFAULT_PERSON_ROLE}</p>
        </div>
        <Button ref={editRef} type="button" variant="tertiary" onClick={onEdit}>Edit</Button>
        <OverflowActionMenu
          menuLabel={`More actions for ${agent.name}`}
          buttonClassName="people-menu-button"
          items={[
            { label: 'Export report', icon: DesktopArrowDownIcon, disabled: history === 'loading', onSelect: onReport },
            { label: 'Save as Markdown', icon: DesktopArrowDownIcon, onSelect: () => { void saveMarkdownFile(buildAgentMarkdown(agent), `${agent.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'agent'}.md`); } },
            { label: 'Delete agent', icon: TrashIcon, tone: 'danger', disabled: isBusy, title: isBusy ? `${agent.name} is working. Stop the session first.` : undefined, onSelect: onDelete },
          ]}
        />
      </div>

      <dl className="people-stats">
        {statusColumns.map(column => <div key={column.id}><dt>{column.title}</dt><dd>{led.filter(task => task.status === column.id).length}</dd></div>)}
        <div data-over={isOverCapacity(load.execution) || undefined}><dt>Load now</dt><dd>{load.execution}%</dd></div>
        <div data-over={isOverCapacity(load.pipeline) || undefined}><dt>Load coming up</dt><dd>{load.pipeline}%</dd></div>
      </dl>

      <div className="agents-setup">
        <section>
          <h3>Model</h3>
          <p className="agents-model">
            {provider && <ProviderIcon provider={provider} className="size-4 shrink-0" />}
            <span>{agent.modelPreference || <span className="agents-quiet">Not set</span>}</span>
          </p>
          <p className="agents-quiet">Agent app: {agent.providerPreference ? AGENT_PROVIDER_LABELS[agent.providerPreference] : 'not set'}</p>
        </section>
        <section>
          <h3>Helping other agents</h3>
          <p>{agent.availableForSubagentDelegation ? 'Other agents can ask it for help' : 'Works only on its own tasks'}</p>
        </section>
        <section>
          <h3>Estimated tokens</h3>
          <p title={basis[0]}>{total.tokens}</p>
          {total.reporting !== '–' && <p className="agents-quiet">{total.reporting} sessions said how much they used</p>}
        </section>
      </div>
      {history === 'failed' && (
        <p role="status" className="omvra-notice omvra-notice--sm omvra-tone-warning">
          Omvra couldn’t read the agent sessions, so it can’t show token use.
          <Button type="button" variant="link" onClick={onRetry}>Try again</Button>
        </p>
      )}
      <section className="agents-section">
        <h3>Preferred skills</h3>
        {agent.preferredSkills?.length ? <ul className="agents-skills">{agent.preferredSkills.map(skill => <li key={skill} className="people-pill" title={skill}>{skill}</li>)}</ul> : <p className="agents-quiet">None chosen. Skills named in the instructions are still used.</p>}
      </section>
      <InstructionText title="Behaviour" text={agent.agentInstructions} />
      <InstructionText title="Operational instructions" text={agent.agentOperationalInstructions} />
    </div>
  );
}

function InstructionText({ title, text }: { title: string; text?: string }) {
  return (
    <section className="agents-section">
      <h3>{title}</h3>
      {text ? <div className="agents-text"><MarkdownContent content={text} images={false} /></div> : <p className="agents-quiet">Not written yet.</p>}
    </section>
  );
}

interface EditAgentFormProps {
  agent: Person;
  draft: PersonUpdates;
  isWorking: boolean;
  onChange: (draft: PersonUpdates) => void;
  onReplace: () => void;
  onCancel: () => void;
  onSave: (updates: PersonUpdates) => void;
}

function EditAgentForm({ agent, draft, isWorking, onChange, onReplace, onCancel, onSave }: EditAgentFormProps) {
  const set = (changes: Partial<PersonUpdates>) => onChange({ ...draft, ...changes });
  const name = draft.name.trim();
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (name) onSave({ ...draft, name, role: draft.role.trim() || DEFAULT_PERSON_ROLE });
  };
  return (
    <form className="people-profile agents-edit" aria-label={`Edit ${agent.name}`} onSubmit={submit}>
      <div className="people-profile-header">
        <AgentAvatar agent={{ ...agent, providerPreference: draft.providerPreference }} size="profile" />
        <h2 className="people-profile-name min-w-0 flex-1">Edit profile</h2>
        <Button type="button" variant="tertiary" onClick={onReplace}>Replace from Markdown…</Button>
      </div>
      <div className="agents-edit-names">
        <div className="space-y-1.5"><Label htmlFor="agent-name">Name</Label><Input id="agent-name" value={draft.name} autoFocus aria-invalid={!name || undefined} onChange={event => set({ name: event.target.value })} /></div>
        <div className="space-y-1.5"><Label htmlFor="agent-role">Role</Label><Input id="agent-role" value={draft.role} placeholder={DEFAULT_PERSON_ROLE} onChange={event => set({ role: event.target.value })} /></div>
      </div>
      <div className="agents-switch">
        <div>
          <Label htmlFor="agent-delegation">Can help other agents</Label>
          <p id="agent-delegation-hint" className="omvra-hint">Other agents can hand part of their work to {name || 'this agent'}.</p>
        </div>
        <Switch id="agent-delegation" aria-describedby="agent-delegation-hint" checked={draft.availableForSubagentDelegation === true} onCheckedChange={checked => set({ availableForSubagentDelegation: checked })} />
      </div>
      <AgentPreferenceFields
        idPrefix="agent"
        agentName={name}
        value={readAgentPreferences(draft)}
        operationalInstructions={draft.agentOperationalInstructions ?? ''}
        onChange={({ modelPreference, providerPreference, preferredSkills }) => set({ modelPreference, providerPreference, preferredSkills })}
      />
      <AgentInstructionFields
        behaviorInputId="agent-behaviour"
        operationalInputId="agent-operations"
        behaviorInstructions={draft.agentInstructions ?? ''}
        operationalInstructions={draft.agentOperationalInstructions ?? ''}
        onBehaviorChange={agentInstructions => set({ agentInstructions })}
        onOperationalChange={agentOperationalInstructions => set({ agentOperationalInstructions })}
      />
      <div className="agents-edit-footer">
        <p role="status">{isWorking ? `${agent.name} is working. Changes apply when its work next starts or continues.` : ''}</p>
        <Button type="button" variant="tertiary" size="lg" onClick={onCancel}>Cancel</Button>
        <Button type="submit" variant="primary" size="lg" disabled={!name}>Save</Button>
      </div>
    </form>
  );
}

const PEEK_DELAY = 400;
const PEEK_GRACE = 200;

function AgentWorkList({ entry: { agent, work }, isKnown, openTaskId, onOpen }: { entry: Entry; isKnown: boolean; openTaskId?: string; onOpen: ReturnType<typeof useAgentSessionSupervisor>['openSessionInPlace'] }) {
  const listRef = useRef<HTMLElement>(null);
  const peekRow = useRef<HTMLButtonElement | null>(null);
  const timer = useRef(0);
  const [peek, setPeek] = useState<{ bindingId: string; byKeyboard: boolean; side: 'left' | 'top' } | null>(null);
  const peeked = peek ? work.find(item => item.session.binding.id === peek.bindingId)?.session : undefined;
  const showPeek = (row: HTMLButtonElement, bindingId: string, byKeyboard: boolean) => {
    window.clearTimeout(timer.current);
    peekRow.current = row;
    // Next to the row only where that covers the profile, not the lists beside the card.
    const room = row.getBoundingClientRect().left - (row.closest('.people-card')?.getBoundingClientRect().left ?? 0);
    setPeek({ bindingId, byKeyboard, side: room > 380 ? 'left' : 'top' });
  };
  const hidePeek = () => { window.clearTimeout(timer.current); setPeek(null); };
  const hidePeekSoon = () => {
    window.clearTimeout(timer.current);
    if (peek && !peek.byKeyboard) timer.current = window.setTimeout(hidePeek, PEEK_GRACE);
  };
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const open = (session: SessionDockItem) => { hidePeek(); onOpen(session.binding); };
  const handleRowKey = (event: KeyboardEvent<HTMLButtonElement>, bindingId: string) => {
    if (event.key !== ' ') return;
    event.preventDefault();
    if (event.repeat) return;
    if (peek?.bindingId === bindingId) hidePeek();
    else showPeek(event.currentTarget, bindingId, true);
  };
  // Back from a session, the keyboard goes on from its row.
  const lastOpen = useRef(openTaskId);
  useEffect(() => {
    if (lastOpen.current && !openTaskId && (!document.activeElement || document.activeElement === document.body)) {
      listRef.current?.querySelector<HTMLElement>(`[data-task="${CSS.escape(lastOpen.current)}"]`)?.focus();
    }
    lastOpen.current = openTaskId;
  }, [openTaskId]);
  const [shown, setShown] = useState<SessionGroupId | 'all'>('all');
  const now = useNow();
  const groups = SESSION_GROUPS
    .filter(group => shown === 'all' || group.id === shown)
    .map(group => ({ ...group, items: work.filter(item => item.group === group.id) }))
    .filter(group => group.items.length > 0);
  return (
    <aside ref={listRef} className="people-context agents-work" aria-label={`${agent.name}’s sessions`} onKeyDown={event => moveInList(event, 'agents-work-row')}>
      <div className="agents-work-heading">
        <h2>Sessions <span>{work.length}</span></h2>
        <FilterSelect label="State" value={shown} onValueChange={value => setShown(value as SessionGroupId | 'all')}>
          <SelectItem value="all">All states</SelectItem>
          {SESSION_GROUPS.map(group => <SelectItem key={group.id} value={group.id}>{group.label}</SelectItem>)}
        </FilterSelect>
      </div>
      {groups.length === 0 && (
        <p role="status">{!isKnown ? 'Omvra hasn’t read the agent sessions yet.' : work.length === 0 ? `${agent.name} has not run in Omvra yet. Start it from a task.` : 'Nothing in this state.'}</p>
      )}
      {groups.map(group => (
        <section key={group.id} aria-label={group.label}>
          <h3>{group.label}</h3>
          <ul>
            {group.items.slice(0, MAX_WORK).map(item => {
              const { task, binding, attention } = item.session;
              const content = (
                <>
                  <span className="agents-work-icon" data-tone={item.group === 'now' ? 'positive' : item.group === 'needs-you' ? (attention?.tone === 'danger' ? 'danger' : 'warning') : undefined}>
                    <SessionStatusIcon attention={item.kind ? { ...attention!, kind: item.kind } : null} className="size-4" strokeWidth={1.5} />
                  </span>
                  <span className="min-w-0 flex-1"><span className="people-person-name">{item.title}</span><span className="people-person-role">{item.detail}</span></span>
                  <time dateTime={item.at || undefined}>{formatSince(item.at, now)}</time>
                </>
              );
              return (
                <li key={binding.id}>
                  {/* A Goal's session, or one whose task is gone, has nothing to open here. */}
                  {task ? (
                    <button
                      type="button"
                      className="agents-work-row"
                      data-task={task.id}
                      data-peeked={peek?.bindingId === binding.id || undefined}
                      aria-current={task.id === openTaskId || undefined}
                      aria-keyshortcuts="Space"
                      onClick={() => open(item.session)}
                      onKeyDown={event => handleRowKey(event, binding.id)}
                      onFocus={event => { if (peek?.byKeyboard && peek.bindingId !== binding.id) showPeek(event.currentTarget, binding.id, true); }}
                      onBlur={event => { if (peek?.byKeyboard && !(event.relatedTarget as HTMLElement | null)?.closest('.agents-work-row, .agents-peek')) hidePeek(); }}
                      onPointerEnter={event => {
                        // While a session is open here, a card over it would be in the way. Space still shows one.
                        if (event.pointerType !== 'mouse' || openTaskId || peek?.byKeyboard) return;
                        const row = event.currentTarget;
                        window.clearTimeout(timer.current);
                        timer.current = window.setTimeout(() => showPeek(row, binding.id, false), peek ? 0 : PEEK_DELAY);
                      }}
                      onPointerLeave={hidePeekSoon}
                    >
                      {content}<ChevronRight className="size-4 shrink-0" strokeWidth={1.25} aria-hidden="true" />
                    </button>
                  ) : <div className="agents-work-row">{content}</div>}
                </li>
              );
            })}
          </ul>
          {group.items.length > MAX_WORK && <p>{group.items.length - MAX_WORK} older ones are not shown.</p>}
        </section>
      ))}
      <Popover open={Boolean(peeked?.task)} onOpenChange={next => { if (!next) hidePeek(); }}>
        <PopoverAnchor virtualRef={peekRow as { current: HTMLButtonElement }} />
        {peeked?.task && (
          <PopoverContent
            side={peek?.side}
            align="start"
            sideOffset={peek?.side === 'left' ? 12 : 4}
            alignOffset={peek?.side === 'left' ? -7 : 0}
            collisionPadding={16}
            aria-label={`Peek at ${peeked.task.title}`}
            className="agents-peek"
            onOpenAutoFocus={event => event.preventDefault()}
            onCloseAutoFocus={event => event.preventDefault()}
            onFocusOutside={event => event.preventDefault()}
            onInteractOutside={event => { if (peekRow.current?.contains(event.target as Node)) event.preventDefault(); }}
            onPointerEnter={() => window.clearTimeout(timer.current)}
            onPointerLeave={hidePeekSoon}
          >
            <SessionPeek session={peeked} task={peeked.task} agent={agent.name} since={formatSince(peeked.binding.updatedAt ?? '', now)} onOpen={() => open(peeked)} />
          </PopoverContent>
        )}
      </Popover>
      {/* The card keeps the focus on the row, so its content is read out from here. */}
      <p className="sr-only" role="status">{peek?.byKeyboard && peeked?.task ? `${peeked.task.title}. ${peeked.attention?.label ?? ''}. ${peeked.pendingRequest?.message ?? peeked.binding.latestSummary ?? ''}` : ''}</p>
    </aside>
  );
}

function useNow(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(timer);
  }, []);
  return now;
}
