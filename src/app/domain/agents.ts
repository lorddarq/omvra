// What each agent is doing, taken from its sessions, and what it has used. Nothing here is saved.
import type { GoalRecord, Person, ProjectMilestone, StatusColumn, Task, TimelineSwimlane } from '../types.ts';
import { agentRuntimeTurnState, isAgentRuntimeTurnInFlight, type AgentRuntimeTurnProjection } from '../utils/agentRuntimeActivity.ts';
import { getAttentionState, type AttentionKind, type AttentionState } from '../utils/attention.ts';
import { formatShortDate, toLocalISODate } from '../utils/date.ts';
import { getMilestoneForTask, getTaskProjectIds } from '../utils/roadmap.ts';
import { countOf, describeTokenCoverage, formatMinutes, formatTokens, type HistoryState } from './allocationReport.ts';
import type { ContributorFigure, TokenFigure, WorkHistory, WorkspaceFigures } from './figures.ts';
import { getTasksLedBy, isFinished } from './people.ts';

export type SessionGroupId = 'now' | 'needs-you' | 'recent';
export const SESSION_GROUPS: Array<{ id: SessionGroupId; label: string }> = [{ id: 'now', label: 'Now' }, { id: 'needs-you', label: 'Needs you' }, { id: 'recent', label: 'Recent' }];

/** One session as the supervisor knows it. */
export interface SupervisedSession {
  binding: {
    id: string;
    state: string;
    updatedAt?: string;
    scope?: { kind?: string; taskId?: string; goalId?: string; goalElementId?: string; executionAttemptId?: string; contributionId?: string };
    turn?: AgentRuntimeTurnProjection & { updatedAt?: string; startedAt?: string };
  };
  task?: Task;
  attention?: AttentionState;
}

export interface AgentWork<Session extends SupervisedSession = SupervisedSession> {
  session: Session;
  group: SessionGroupId;
  title: string;
  /** "Omvra desktop · Active execution" */
  detail: string;
  label: string;
  kind?: AttentionKind;
  at: string;
}

export type AgentStateId = 'working' | 'needs-you' | 'idle';
export interface AgentEntry<Session extends SupervisedSession = SupervisedSession> {
  agent: Person;
  state: AgentStateId;
  badge: { label: string; tone?: 'positive' | 'warning' | 'danger' } | null;
  work: AgentWork<Session>[];
}

const NEEDS_YOU = new Set<AttentionKind>(['needs-input', 'permission-required', 'failed', 'blocked', 'review', 'outcome-review', 'interrupted', 'batch-finished']);
const BADGES: Partial<Record<AttentionKind, AgentEntry['badge']>> = {
  'needs-input': { label: 'Question', tone: 'warning' },
  'permission-required': { label: 'Permission', tone: 'warning' },
  failed: { label: 'Failed', tone: 'danger' },
  blocked: { label: 'Blocked', tone: 'danger' },
  interrupted: { label: 'Interrupted', tone: 'warning' },
};

/** Who runs a session: its attempt says, then the contribution, then whoever leads the task. */
export function ownerOf({ binding: { scope }, task }: SupervisedSession, attempts: Map<string, string | null>, goals: GoalRecord[]): string | undefined {
  if (scope?.kind === 'goal-node') return goals.find(goal => goal.id === scope.goalId)?.elements.find(element => element.id === scope.goalElementId)?.assigneeId;
  return (scope?.executionAttemptId && attempts.get(scope.executionAttemptId))
    || task?.collaboration?.contributions.find(item => item.id === scope?.contributionId)?.personId
    || task?.assigneeId;
}

export function describeWork<Session extends SupervisedSession>(session: Session, projects: TimelineSwimlane[], goals: GoalRecord[]): AgentWork<Session> {
  const { binding, task } = session;
  // The session decides what the agent is doing, even on a task that is already in review or done.
  const waiting = agentRuntimeTurnState(binding) === 'waiting-input';
  const attention = waiting && !['needs-input', 'permission-required', 'interrupted'].includes(session.attention?.kind ?? '') ? getAttentionState('needs-input') : session.attention;
  const running = isAgentRuntimeTurnInFlight(binding) && !waiting;
  const goal = binding.scope?.kind === 'goal-node' ? goals.find(item => item.id === binding.scope?.goalId) : undefined;
  const project = task && projects.find(item => getTaskProjectIds(task).includes(item.id));
  const label = running && attention?.kind !== 'starting' && attention?.kind !== 'stopping' ? 'Working' : attention?.label ?? 'State unknown';
  return {
    session,
    group: running ? 'now' : attention && NEEDS_YOU.has(attention.kind) ? 'needs-you' : 'recent',
    title: task?.title ?? goal?.title ?? (goal || binding.scope?.kind === 'goal-node' ? 'A workflow that was removed' : 'A task that was removed'),
    detail: [project?.name ?? (binding.scope?.kind === 'goal-node' ? 'Workflow' : undefined), label].filter(Boolean).join(' · '),
    label,
    kind: running ? 'active' : attention?.kind,
    at: (running ? binding.turn?.startedAt : undefined) ?? binding.updatedAt ?? '',
  };
}

/** Every agent with its latest session per task, in the state those sessions are in. */
export function buildAgentEntries<Session extends SupervisedSession>({ people, sessions, work, goals, projects }: {
  people: Person[];
  /** Newest first. */
  sessions: Session[];
  work: WorkHistory;
  goals: GoalRecord[];
  projects: TimelineSwimlane[];
}): AgentEntry<Session>[] {
  const attempts = new Map(work.attempts.map(attempt => [attempt.id, attempt.personId]));
  const byAgent = new Map<string, AgentWork<Session>[]>();
  const seen = new Set<string>();
  sessions.forEach(session => {
    const owner = ownerOf(session, attempts, goals);
    if (!owner) return;
    const { scope } = session.binding;
    // An older session of the same work says nothing about now, unless it is still running.
    const key = `${owner}\n${scope?.taskId ?? `${scope?.goalId}/${scope?.goalElementId}`}`;
    if (seen.has(key) && !isAgentRuntimeTurnInFlight(session.binding)) return;
    seen.add(key);
    byAgent.set(owner, [...(byAgent.get(owner) ?? []), describeWork(session, projects, goals)]);
  });
  return people.filter(person => person.kind === 'agentic').map((agent): AgentEntry<Session> => {
    const own = byAgent.get(agent.id) ?? [];
    const needs = own.filter(item => item.group === 'needs-you');
    const state: AgentStateId = own.some(item => item.group === 'now') ? 'working' : needs.length > 0 ? 'needs-you' : 'idle';
    // Something the agent waits for or that broke comes before finished work to look at.
    const urgent = needs.map(item => item.kind && BADGES[item.kind]).find(Boolean);
    return { agent, work: own, state, badge: state === 'working' ? { label: 'Working', tone: 'positive' } : state === 'needs-you' ? urgent ?? { label: 'Review', tone: 'warning' } : null };
  });
}

export function groupAgents<Session extends SupervisedSession>(entries: AgentEntry<Session>[], query = '', isKnown = true) {
  const search = query.trim().toLocaleLowerCase();
  const matching = entries
    .filter(({ agent }) => !search || `${agent.name}\n${agent.role}`.toLocaleLowerCase().includes(search))
    .sort((left, right) => left.agent.name.localeCompare(right.agent.name));
  if (!isKnown) return matching.length > 0 ? [{ id: 'idle' as AgentStateId, label: 'All agents', agents: matching }] : [];
  return ([['working', 'Working'], ['needs-you', 'Needs you'], ['idle', 'Idle']] as const)
    .map(([id, label]) => ({ id: id as AgentStateId, label, agents: matching.filter(entry => entry.state === id) }))
    .filter(group => group.agents.length > 0);
}

/** "14 min", "5h", "Mon", "18 Dec": short, because it stands at the end of a row. */
export function formatSince(at: string, now: Date): string {
  const then = new Date(at);
  if (!at || Number.isNaN(then.getTime())) return '';
  const minutes = Math.max(0, Math.floor((now.getTime() - then.getTime()) / 60_000));
  if (minutes < 1) return 'now';
  if (minutes < 60) return `${minutes} min`;
  if (minutes < 24 * 60) return `${Math.floor(minutes / 60)}h`;
  if (minutes < 6 * 24 * 60) return then.toLocaleDateString(undefined, { weekday: 'short' });
  return formatShortDate(toLocalISODate(then)) ?? '';
}

export interface AgentReportRow {
  agent: Person | null;
  name: string;
  role?: string;
  removed: boolean;
  led: number;
  helped: number;
  loggedMinutes: number;
  logged: string;
  usage: TokenFigure;
  tokens: string;
  /** "10 of 13" */
  reporting: string;
}

export interface AgentReportTask { title: string; status: string; milestone?: string; project?: string; date: string | null; late: boolean; finished: boolean }

export interface AgentsReport {
  /** One agent, or everyone who ever worked here. */
  agent: Person | null;
  rows: AgentReportRow[];
  total: Omit<AgentReportRow, 'agent' | 'name' | 'role' | 'removed'>;
  /** Unfinished work first led by these agents. */
  tasks: Array<AgentReportTask & { agent: string }>;
  basis: string[];
}

const NO_USAGE: TokenFigure = { tokens: null, sessions: 0, sessionsReporting: 0 };
const capitalize = (text: string) => text[0].toUpperCase() + text.slice(1);

export const addUsage = (rows: TokenFigure[]): TokenFigure => rows.reduce((sum, row) => ({
  tokens: row.tokens === null ? sum.tokens : (sum.tokens ?? 0) + row.tokens,
  sessions: sum.sessions + row.sessions,
  sessionsReporting: sum.sessionsReporting + row.sessionsReporting,
}), NO_USAGE);

/** The same figures for the profile, the report of one agent and the report of all of them. */
export function buildAgentsReport({ agentId, people, tasks, projects, milestones, statusColumns, figures, history, work, today }: {
  agentId?: string;
  people: Person[];
  tasks: Task[];
  projects: TimelineSwimlane[];
  milestones: ProjectMilestone[];
  statusColumns: StatusColumn[];
  figures: WorkspaceFigures;
  history: HistoryState;
  work: WorkHistory;
  today: Date;
}): AgentsReport {
  const agents = people.filter(person => person.kind === 'agentic');
  const figureById = new Map(figures.contributors.filter(item => item.kind === 'agentic').map(item => [item.personId, item]));
  // Agents that have not worked yet are listed too, and so are removed ones: their work still counts.
  const ids = agentId ? [agentId] : [...new Set([...figureById.keys(), ...agents.map(agent => agent.id)])];
  const describe = (figure: Pick<ContributorFigure, 'tasksLed' | 'tasksHelped' | 'loggedMinutes' | 'usage'>) => ({
    led: figure.tasksLed, helped: figure.tasksHelped, loggedMinutes: figure.loggedMinutes, logged: formatMinutes(figure.loggedMinutes), usage: figure.usage,
    tokens: figure.usage.sessions === 0 && history === 'ready' ? 'No sessions' : capitalize(formatTokens(figure.usage, history)),
    reporting: history !== 'ready' || figure.usage.sessions === 0 ? '–' : `${figure.usage.sessionsReporting} of ${figure.usage.sessions}`,
  });
  const rows = ids.map((id): AgentReportRow => {
    const agent = agents.find(item => item.id === id) ?? null;
    const figure = figureById.get(id);
    return {
      agent, name: agent?.name ?? figure?.name ?? 'Removed agent', role: agent?.role ?? figure?.role, removed: !agent,
      ...describe(figure ?? { tasksLed: 0, tasksHelped: 0, loggedMinutes: 0, usage: NO_USAGE }),
    };
  });
  const sum = (pick: (row: AgentReportRow) => number) => rows.reduce((value, row) => value + pick(row), 0);
  const usage = addUsage(rows.map(row => row.usage));
  const elsewhere = agentId ? 0 : work.sessions.length - usage.sessions;
  const day = toLocalISODate(today);
  return {
    agent: agentId ? rows[0].agent : null,
    rows,
    total: describe({ tasksLed: sum(row => row.led), tasksHelped: sum(row => row.helped), loggedMinutes: sum(row => row.loggedMinutes), usage }),
    tasks: rows.flatMap(row => (row.agent ? getTasksLedBy(tasks, row.agent.id).filter(task => !task.archived).map(task => {
      const finished = isFinished(task, statusColumns);
      return {
        agent: row.name, title: task.title, status: statusColumns.find(column => column.id === task.status)?.title ?? 'Other', finished,
        milestone: getMilestoneForTask(task, milestones)?.title, project: projects.find(project => getTaskProjectIds(task).includes(project.id))?.name,
        date: formatShortDate(task.endDate), late: !finished && Boolean(task.endDate && task.endDate < day),
      };
    }) : [])),
    basis: [
      `Tokens are the amount of text an agent read and wrote, as its app reported it. This is not a bill. ${describeTokenCoverage(usage, history)}`,
      ...(history === 'ready' && elsewhere > 0 ? [`${countOf(elsewhere, 'session')} ${elsewhere === 1 ? 'is' : 'are'} in no row, because Omvra does not know which agent ran ${elsewhere === 1 ? 'it' : 'them'} or the task was set aside.`] : []),
      'An agent leads the tasks assigned to it. It helped where it did part of a task that someone else leads. Logged time is what was recorded on tasks.',
    ],
  };
}
