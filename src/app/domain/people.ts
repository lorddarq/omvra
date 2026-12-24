// Who has room, and what happens to a person's work when they are assigned more or removed.
// The load rules themselves are in utils/taskLoad.ts. Nothing here is saved.
import type { Person, StatusColumn, Task } from '../types.ts';
import { buildTaskAssignmentValue } from '../utils/taskAssignment.ts';
import { getLoadPercentageForTasks, getTaskLoadPoints, PERSON_CAPACITY_POINTS } from '../utils/taskLoad.ts';
import { getRoadmapStage } from '../utils/statusColumnSemantics.ts';

/** Which columns count towards each load. The app shell works these out from the board's settings. */
export interface LoadStatuses {
  execution: readonly string[];
  pipeline: readonly string[];
}

export interface PersonLoad {
  execution: number;
  pipeline: number;
}

export type LoadGroupId = 'over' | 'working' | 'free';

export interface PersonWithLoad {
  person: Person;
  load: PersonLoad;
}

export interface LoadGroup {
  id: LoadGroupId;
  label: string;
  people: PersonWithLoad[];
}

export const DEFAULT_PERSON_ROLE = 'Team Member';
const GROUP_LABELS: Record<LoadGroupId, string> = { over: 'Over capacity', working: 'Working', free: 'Free' };

const isAgent = (person: Person) => person.kind === 'agentic';
const inStatuses = (tasks: Task[], statuses: readonly string[]) => tasks.filter(task => statuses.includes(task.status));
const count = (total: number, one: string) => `${total} ${total === 1 ? one : `${one}s`}`;

export const isOverCapacity = (percentage: number) => percentage > 100;

export function getHumans(people: Person[]): Person[] {
  return people.filter(person => !isAgent(person));
}

export function getTasksLedBy(tasks: Task[], personId: string): Task[] {
  return tasks.filter(task => task.assigneeId === personId);
}

export function isFinished(task: Task, columns: StatusColumn[]): boolean {
  return getRoadmapStage(columns, task.status) === 'complete';
}

/** The one place a person's load is worked out, for every surface that shows it. */
export function getLoad(tasks: Task[], statuses: LoadStatuses): PersonLoad {
  return {
    execution: getLoadPercentageForTasks(inStatuses(tasks, statuses.execution)),
    pipeline: getLoadPercentageForTasks(inStatuses(tasks, statuses.pipeline)),
  };
}

export function getInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const letters = words.length > 1 ? [words[0], words[words.length - 1]].map(word => [...word][0]) : [...(words[0] ?? '')].slice(0, 2);
  return letters.join('').toLocaleUpperCase() || '?';
}

/** Everyone except agents, busiest first, in the three groups. Empty groups are left out. */
export function groupPeopleByLoad(people: Person[], tasks: Task[], statuses: LoadStatuses, query = ''): LoadGroup[] {
  const tasksByPerson = new Map<string, Task[]>();
  tasks.forEach(task => {
    if (!task.assigneeId) return;
    const led = tasksByPerson.get(task.assigneeId);
    if (led) led.push(task);
    else tasksByPerson.set(task.assigneeId, [task]);
  });
  const search = query.trim().toLocaleLowerCase();
  const entries = getHumans(people)
    .filter(person => !search || `${person.name}\n${person.role}`.toLocaleLowerCase().includes(search))
    .map(person => ({ person, load: getLoad(tasksByPerson.get(person.id) ?? [], statuses) }))
    .sort((left, right) => right.load.execution - left.load.execution || left.person.name.localeCompare(right.person.name));
  const groupOf = ({ load }: PersonWithLoad): LoadGroupId => (isOverCapacity(load.execution) ? 'over' : load.execution > 0 ? 'working' : 'free');
  return (['over', 'working', 'free'] as const)
    .map(id => ({ id, label: GROUP_LABELS[id], people: entries.filter(entry => groupOf(entry) === id) }))
    .filter(group => group.people.length > 0);
}

/** Tasks that count towards the load now, heaviest first. */
export function getActiveTasks(tasks: Task[], statuses: LoadStatuses): Task[] {
  return inStatuses(tasks, statuses.execution).sort((left, right) => getTaskLoadPoints(right) - getTaskLoadPoints(left));
}

export function describeCapacity(activeTasks: Task[]): string {
  const total = activeTasks.reduce((sum, task) => sum + getTaskLoadPoints(task), 0);
  const points = (value: number) => String(Number(value.toFixed(1)));
  if (activeTasks.length === 0) return `Nothing in progress or review. ${PERSON_CAPACITY_POINTS} of ${PERSON_CAPACITY_POINTS} points free.`;
  const rest = isOverCapacity(getLoadPercentageForTasks(activeTasks))
    ? `${points(total - PERSON_CAPACITY_POINTS)} points over.`
    : `${points(Math.max(0, PERSON_CAPACITY_POINTS - total))} points free.`;
  return `${points(total)} of ${PERSON_CAPACITY_POINTS} points in progress or review. ${rest}`;
}

/** Also true for a task whose owner was removed by someone else in the meantime. */
export const hasNoOwner = (task: Task, people: Person[]) => !task.assigneeId || !people.some(person => person.id === task.assigneeId);

/** Tasks nobody leads, that can be given to someone. Soonest due first, then the ones without a date. */
export function getAssignableTasks(tasks: Task[], columns: StatusColumn[], people: Person[]): Task[] {
  return tasks
    .filter(task => hasNoOwner(task, people) && !task.archived && !isFinished(task, columns)
      // Work that agents already delivered to keeps its overseer until someone resolves it on the task.
      && !task.collaboration?.contributions.some(contribution => contribution.state !== 'pending'))
    .sort((left, right) => (left.endDate || '9999').localeCompare(right.endDate || '9999'));
}

export interface LoadChange {
  text: string;
  overCapacity: boolean;
}

/** Says how a load changes, before anything is saved. Null when it does not. */
export function describeLoadChange(before: PersonLoad, after: PersonLoad, name?: string): LoadChange | null {
  const parts = ([['execution', 'execution load'], ['pipeline', 'pipeline load']] as const)
    .filter(([key]) => before[key] !== after[key])
    .map(([key, label]) => `${label} goes from ${before[key]}% to ${after[key]}%${isOverCapacity(after[key]) ? ', which is over capacity' : ''}`);
  if (parts.length === 0) return null;
  const sentence = name ? `${name}’s ${parts.join('. Their ')}` : parts.map(part => part[0].toUpperCase() + part.slice(1)).join('. ');
  return {
    text: `${sentence}${name ? '.' : ''}`,
    overCapacity: (['execution', 'pipeline'] as const).some(key => before[key] !== after[key] && isOverCapacity(after[key])),
  };
}

/** The load someone would have with more tasks. Uses the same rule as the load on screen. */
export function previewLoad(tasks: Task[], personId: string, added: Task[], statuses: LoadStatuses, name?: string): LoadChange | null {
  const current = getTasksLedBy(tasks, personId);
  return describeLoadChange(getLoad(current, statuses), getLoad([...current, ...added], statuses), name);
}

/** Gives tasks that still have no owner to a person. */
export function assignTasks(tasks: Task[], taskIds: readonly string[], personId: string, people: Person[]): Task[] {
  const ids = new Set(taskIds);
  return tasks.map(task => (ids.has(task.id) && hasNoOwner(task, people) ? { ...task, ...buildTaskAssignmentValue(personId, task.collaboration?.contributions ?? []) } : task));
}

/** Unassigns a removed person, but keeps who they were for past figures. */
export function removePersonFromTask(task: Task, personId: string, person?: Person): Task {
  const led = task.assigneeId === personId;
  const helped = task.collaboration?.contributions.some(item => item.personId === personId);
  if (!led && !helped) return task;
  const former = person && { id: person.id, name: person.name, role: person.role, kind: person.kind === 'agentic' ? 'agentic' as const : 'human' as const, led };
  return {
    ...task,
    ...(led ? { assigneeId: undefined } : {}),
    ...(former ? { formerContributors: [...(task.formerContributors || []).filter(item => item.id !== personId), former] } : {}),
  };
}

/** Takes a removed person off their tasks, and gives the unfinished ones to someone else if asked. */
export function releaseTasks(tasks: Task[], person: Person, handover?: { toPersonId: string; columns: StatusColumn[] }): Task[] {
  return tasks.map(task => {
    const next = removePersonFromTask(task, person.id, person);
    if (!handover || task.assigneeId !== person.id || isFinished(task, handover.columns)) return next;
    return {
      ...next,
      assigneeId: handover.toPersonId,
      ...(task.collaboration ? { collaboration: { ...task.collaboration, orchestratorId: handover.toPersonId } } : {}),
    };
  });
}

export interface PersonDeleteSummary {
  unfinished: Task[];
  finished: Task[];
  intro: string;
  /** What happens to finished work, and that there is no way back. */
  outcome: string;
}

/** What deleting a person does to their tasks. Must match releaseTasks. */
export function describePersonDelete(person: Person, tasks: Task[], columns: StatusColumn[], canHandOver: boolean): PersonDeleteSummary {
  const led = getTasksLedBy(tasks, person.id);
  const finished = led.filter(task => isFinished(task, columns));
  const unfinished = led.filter(task => !isFinished(task, columns));
  const them = unfinished.length === 1 ? 'it' : 'them';
  const intro = unfinished.length === 0
    ? `${person.name} leads no unfinished tasks.`
    : `${person.name} leads ${count(unfinished.length, 'unfinished task')}. ${canHandOver
      ? `Hand ${them} over now, or ${unfinished.length === 1 ? 'it' : 'they'} will have no owner.`
      : `${unfinished.length === 1 ? 'It' : 'They'} will have no owner, because there is no one to hand ${them} to.`}`;
  const outcome = [
    finished.length > 0
      ? `The ${count(finished.length, 'finished task')} ${finished.length === 1 ? 'stays in its project' : 'stay in their projects'} without an owner, and reports keep ${person.name}’s name.`
      : '',
    'This can’t be undone.',
  ].filter(Boolean).join(' ');
  return { unfinished, finished, intro, outcome };
}

const STAGE_ORDER = ['in-review', 'in-progress', 'excluded', 'not-started', 'complete'];

/** One group per board column that has tasks, with the work closest to done first and finished work last. */
export function groupTasksByColumn(tasks: Task[], columns: StatusColumn[]): Array<{ column: StatusColumn; tasks: Task[]; finished: boolean }> {
  const known = new Set(columns.map(column => column.id));
  const missing = [...new Set(tasks.map(task => task.status as string))].filter(id => !known.has(id)).map(id => ({ id, title: 'Other' }));
  const rank = (column: StatusColumn) => STAGE_ORDER.indexOf(getRoadmapStage(columns, column.id));
  return [...columns, ...missing]
    .sort((left, right) => rank(left) - rank(right))
    .map(column => ({
      column,
      tasks: tasks.filter(task => task.status === column.id).sort((left, right) => (left.endDate || '9999').localeCompare(right.endDate || '9999')),
      finished: getRoadmapStage(columns, column.id) === 'complete',
    }))
    .filter(group => group.tasks.length > 0);
}
