// Project health, contribution and token figures. The rules, with a worked
// example, are in docs/architecture/project-figures.md. Nothing here is saved.
import type { FormerContributor, Person, PersonKind, ProjectMilestone, StatusColumn, Task, TimelineSwimlane } from '../types.ts';
import { parseISODateLocal } from '../utils/date.ts';
import { getRoadmapStage } from '../utils/statusColumnSemantics.ts';
import { getTaskEffort } from '../utils/taskLoad.ts';
import { getMilestoneForTask, getMilestoneProjectIds, getTaskProjectIds, summarizeMilestone } from './roadmap.ts';
import type { MilestoneHealth, RoadmapMilestoneSummary } from './roadmap.ts';

/** One agent session as the history database knows it. `tokens` is null when the provider reported nothing usable. */
export interface SessionUsage {
  sessionId: string;
  taskId: string | null;
  attemptId: string | null;
  contributionId: string | null;
  tokens: number | null;
}

/** Who worked on one attempt at a task. */
export interface AttemptRecord {
  id: string;
  taskId: string;
  contributionId: string | null;
  personId: string | null;
}

export interface WorkHistory {
  sessions: SessionUsage[];
  attempts: AttemptRecord[];
}

export interface TokenFigure {
  /** Sum of what was reported, or null for "not reported". Never zero in place of a missing report. */
  tokens: number | null;
  sessions: number;
  sessionsReporting: number;
}

export interface ContributorFigure {
  personId: string;
  name: string;
  role?: string;
  kind: PersonKind;
  removed: boolean;
  /** Whole percent, or null while no started task has a contributor. */
  sharePercent: number | null;
  tasksLed: number;
  tasksHelped: number;
  loggedMinutes: number;
  usage: TokenFigure;
}

export interface ContributorTotal {
  count: number;
  sharePercent: number | null;
  tasksLed: number;
  tasksHelped: number;
  loggedMinutes: number;
}

export interface AllocationFigure {
  contributors: ContributorFigure[];
  agents: ContributorTotal;
  people: ContributorTotal;
  usage: TokenFigure;
  /** How the shares were made, so a screen or report can say so. */
  basis: { countedTasks: number; notStartedTasks: number; unassignedTasks: number; sharedByLoggedTime: number; sharedEqually: number };
  /** Logged on shared tasks without saying by whom. */
  unattributedMinutes: number;
}

export type RiskReason =
  | { kind: 'late-for-milestone'; milestoneId: string; taskIds: string[] }
  | { kind: 'milestone-overdue'; milestoneId: string }
  | { kind: 'task-overdue'; taskIds: string[] }
  | { kind: 'dependency-late'; taskIds: string[] };

export interface ProjectFigure {
  projectId: string;
  health: MilestoneHealth;
  reasons: RiskReason[];
  totalTasks: number;
  completedTasks: number;
  completionPercent: number;
  stageCounts: RoadmapMilestoneSummary['stageCounts'];
  allocation: AllocationFigure;
  milestones: Array<{ milestoneId: string | null; allocation: AllocationFigure }>;
}

export interface WorkspaceFigures {
  projects: Map<string, ProjectFigure>;
  milestones: Map<string, { summary: RoadmapMilestoneSummary; allocation: AllocationFigure }>;
  /** Everyone who ever contributed, across the whole workspace. */
  contributors: ContributorFigure[];
  tasks: Map<string, TokenFigure>;
  /** Sessions whose task was deleted or that ran for a Goal. In no project, but in `contributors` where the agent is known. */
  usageOutsideTasks: TokenFigure;
}

export interface FiguresInput {
  tasks: Task[];
  projects: TimelineSwimlane[];
  milestones: ProjectMilestone[];
  people: Person[];
  statusColumns: StatusColumn[];
  history: WorkHistory;
  today: Date;
}

const REMOVED_NAME = 'Removed contributor';

export function summarizeUsage(sessions: SessionUsage[]): TokenFigure {
  const reporting = sessions.filter(session => session.tokens !== null);
  return {
    tokens: reporting.length === 0 ? null : reporting.reduce((sum, session) => sum + (session.tokens as number), 0),
    sessions: sessions.length,
    sessionsReporting: reporting.length,
  };
}

/** Whole percents that add up to exactly 100: round down, then give the rest to the largest remainders. */
export function toWholePercents(weights: number[]): Array<number | null> {
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  if (total <= 0) return weights.map(() => null);
  const exact = weights.map(weight => (weight / total) * 100);
  const percents = exact.map(Math.floor);
  const missing = 100 - percents.reduce((sum, percent) => sum + percent, 0);
  exact.map((value, index) => ({ index, remainder: value - percents[index] }))
    .sort((left, right) => right.remainder - left.remainder || left.index - right.index)
    .slice(0, missing)
    .forEach(({ index }) => { percents[index] += 1; });
  return percents;
}

interface TaskWork {
  task: Task;
  stage: ReturnType<typeof getRoadmapStage>;
  leadId?: string;
  helperIds: string[];
  minutes: Map<string, number>;
  unattributedMinutes: number;
  /** Effort per contributor. Empty until the task has started. */
  effort: Map<string, number>;
  split: 'single' | 'logged-time' | 'equal' | 'none';
  sessions: SessionUsage[];
}

function describeTaskWork(task: Task, statusColumns: StatusColumn[], attempts: AttemptRecord[], sessions: SessionUsage[], isPerson: (id: string) => boolean): TaskWork {
  const former = task.formerContributors || [];
  const leadId = task.assigneeId || former.filter(item => item.led).at(-1)?.id;
  const minutes = new Map<string, number>();
  let attributed = 0;
  for (const entry of task.timeEntries || []) {
    if (!entry.actor || !(isPerson(entry.actor) || former.some(item => item.id === entry.actor))) continue;
    minutes.set(entry.actor, (minutes.get(entry.actor) || 0) + entry.minutes);
    attributed += entry.minutes;
  }
  const helpers = new Set<string>();
  for (const contribution of task.collaboration?.contributions || []) {
    if (contribution.state !== 'pending') helpers.add(contribution.personId);
  }
  attempts.forEach(attempt => { if (attempt.personId) helpers.add(attempt.personId); });
  minutes.forEach((_value, id) => helpers.add(id));
  if (leadId) helpers.delete(leadId);
  const helperIds = [...helpers];
  const contributorIds = leadId ? [leadId, ...helperIds] : helperIds;

  let unattributedMinutes = Math.max(0, (task.timeSpentMinutes || 0) - attributed);
  if (contributorIds.length === 1 && unattributedMinutes > 0) {
    minutes.set(contributorIds[0], (minutes.get(contributorIds[0]) || 0) + unattributedMinutes);
    unattributedMinutes = 0;
  }

  const stage = getRoadmapStage(statusColumns, task.status);
  const effort = new Map<string, number>();
  let split: TaskWork['split'] = 'none';
  if (contributorIds.length > 0 && stage !== 'not-started' && stage !== 'excluded') {
    const total = getTaskEffort(task);
    const logged = contributorIds.map(id => minutes.get(id) || 0);
    const everyoneLogged = logged.every(value => value > 0);
    const loggedTotal = logged.reduce((sum, value) => sum + value, 0);
    split = contributorIds.length === 1 ? 'single' : everyoneLogged ? 'logged-time' : 'equal';
    contributorIds.forEach((id, index) => {
      effort.set(id, split === 'logged-time' ? total * (logged[index] / loggedTotal) : total / contributorIds.length);
    });
  }
  return { task, stage, leadId, helperIds, minutes, unattributedMinutes, effort, split, sessions };
}

type Describe = (personId: string) => Pick<ContributorFigure, 'name' | 'role' | 'kind' | 'removed'>;

function allocate(work: TaskWork[], describe: Describe, sessionOwner: (session: SessionUsage) => string | null, extraSessions: SessionUsage[] = []): AllocationFigure {
  const rows = new Map<string, { effort: number; led: number; helped: number; minutes: number; sessions: SessionUsage[] }>();
  const row = (id: string) => {
    let found = rows.get(id);
    if (!found) rows.set(id, found = { effort: 0, led: 0, helped: 0, minutes: 0, sessions: [] });
    return found;
  };
  const basis = { countedTasks: 0, notStartedTasks: 0, unassignedTasks: 0, sharedByLoggedTime: 0, sharedEqually: 0 };
  let unattributedMinutes = 0;
  const included = work.filter(item => item.stage !== 'excluded');
  for (const item of included) {
    if (item.leadId) row(item.leadId).led += 1;
    item.helperIds.forEach(id => { row(id).helped += 1; });
    item.minutes.forEach((value, id) => { row(id).minutes += value; });
    item.effort.forEach((value, id) => { row(id).effort += value; });
    unattributedMinutes += item.unattributedMinutes;
    if (!item.leadId && item.helperIds.length === 0) basis.unassignedTasks += 1;
    else if (item.split === 'none') basis.notStartedTasks += 1;
    else basis.countedTasks += 1;
    if (item.split === 'logged-time') basis.sharedByLoggedTime += 1;
    if (item.split === 'equal') basis.sharedEqually += 1;
  }
  const sessions = [...included.flatMap(item => item.sessions), ...extraSessions];
  sessions.forEach(session => {
    const owner = sessionOwner(session);
    if (owner) row(owner).sessions.push(session);
  });

  const ordered = [...rows].sort(([leftId, left], [rightId, right]) => right.effort - left.effort || right.led - left.led || leftId.localeCompare(rightId));
  const percents = toWholePercents(ordered.map(([, value]) => value.effort));
  const contributors = ordered.map(([personId, value], index): ContributorFigure => ({
    personId, ...describe(personId), sharePercent: percents[index],
    tasksLed: value.led, tasksHelped: value.helped, loggedMinutes: value.minutes, usage: summarizeUsage(value.sessions),
  }));
  // Totals add up the rounded rows, so a reader can check them.
  const total = (kind: PersonKind): ContributorTotal => {
    const members = contributors.filter(item => item.kind === kind);
    const sum = (pick: (item: ContributorFigure) => number) => members.reduce((value, item) => value + pick(item), 0);
    return {
      count: members.length,
      sharePercent: percents.some(percent => percent !== null) ? sum(item => item.sharePercent || 0) : null,
      tasksLed: sum(item => item.tasksLed), tasksHelped: sum(item => item.tasksHelped), loggedMinutes: sum(item => item.loggedMinutes),
    };
  };
  return { contributors, agents: total('agentic'), people: total('human'), usage: summarizeUsage(sessions), basis, unattributedMinutes };
}

const time = (value: string | undefined) => parseISODateLocal(value)?.getTime();

function assessProject(work: TaskWork[], milestones: ProjectMilestone[], milestoneOf: (task: Task) => ProjectMilestone | undefined, taskById: Map<string, Task>, statusColumns: StatusColumn[], today: number) {
  // An archived task counts once it is complete. Archived unfinished work was given up.
  const included = work.filter(item => item.stage !== 'excluded' && (item.stage === 'complete' || !item.task.archived));
  const stageCounts = { 'not-started': 0, 'in-progress': 0, 'in-review': 0, complete: 0 };
  included.forEach(item => { stageCounts[item.stage as keyof typeof stageCounts] += 1; });
  const unfinished = included.filter(item => item.stage !== 'complete').map(item => item.task);
  const totalTasks = included.length;
  const reasons: RiskReason[] = [];

  const lateByMilestone = new Map<string, string[]>();
  const unfinishedMilestoneIds = new Set<string>();
  for (const task of unfinished) {
    const milestone = milestoneOf(task);
    if (!milestone) continue;
    unfinishedMilestoneIds.add(milestone.id);
    const taskEnd = time(task.endDate);
    const milestoneEnd = time(milestone.endDate);
    if (taskEnd !== undefined && milestoneEnd !== undefined && taskEnd > milestoneEnd) {
      lateByMilestone.set(milestone.id, [...(lateByMilestone.get(milestone.id) || []), task.id]);
    }
  }
  lateByMilestone.forEach((taskIds, milestoneId) => reasons.push({ kind: 'late-for-milestone', milestoneId, taskIds }));
  for (const milestone of milestones) {
    const end = time(milestone.endDate);
    if (!milestone.archived && unfinishedMilestoneIds.has(milestone.id) && end !== undefined && end < today) reasons.push({ kind: 'milestone-overdue', milestoneId: milestone.id });
  }
  const overdue = unfinished.filter(task => { const end = time(task.endDate); return end !== undefined && end < today; });
  if (overdue.length > 0) reasons.push({ kind: 'task-overdue', taskIds: overdue.map(task => task.id) });
  const waiting = unfinished.filter(task => {
    const start = time(task.startDate);
    return start !== undefined && (task.dependencyIds || []).some(id => {
      const dependency = taskById.get(id);
      const stage = dependency && !dependency.archived ? getRoadmapStage(statusColumns, dependency.status) : 'excluded';
      const end = time(dependency?.endDate);
      return stage !== 'complete' && stage !== 'excluded' && end !== undefined && end > start;
    });
  });
  if (waiting.length > 0) reasons.push({ kind: 'dependency-late', taskIds: waiting.map(task => task.id) });

  // The same order of answers as summarizeMilestone.
  const health: MilestoneHealth = totalTasks === 0 ? 'empty'
    : unfinished.length === 0 ? 'complete'
      : reasons.length > 0 ? 'at-risk'
        : stageCounts['in-progress'] + stageCounts['in-review'] > 0 ? 'in-progress' : 'planned';
  return {
    health, reasons, totalTasks, stageCounts, completedTasks: stageCounts.complete,
    completionPercent: totalTasks === 0 ? 0 : Math.round((stageCounts.complete / totalTasks) * 100),
  };
}

function groupBy<Item>(items: Item[], keyOf: (item: Item) => string | null | undefined): Map<string, Item[]> {
  const groups = new Map<string, Item[]>();
  for (const item of items) {
    const key = keyOf(item);
    if (!key) continue;
    const group = groups.get(key);
    if (group) group.push(item);
    else groups.set(key, [item]);
  }
  return groups;
}

export function calculateFigures({ tasks, projects, milestones, people, statusColumns, history, today }: FiguresInput): WorkspaceFigures {
  const personById = new Map(people.map(person => [person.id, person]));
  const taskById = new Map(tasks.map(task => [task.id, task]));
  const formerById = new Map<string, FormerContributor>();
  tasks.forEach(task => task.formerContributors?.forEach(item => formerById.set(item.id, item)));
  const attemptById = new Map(history.attempts.map(attempt => [attempt.id, attempt]));
  const agentIds = new Set(history.attempts.map(attempt => attempt.personId));
  const attemptsByTask = groupBy(history.attempts, attempt => attempt.taskId);
  const sessionsByTask = groupBy(history.sessions, session => session.taskId);

  const describe: Describe = id => {
    const known = personById.get(id) || formerById.get(id);
    return {
      name: known?.name || REMOVED_NAME, role: known?.role, removed: !personById.has(id),
      kind: known ? (known.kind === 'agentic' ? 'agentic' : 'human') : agentIds.has(id) ? 'agentic' : 'human',
    };
  };
  const sessionOwner = (session: SessionUsage) => {
    const attempt = session.attemptId ? attemptById.get(session.attemptId) : undefined;
    if (attempt?.personId) return attempt.personId;
    const contributions = session.taskId ? taskById.get(session.taskId)?.collaboration?.contributions : undefined;
    return contributions?.find(item => item.id === session.contributionId)?.personId || null;
  };

  const work = tasks.map(task => describeTaskWork(task, statusColumns, attemptsByTask.get(task.id) || [], sessionsByTask.get(task.id) || [], id => personById.has(id)));
  const workByTask = new Map(work.map(item => [item.task.id, item]));
  const milestoneByTask = new Map(tasks.map(task => [task.id, getMilestoneForTask(task, milestones)]));
  const milestoneOf = (task: Task) => milestoneByTask.get(task.id);
  const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();

  const workByProject = new Map<string, TaskWork[]>(projects.map(project => [project.id, []]));
  work.forEach(item => new Set(getTaskProjectIds(item.task)).forEach(id => workByProject.get(id)?.push(item)));

  const projectFigures = new Map<string, ProjectFigure>();
  workByProject.forEach((items, projectId) => {
    const projectMilestones = milestones.filter(milestone => getMilestoneProjectIds(milestone).includes(projectId));
    const byMilestone = groupBy(items, item => milestoneOf(item.task)?.id);
    const rest = items.filter(item => !milestoneOf(item.task));
    projectFigures.set(projectId, {
      projectId,
      ...assessProject(items, projectMilestones, milestoneOf, taskById, statusColumns, todayStart),
      allocation: allocate(items, describe, sessionOwner),
      milestones: [
        ...[...byMilestone].map(([milestoneId, group]) => ({ milestoneId, allocation: allocate(group, describe, sessionOwner) })),
        ...(rest.length > 0 ? [{ milestoneId: null, allocation: allocate(rest, describe, sessionOwner) }] : []),
      ],
    });
  });

  const outside = history.sessions.filter(session => !session.taskId || !taskById.has(session.taskId));
  return {
    projects: projectFigures,
    milestones: new Map(milestones.map(milestone => {
      const summary = summarizeMilestone(milestone, tasks, statusColumns);
      return [milestone.id, { summary, allocation: allocate(summary.linkedTasks.map(task => workByTask.get(task.id)!), describe, sessionOwner) }];
    })),
    contributors: allocate(work, describe, sessionOwner, outside).contributors,
    tasks: new Map([...sessionsByTask].filter(([taskId]) => taskById.has(taskId)).map(([taskId, sessions]) => [taskId, summarizeUsage(sessions)])),
    usageOutsideTasks: summarizeUsage(outside),
  };
}
