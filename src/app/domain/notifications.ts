// What agents need from a person, what they are doing, and what was dealt with. Nothing here is saved:
// an item leaves "Needs you" when its question is answered or its task moves on, not when it is opened.
import type { GoalRecord, Person, StatusColumn, Task, TaskStatus, TimelineSwimlane } from '../types.ts';
import { isAgentRuntimeTurnInFlight } from '../utils/agentRuntimeActivity.ts';
import { formatShortDate, toLocalISODate } from '../utils/date.ts';
import { getTaskProjectIds } from '../utils/roadmap.ts';
import { getRoadmapStage } from '../utils/statusColumnSemantics.ts';
import { describeWork, formatSince, ownerOf, type SupervisedSession } from './agents.ts';
import type { WorkHistory } from './figures.ts';

export type NotificationKind = 'question' | 'permission' | 'review' | 'problem' | 'working' | 'earlier';
export type NotificationTone = 'info' | 'warning' | 'danger' | 'positive';
export type NotificationGroupId = 'needs-you' | 'working' | 'earlier';

export interface NotificationItem<Session extends SupervisedSession = SupervisedSession> {
  id: string;
  kind: NotificationKind;
  title: string;
  /** Null when nobody leads the task or the agent was removed. */
  agent: Person | null;
  agentName: string;
  project?: string;
  task?: Task;
  session?: Session;
  /** "Failed", "Working", or how earlier work ended: "Done", "Stopped". */
  label: string;
  tone?: NotificationTone;
  at: string;
}

const REVIEW_COLUMN_IDS = new Set(['requires-human-review', 'ready-human']);
const PROBLEMS = new Map<string | undefined, { label: string; tone: NotificationTone }>([
  ['failed', { label: 'Failed', tone: 'danger' }],
  ['blocked', { label: 'Blocked', tone: 'danger' }],
  ['interrupted', { label: 'Interrupted', tone: 'warning' }],
]);
const FINISHED_ROUND = new Set<string | undefined>(['batch-finished', 'outcome-review']);
const ENDINGS = new Map<string | undefined, string>([['cancelled', 'Stopped'], ['closed', 'Closed'], ['complete', 'Done'], ['review', 'Sent back'], ['batch-finished', 'Finished'], ['outcome-review', 'Finished']]);
/** A session that broke long ago and that nobody went back to is history. */
const PROBLEM_DAYS = 7;
const MAX_EARLIER = 10;

/** Review columns can be renamed and added, so the column says what it is for. The two extra ids are the ones agents hand work in to. */
export const isInReview = (task: Task, columns: StatusColumn[]) => REVIEW_COLUMN_IDS.has(task.status) || getRoadmapStage(columns, task.status) === 'in-review';

/** Where accepted work goes, and where work goes that needs changes. */
export function statusForStage(columns: StatusColumn[], stage: 'complete' | 'in-progress'): TaskStatus {
  const usual = stage === 'complete' ? 'done' : 'in-progress';
  const matching = columns.filter(column => getRoadmapStage(columns, column.id) === stage);
  return (matching.find(column => column.id === usual) ?? matching[0])?.id as TaskStatus ?? usual;
}

export function buildNotifications<Session extends SupervisedSession>({ people, tasks, projects, statusColumns, sessions, goals, attempts, now }: {
  people: Person[];
  tasks: Task[];
  projects: TimelineSwimlane[];
  statusColumns: StatusColumn[];
  /** Newest first. */
  sessions: Session[];
  goals: GoalRecord[];
  attempts: WorkHistory['attempts'];
  now: Date;
}): NotificationItem<Session>[] {
  const agents = new Map(people.filter(person => person.kind === 'agentic').map(person => [person.id, person]));
  const owners = new Map(attempts.map(attempt => [attempt.id, attempt.personId]));
  const items = new Map<string, NotificationItem<Session>>();
  const projectOf = (task: Task) => projects.find(project => getTaskProjectIds(task).includes(project.id))?.name;
  const staleBefore = now.getTime() - PROBLEM_DAYS * 24 * 60 * 60_000;

  for (const session of sessions) {
    const { binding, task } = session;
    const isGoal = binding.scope?.kind === 'goal-node';
    if (!task && !isGoal) continue;
    const id = task ? `task-${task.id}` : `session-${binding.id}`;
    // The newest session speaks for the task, unless an older one is still going.
    if (items.has(id) && !isAgentRuntimeTurnInFlight(binding)) continue;
    const work = describeWork(session, projects, goals);
    const agent = agents.get(ownerOf(session, owners, goals) ?? '') ?? null;
    const base = { id, title: work.title, agent, agentName: agent?.name ?? 'The agent', project: task ? projectOf(task) : 'Workflow', task, session, at: work.at };
    const isRecent = !(Date.parse(work.at) < staleBefore);
    const problem = PROBLEMS.get(work.kind);

    if (work.kind === 'needs-input') items.set(id, { ...base, kind: 'question', label: 'Question', tone: 'info' });
    else if (work.kind === 'permission-required') items.set(id, { ...base, kind: 'permission', label: 'Permission', tone: 'warning' });
    else if (work.group === 'now') items.set(id, { ...base, kind: 'working', label: 'Working', tone: 'positive' });
    // Only questions and running work of a workflow can be dealt with from here.
    else if (!task) continue;
    else if (getRoadmapStage(statusColumns, task.status) === 'complete') items.set(id, { ...base, kind: 'earlier', label: 'Done', at: task.completedAt ?? work.at });
    else if (task.archived) items.set(id, { ...base, kind: 'earlier', label: ENDINGS.get(work.kind) ?? 'Closed' });
    else if (isInReview(task, statusColumns)) items.set(id, { ...base, kind: 'review', label: 'Review', tone: 'warning', at: task.mcpUpdatedAt ?? work.at });
    else if (problem && isRecent) items.set(id, { ...base, kind: 'problem', ...problem });
    else if (FINISHED_ROUND.has(work.kind) && isRecent) items.set(id, { ...base, kind: 'review', label: 'Review', tone: 'warning' });
    else items.set(id, { ...base, kind: 'earlier', label: problem?.label ?? ENDINGS.get(work.kind) ?? 'Closed' });
  }

  // Agents connected over MCP hand in work without a session here.
  for (const task of tasks) {
    const agent = agents.get(task.assigneeId ?? '');
    const id = `task-${task.id}`;
    if (!agent || items.has(id)) continue;
    const base = { id, title: task.title, agent, agentName: agent.name, project: projectOf(task), task };
    if (getRoadmapStage(statusColumns, task.status) === 'complete') {
      if (task.completedAt) items.set(id, { ...base, kind: 'earlier', label: 'Done', at: task.completedAt });
    } else if (!task.archived && isInReview(task, statusColumns)) items.set(id, { ...base, kind: 'review', label: 'Review', tone: 'warning', at: task.mcpUpdatedAt ?? '' });
  }

  // An agent that is waiting comes before finished work.
  const rank = (item: NotificationItem) => (item.kind === 'question' || item.kind === 'permission' ? 0 : 1);
  return [...items.values()].sort((left, right) => rank(left) - rank(right) || (Date.parse(right.at) || 0) - (Date.parse(left.at) || 0));
}

const groupOf = (kind: NotificationKind): NotificationGroupId => (kind === 'working' || kind === 'earlier' ? kind : 'needs-you');

export type NotificationPeriod = 'any' | 'today' | 'week' | 'month' | 'older';
export interface NotificationFilters {
  query: string;
  /** A project's id, or one of the values below. */
  project: string;
  period: NotificationPeriod;
}
export const ALL_PROJECTS = '__all__', NO_PROJECT = '__none__', WORKFLOWS = '__workflows__';
export const NO_NOTIFICATION_FILTERS: NotificationFilters = { query: '', project: ALL_PROJECTS, period: 'any' };
export const isFilteringNotifications = ({ query, project, period }: NotificationFilters) => Boolean(query.trim()) || project !== ALL_PROJECTS || period !== 'any';

const placesOf = (item: NotificationItem): string[] => {
  if (!item.task) return [WORKFLOWS];
  const ids = getTaskProjectIds(item.task);
  return ids.length > 0 ? ids : [NO_PROJECT];
};

function isInPeriod(at: string, period: NotificationPeriod, now: Date): boolean {
  if (period === 'any') return true;
  const time = Date.parse(at);
  if (Number.isNaN(time)) return false;
  // Whole days here, so "Last 7 days" is today and the six days before it.
  const startOf = (days: number) => new Date(now.getFullYear(), now.getMonth(), now.getDate() - days + 1).getTime();
  if (period === 'older') return time < startOf(30);
  return time >= startOf(period === 'today' ? 1 : period === 'week' ? 7 : 30);
}

/** Every word has to be somewhere in the title, agent, project or state. */
export function filterNotifications<Item extends NotificationItem>(items: Item[], { query, project, period }: NotificationFilters, now: Date): Item[] {
  const words = query.toLocaleLowerCase().split(/\s+/).filter(Boolean);
  return items.filter(item => {
    const text = `${item.title}\n${item.agentName}\n${item.project ?? ''}\n${item.label}`.toLocaleLowerCase();
    return words.every(word => text.includes(word)) && (project === ALL_PROJECTS || placesOf(item).includes(project)) && isInPeriod(item.at, period, now);
  });
}

/** Only projects with something to show. The chosen one stays, also when its last item leaves. */
export function notificationProjects(items: NotificationItem[], projects: TimelineSwimlane[], chosen: string): Array<{ id: string; name: string }> {
  const used = new Set([...items.flatMap(placesOf), chosen]);
  return [...projects.map(({ id, name }) => ({ id, name })), { id: WORKFLOWS, name: 'Workflows' }, { id: NO_PROJECT, name: 'No project' }].filter(option => used.has(option.id));
}

/** `total` can be more than the items: the list starts with the latest of what was dealt with. */
export function groupNotifications<Item extends NotificationItem>(items: Item[], showAll = false) {
  return ([['needs-you', 'Needs you'], ['working', 'Working now'], ['earlier', 'Earlier']] as const)
    .map(([id, label]) => {
      const own = items.filter(item => groupOf(item.kind) === id);
      return { id, label, total: own.length, items: id === 'earlier' && !showAll ? own.slice(0, MAX_EARLIER) : own };
    })
    .filter(group => group.items.length > 0);
}

export const countNeedsYou = (items: NotificationItem[]) => items.filter(item => groupOf(item.kind) === 'needs-you').length;

/** "Done yesterday", "Stopped 15 Dec" */
export function describeEnding({ label, at }: Pick<NotificationItem, 'label' | 'at'>, now: Date): string {
  const then = new Date(at);
  if (Number.isNaN(then.getTime())) return label;
  const day = toLocalISODate(then);
  if (day === toLocalISODate(now)) return `${label} today`;
  if (day === toLocalISODate(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1))) return `${label} yesterday`;
  return `${label} ${formatShortDate(day)}`;
}

/** "just now", "12 min ago", "on Mon", for inside a sentence. */
export function describeSince(at: string, now: Date): string {
  const since = formatSince(at, now);
  return !since ? '' : since === 'now' ? 'just now' : /^\d+( min|h)$/.test(since) ? `${since} ago` : `on ${since}`;
}

const COMPLETION = /<!-- MCP_COMPLETION_START -->([\s\S]*?)(?:<!-- MCP_COMPLETION_END -->|$)/g;

/** Agents write their handover into the task's notes. Apart, the two answer different questions. */
export function splitTaskNotes(notes = ''): { asked: string; handover: string } {
  const handover = [...notes.matchAll(COMPLETION)].at(-1)?.[1].replace(/^\s*#+ Agent Completion\s*/, '').replace(/^- /, '').trim() ?? '';
  return { asked: notes.replace(COMPLETION, '').trim(), handover };
}
