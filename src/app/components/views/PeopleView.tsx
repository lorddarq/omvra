import { useMemo, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from 'react';
import { toast } from 'sonner';
import {
  DEFAULT_PERSON_ROLE, describeCapacity, getActiveTasks, getAssignableTasks, getLoad, getTasksLedBy, groupPeopleByLoad, groupTasksByColumn,
  isFinished, isOverCapacity, type LoadStatuses, type PersonWithLoad,
} from '../../domain/people';
import { useLocalToday } from '../../hooks/useLocalToday';
import type { PersonUpdates } from '../../hooks/usePeopleActions';
import type { PeopleViewState } from '../../hooks/useViewState';
import type { Person, ProjectMilestone, StatusColumn, Task, TimelineSwimlane } from '../../types';
import { formatShortDate, toLocalISODate } from '../../utils/date';
import { exportPersonPdf } from '../../utils/personPdfExport';
import { getMilestoneForTask, getTaskProjectIds } from '../../utils/roadmap';
import { getTaskLoadContributionPercent, getTaskLoadPoints, PERSON_CAPACITY_POINTS } from '../../utils/taskLoad';
import { AddPersonDialog, AssignTasksDialog, DeletePersonDialog } from '../dialogs/PersonDialogs';
import { EmptyStateCard } from '../EmptyStateCard';
import { EMPTY_STATES, noWorkYet } from '../emptyStates';
import { AgentIcon } from '../icons/AgentIcon';
import { DesktopArrowDownIcon } from '../icons/DesktopArrowDownIcon';
import { DropdownChevron } from '../icons/DropdownChevron';
import { TrashIcon } from '../icons/TrashIcon';
import { OverflowActionMenu } from '../OverflowActionMenu';
import { PersonAvatar } from '../PersonAvatar';
import { ProjectColorDot } from '../ProjectColorDot';
import { RoundAddButton } from '../RoundAddButton';
import { TASK_PRIORITY_ICONS } from '../taskPriorityIcons';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Label } from '../ui/label';
import { SearchInput } from '../ui/search-input';

const MAX_UNASSIGNED = 10;
const MAX_CAPACITY_TASKS = 6;
const MAX_WITH_ROOM = 5;

const countTasks = (total: number) => `${total} ${total === 1 ? 'task' : 'tasks'}`;

interface PeopleViewProps {
  people: Person[];
  tasks: Task[];
  projects: TimelineSwimlane[];
  milestones: ProjectMilestone[];
  statusColumns: StatusColumn[];
  loadStatuses: LoadStatuses;
  initialState: PeopleViewState;
  onStateChange: (state: PeopleViewState) => void;
  isAddOpen: boolean;
  onAddOpenChange: (open: boolean) => void;
  onAddPerson: (person: Omit<Person, 'id'>) => string;
  onUpdatePerson: (personId: string, updates: PersonUpdates) => void;
  onDeletePerson: (personId: string, handOverTo?: string) => boolean;
  onAssignTasks: (taskIds: string[], personId: string) => void;
  onTaskClick: (task: Task) => void;
}

export function PeopleView({
  people, tasks, projects, milestones, statusColumns, loadStatuses, initialState, onStateChange,
  isAddOpen, onAddOpenChange, onAddPerson, onUpdatePerson, onDeletePerson, onAssignTasks, onTaskClick,
}: PeopleViewProps) {
  const [selectedId, setSelectedId] = useState(initialState.selectedPersonId);
  const [query, setQuery] = useState('');
  const [openDialog, setOpenDialog] = useState<{ kind: 'assign' | 'delete'; person: Person } | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const focusProfile = useRef(false);

  const everyone = useMemo(() => groupPeopleByLoad(people, tasks, loadStatuses).flatMap(group => group.people), [loadStatuses, people, tasks]);
  const groups = useMemo(() => groupPeopleByLoad(people, tasks, loadStatuses, query), [loadStatuses, people, query, tasks]);
  const assignable = useMemo(() => getAssignableTasks(tasks, statusColumns, people), [people, statusColumns, tasks]);
  // A saved person can be gone by now. Then the busiest one shows.
  const selected = everyone.find(entry => entry.person.id === selectedId) ?? everyone[0];

  const select = (personId: string) => {
    setSelectedId(personId);
    onStateChange({ selectedPersonId: personId });
  };
  const assign = (person: Person, taskIds: string[]) => {
    onAssignTasks(taskIds, person.id);
    // Their place in the list can change, so keep them in view.
    select(person.id);
    toast.success(`${countTasks(taskIds.length)} assigned to ${person.name}`);
    // Focused already when a row's own Assign button goes away with the row.
    headingRef.current?.focus();
  };
  const onCloseAutoFocus = (event: Event) => {
    if (!focusProfile.current) return;
    focusProfile.current = false;
    event.preventDefault();
    headingRef.current?.focus();
  };
  const moveInList = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    const rows = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('.people-person'));
    const index = rows.indexOf(document.activeElement as HTMLButtonElement);
    const next = rows[index + (event.key === 'ArrowDown' ? 1 : -1)];
    if (index === -1 || !next) return;
    event.preventDefault();
    next.focus();
  };

  return (
    <div className="people-view">
      {selected && (
        <nav className="people-list" aria-label="People" onKeyDown={moveInList}>
          <SearchInput className="!h-9" value={query} placeholder="Search people" aria-label="Search people" onChange={event => setQuery(event.target.value)} />
          <div className="people-list-scroll">
            {groups.map(group => (
              <section key={group.id} aria-labelledby={`people-group-${group.id}`}>
                <h2 id={`people-group-${group.id}`} className="people-list-heading">{group.label} <span>{group.people.length}</span></h2>
                <ul>
                  {group.people.map(entry => (
                    <li key={entry.person.id}>
                      <button
                        type="button"
                        className="people-person"
                        aria-current={entry.person.id === selected.person.id || undefined}
                        onClick={() => select(entry.person.id)}
                      >
                        <PersonAvatar name={entry.person.name} />
                        <span className="min-w-0 flex-1">
                          <span className="people-person-name">{entry.person.name}</span>
                          <span className="people-person-role">{entry.person.role || DEFAULT_PERSON_ROLE}</span>
                        </span>
                        <span className="people-pill" data-tone={isOverCapacity(entry.load.execution) ? 'warning' : undefined}>
                          {entry.load.execution}%<span className="sr-only"> execution load</span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
            {groups.length === 0 && (
              <div className="people-no-match" role="status">
                No one matches “{query.trim()}”.
                <Button type="button" variant="link" onClick={() => setQuery('')}>Clear search</Button>
              </div>
            )}
          </div>
        </nav>
      )}

      <div className="people-card">
        <header className="people-toolbar">
          <h1>People</h1>
          <RoundAddButton label="Add a person" onClick={() => onAddOpenChange(true)} />
        </header>
        {selected ? (
          <PersonProfile
            key={selected.person.id}
            entry={selected}
            everyone={everyone}
            people={people}
            tasks={tasks}
            projects={projects}
            milestones={milestones}
            statusColumns={statusColumns}
            loadStatuses={loadStatuses}
            assignable={assignable}
            headingRef={headingRef}
            onSelect={personId => { select(personId); focusSoon(headingRef); }}
            onUpdate={updates => { select(selected.person.id); onUpdatePerson(selected.person.id, updates); }}
            onAssign={taskIds => assign(selected.person, taskIds)}
            onOpenAssign={() => setOpenDialog({ kind: 'assign', person: selected.person })}
            onOpenDelete={() => setOpenDialog({ kind: 'delete', person: selected.person })}
            onTaskClick={onTaskClick}
          />
        ) : (
          <div className="people-empty"><EmptyStateCard {...EMPTY_STATES.people} onAction={() => onAddOpenChange(true)} /></div>
        )}
      </div>

      {isAddOpen && (
        <AddPersonDialog
          onClose={() => onAddOpenChange(false)}
          onCloseAutoFocus={onCloseAutoFocus}
          onAdd={(name, role) => {
            select(onAddPerson({ name, role, kind: 'human' }));
            setQuery('');
            focusProfile.current = true;
            onAddOpenChange(false);
          }}
        />
      )}
      {openDialog?.kind === 'assign' && (
        <AssignTasksDialog
          person={openDialog.person}
          tasks={tasks}
          assignable={assignable}
          milestones={milestones}
          loadStatuses={loadStatuses}
          onClose={() => setOpenDialog(null)}
          onAssign={taskIds => { assign(openDialog.person, taskIds); setOpenDialog(null); }}
        />
      )}
      {openDialog?.kind === 'delete' && (
        <DeletePersonDialog
          person={openDialog.person}
          people={people}
          tasks={tasks}
          statusColumns={statusColumns}
          loadStatuses={loadStatuses}
          onClose={() => { focusProfile.current = true; setOpenDialog(null); }}
          onCloseAutoFocus={onCloseAutoFocus}
          onDelete={handOverTo => {
            const { person } = openDialog;
            const moved = getTasksLedBy(tasks, person.id).filter(task => !isFinished(task, statusColumns)).length;
            if (!onDeletePerson(person.id, handOverTo)) return false;
            const receiver = people.find(item => item.id === handOverTo);
            // Show who got the work.
            select(receiver?.id ?? '');
            toast.success(`${person.name} deleted`, { description: receiver ? `${countTasks(moved)} handed to ${receiver.name}.` : undefined });
            focusProfile.current = true;
            setOpenDialog(null);
            return true;
          }}
        />
      )}
    </div>
  );
}

function focusSoon(ref: { current: HTMLElement | null }) {
  requestAnimationFrame(() => ref.current?.focus());
}

interface PersonProfileProps {
  entry: PersonWithLoad;
  everyone: PersonWithLoad[];
  people: Person[];
  tasks: Task[];
  projects: TimelineSwimlane[];
  milestones: ProjectMilestone[];
  statusColumns: StatusColumn[];
  loadStatuses: LoadStatuses;
  assignable: Task[];
  headingRef: { current: HTMLHeadingElement | null };
  onSelect: (personId: string) => void;
  onUpdate: (updates: PersonUpdates) => void;
  onAssign: (taskIds: string[]) => void;
  onOpenAssign: () => void;
  onOpenDelete: () => void;
  onTaskClick: (task: Task) => void;
}

function PersonProfile({
  entry: { person, load }, everyone, people, tasks, projects, milestones, statusColumns, loadStatuses, assignable, headingRef,
  onSelect, onUpdate, onAssign, onOpenAssign, onOpenDelete, onTaskClick,
}: PersonProfileProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const editRef = useRef<HTMLButtonElement>(null);
  const today = toLocalISODate(useLocalToday());
  const led = useMemo(() => getTasksLedBy(tasks, person.id), [person.id, tasks]);
  const groups = useMemo(() => groupTasksByColumn(led, statusColumns), [led, statusColumns]);

  const stopEditing = () => {
    setIsEditing(false);
    focusSoon(editRef);
  };
  const exportPdf = async () => {
    setIsExporting(true);
    try {
      await exportPersonPdf({ person, tasks, projects, statusColumns, loadStatuses });
    } finally {
      setIsExporting(false);
    }
  };
  const describe = (task: Task) => ({
    task,
    milestone: getMilestoneForTask(task, milestones)?.title,
    isLate: Boolean(task.endDate && task.endDate < today) && !isFinished(task, statusColumns),
    onTaskClick,
  });

  return (
    <div className="people-body">
      <div className="people-profile">
        {isEditing ? (
          <EditPersonForm person={person} onCancel={stopEditing} onSave={updates => { onUpdate(updates); stopEditing(); }} />
        ) : (
          <div className="people-profile-header">
            <PersonAvatar name={person.name} size="profile" />
            <div className="min-w-0 flex-1">
              <h2 ref={headingRef} tabIndex={-1} className="people-profile-name">{person.name}</h2>
              <p className="people-profile-role">{person.role || DEFAULT_PERSON_ROLE}</p>
            </div>
            <Button type="button" variant="tertiary" onClick={onOpenAssign}>Assign tasks</Button>
            <Button ref={editRef} type="button" variant="tertiary" onClick={() => setIsEditing(true)}>Edit</Button>
            <OverflowActionMenu
              menuLabel={`More actions for ${person.name}`}
              buttonClassName="people-menu-button"
              items={[
                { label: 'Export PDF', icon: DesktopArrowDownIcon, disabled: isExporting || !window.electron?.tasks?.exportPdf, onSelect: () => { void exportPdf(); } },
                { label: 'Delete person', icon: TrashIcon, tone: 'danger', onSelect: onOpenDelete },
              ]}
            />
          </div>
        )}

        <dl className="people-stats">
          {statusColumns.map(column => (
            <div key={column.id}><dt>{column.title}</dt><dd>{led.filter(task => task.status === column.id).length}</dd></div>
          ))}
          <div data-over={isOverCapacity(load.execution) || undefined}><dt>Execution load</dt><dd>{load.execution}%</dd></div>
          <div data-over={isOverCapacity(load.pipeline) || undefined}><dt>Pipeline load</dt><dd>{load.pipeline}%</dd></div>
        </dl>

        <div className="people-tasks">
          {led.length === 0 && <EmptyStateCard compact {...noWorkYet(person.name)} />}
          {groups.map(group => (
            <TaskGroup key={group.column.id} label={group.column.title} count={group.tasks.length} startsClosed={group.finished}>
              {group.tasks.map(task => <PersonTaskRow key={task.id} {...describe(task)} />)}
            </TaskGroup>
          ))}
          {led.length === 0 && assignable.length > 0 && (
            <TaskGroup
              label="Unassigned tasks"
              count={assignable.length}
              footer={assignable.length > MAX_UNASSIGNED ? <Button type="button" variant="link" onClick={onOpenAssign}>Show all {assignable.length}</Button> : null}
            >
              {assignable.slice(0, MAX_UNASSIGNED).map(task => <PersonTaskRow key={task.id} {...describe(task)} onAssign={() => onAssign([task.id])} />)}
            </TaskGroup>
          )}
        </div>
      </div>
      <PersonContext person={person} led={led} everyone={everyone} people={people} projects={projects} statusColumns={statusColumns} loadStatuses={loadStatuses} onSelect={onSelect} onTaskClick={onTaskClick} />
    </div>
  );
}

function EditPersonForm({ person, onCancel, onSave }: { person: Person; onCancel: () => void; onSave: (updates: PersonUpdates) => void }) {
  const [name, setName] = useState(person.name);
  const [role, setRole] = useState(person.role);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (name.trim()) onSave({ name: name.trim(), role: role.trim() || DEFAULT_PERSON_ROLE, kind: person.kind });
  };
  return (
    <form
      className="people-edit"
      aria-label={`Edit ${person.name}`}
      onSubmit={submit}
      onKeyDown={event => { if (event.key === 'Escape') { event.stopPropagation(); onCancel(); } }}
    >
      <PersonAvatar name={name} size="profile" />
      <div className="people-edit-field">
        <Label htmlFor="people-edit-name">Name</Label>
        <Input id="people-edit-name" value={name} autoFocus onChange={event => setName(event.target.value)} />
      </div>
      <div className="people-edit-field">
        <Label htmlFor="people-edit-role">Role</Label>
        <Input id="people-edit-role" value={role} placeholder={DEFAULT_PERSON_ROLE} onChange={event => setRole(event.target.value)} />
      </div>
      <Button type="button" variant="tertiary" size="lg" onClick={onCancel}>Cancel</Button>
      <Button type="submit" variant="primary" size="lg" disabled={!name.trim()}>Save</Button>
    </form>
  );
}

function TaskGroup({ label, count, startsClosed = false, footer, children }: { label: string; count: number; startsClosed?: boolean; footer?: ReactNode; children: ReactNode }) {
  const [isOpen, setIsOpen] = useState(!startsClosed);
  return (
    <section aria-label={label}>
      <h3>
        <button type="button" className="people-group-toggle" aria-expanded={isOpen} onClick={() => setIsOpen(!isOpen)}>
          <DropdownChevron className="people-group-chevron" />
          {label} <span>{count}</span>
        </button>
      </h3>
      {isOpen && <ul className="people-group-tasks">{children}</ul>}
      {isOpen && footer}
    </section>
  );
}

interface PersonTaskRowProps {
  task: Task;
  milestone?: string;
  isLate: boolean;
  onTaskClick: (task: Task) => void;
  onAssign?: () => void;
}

function PersonTaskRow({ task, milestone, isLate, onTaskClick, onAssign }: PersonTaskRowProps) {
  const priority = TASK_PRIORITY_ICONS[task.priority ?? 'normal'];
  return (
    <li className="people-task">
      <img src={priority.src} alt={priority.label} className="size-[18px] shrink-0" />
      {/* Covers the whole row, so there is one button for it. */}
      <button type="button" className="people-task-title" title={task.title} onClick={() => onTaskClick(task)}>{task.title}</button>
      {task.archived && <span className="people-pill">Archived</span>}
      {isLate && <span className="people-pill" data-tone="danger">Late</span>}
      <span className="people-task-milestone" title={milestone}>{milestone}</span>
      {onAssign && <Button type="button" variant="link" className="people-task-assign" aria-label={`Assign ${task.title}`} onClick={onAssign}>Assign</Button>}
      <span className="people-task-date">{formatShortDate(task.endDate) ?? 'No date'}</span>
    </li>
  );
}

interface PersonContextProps {
  person: Person;
  led: Task[];
  everyone: PersonWithLoad[];
  people: Person[];
  projects: TimelineSwimlane[];
  statusColumns: StatusColumn[];
  loadStatuses: LoadStatuses;
  onSelect: (personId: string) => void;
  onTaskClick: (task: Task) => void;
}

/** Explains the load, and shows who and what is around this person's work. */
function PersonContext({ person, led, everyone, people, projects, statusColumns, loadStatuses, onSelect, onTaskClick }: PersonContextProps) {
  const active = getActiveTasks(led, loadStatuses);
  const isOver = isOverCapacity(getLoad(led, loadStatuses).execution);
  const total = active.reduce((sum, task) => sum + getTaskLoadPoints(task), 0);
  const withRoom = isOver
    ? everyone.filter(entry => entry.person.id !== person.id && entry.load.execution < 100).reverse().slice(0, MAX_WITH_ROOM)
    : [];
  const unfinished = led.filter(task => !isFinished(task, statusColumns));
  const inProjects = projects
    .map(project => ({ project, count: unfinished.filter(task => getTaskProjectIds(task).includes(project.id)).length }))
    .filter(item => item.count > 0)
    .sort((left, right) => right.count - left.count);
  const agents = people
    .filter(item => item.kind === 'agentic')
    .map(agent => ({ agent, count: unfinished.filter(task => task.collaboration?.contributions.some(item => item.personId === agent.id)).length }))
    .filter(item => item.count > 0)
    .sort((left, right) => right.count - left.count);

  let used = 0;
  return (
    <aside className="people-context" aria-label={`Around ${person.name}’s work`}>
      <section>
        <h3>Capacity</h3>
        <div className="people-capacity" aria-hidden="true">
          {active.map((task, index) => {
            const points = getTaskLoadPoints(task);
            used += points;
            // The same rounding as the percentage, so the bar and the number agree.
            const tone = isOver && isOverCapacity(Math.round(used / PERSON_CAPACITY_POINTS * 100)) ? 'over' : index % 2 ? 'odd' : 'even';
            return <span key={task.id} data-tone={tone} style={{ flexGrow: points }} />;
          })}
          {total < PERSON_CAPACITY_POINTS && <span style={{ flexGrow: PERSON_CAPACITY_POINTS - total }} />}
        </div>
        <p>{describeCapacity(active)}</p>
        <p className="people-context-note">An estimate from each task’s size, complexity and status.</p>
        <ul>
          {active.slice(0, MAX_CAPACITY_TASKS).map(task => (
            <li key={task.id}>
              <button type="button" className="people-context-row" title={task.title} onClick={() => onTaskClick(task)}>
                <span className="people-context-name">{task.title}</span><span className="people-context-value">{getTaskLoadContributionPercent(task)}%</span>
              </button>
            </li>
          ))}
          {active.length > MAX_CAPACITY_TASKS && <li className="people-context-row people-context-value">{active.length - MAX_CAPACITY_TASKS} more</li>}
        </ul>
      </section>
      {withRoom.length > 0 && (
        <section>
          <h3>Who has room</h3>
          <ul>
            {withRoom.map(entry => (
              <li key={entry.person.id}>
                <button type="button" className="people-context-row" onClick={() => onSelect(entry.person.id)}>
                  <PersonAvatar name={entry.person.name} size="small" />
                  <span className="people-context-name">{entry.person.name}</span><span className="people-context-value">{entry.load.execution}%</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {inProjects.length > 0 && (
        <section>
          <h3>Projects</h3>
          <ul>
            {inProjects.map(({ project, count }) => (
              <li key={project.id} className="people-context-row">
                <ProjectColorDot project={project} className="mx-[5px] size-2.5 shrink-0 rounded-[3px]" />
                <span className="people-context-name" title={project.name}>{project.name}</span><span className="people-context-value">{countTasks(count)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {agents.length > 0 && (
        <section>
          <h3>Agents helping</h3>
          <ul>
            {agents.map(({ agent, count }) => (
              <li key={agent.id} className="people-context-row">
                <span className="person-avatar" data-size="small" aria-hidden="true"><AgentIcon className="size-3" /></span>
                <span className="people-context-name">{agent.name}</span><span className="people-context-value">{countTasks(count)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </aside>
  );
}
