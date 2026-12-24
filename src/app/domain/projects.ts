// What the Projects view and the project report say. The page and the PDF read the same report,
// so their figures cannot differ. The calculations are in figures.ts.
import type { Person, ProjectMilestone, StatusColumn, Task, TimelineSwimlane } from '../types.ts';
import { formatShortDate, parseISODateLocal, toLocalISODate } from '../utils/date.ts';
import { getRoadmapStage } from '../utils/statusColumnSemantics.ts';
import { countOf, describeAllocation, type AllocationReport, type HistoryState } from './allocationReport.ts';
import type { ContributorFigure, ProjectFigure, RiskReason, WorkspaceFigures } from './figures.ts';
import { groupTasksByColumn } from './people.ts';
import { getMilestoneForTask, getMilestoneHealthVisual, getMilestoneProjectIds, getTaskProjectIds, summarizeMilestone, type MilestoneHealth } from './roadmap.ts';

export interface ProjectEntry {
  project: TimelineSwimlane;
  figure: ProjectFigure;
  openTasks: number;
  nextMilestone: { title: string; date: string | null; overdue: boolean } | null;
  /** Agents first, without people who were removed. */
  team: ContributorFigure[];
}

export interface ProjectGroup {
  id: string;
  label: string;
  projects: ProjectEntry[];
}

export interface ProjectFilters {
  query: string;
  health: MilestoneHealth | 'all';
  /** A person or agent, or "all". */
  person: string;
  grouping: 'health' | 'none';
}

export const NO_PROJECT_FILTERS: ProjectFilters = { query: '', health: 'all', person: 'all', grouping: 'health' };

const HEALTH_ORDER: MilestoneHealth[] = ['at-risk', 'in-progress', 'planned', 'complete', 'empty'];
export const HEALTH_TONES: Record<MilestoneHealth, 'danger' | 'info' | 'positive' | undefined> = {
  'at-risk': 'danger', 'in-progress': 'info', complete: 'positive', planned: undefined, empty: undefined,
};

const plural = (total: number, one: string, many: string) => (total === 1 ? one : many);

/** Why a project is at risk, as a sentence. */
export function describeRisk(reason: RiskReason, milestones: ProjectMilestone[]): string {
  const milestone = 'milestoneId' in reason ? milestones.find(item => item.id === reason.milestoneId)?.title ?? 'its milestone' : '';
  if (reason.kind === 'milestone-overdue') return `${milestone} is past its date`;
  const total = reason.taskIds.length;
  const tasks = countOf(total, 'task');
  if (reason.kind === 'late-for-milestone') return `${tasks} ${plural(total, 'ends', 'end')} after the ${milestone} date`;
  if (reason.kind === 'task-overdue') return `${tasks} ${plural(total, 'is past its date', 'are past their date')}`;
  return `${tasks} ${plural(total, 'starts before a task it depends on ends', 'start before a task they depend on ends')}`;
}

/** The same in a few words, for a table. */
export function summarizeRisk(reasons: RiskReason[]): string {
  const late = reasons.flatMap(reason => (reason.kind === 'late-for-milestone' ? reason.taskIds : []));
  const overdueMilestones = reasons.filter(reason => reason.kind === 'milestone-overdue').length;
  const parts = [
    late.length > 0 && `${countOf(late.length, 'task')} late`,
    overdueMilestones > 0 && (overdueMilestones === 1 ? 'Milestone overdue' : `${overdueMilestones} milestones overdue`),
    ...reasons.map(reason => (reason.kind === 'task-overdue' ? `${countOf(reason.taskIds.length, 'task')} overdue`
      : reason.kind === 'dependency-late' ? `${countOf(reason.taskIds.length, 'task')} ${plural(reason.taskIds.length, 'starts', 'start')} too early` : false)),
  ].filter(Boolean) as string[];
  return parts.length > 1 ? `${parts[0]} +${parts.length - 1}` : parts[0] ?? '';
}

export function describeInFlight({ stageCounts }: ProjectFigure): string {
  return [
    stageCounts['in-progress'] > 0 && `${stageCounts['in-progress']} active`,
    stageCounts['in-review'] > 0 && `${stageCounts['in-review']} in review`,
  ].filter(Boolean).join(' · ') || 'Nothing active';
}

/** Tasks that count towards a project: archived ones only when they were finished. */
function getProjectTasks(projectId: string, tasks: Task[], columns: StatusColumn[]): Task[] {
  return tasks.filter(task => getTaskProjectIds(task).includes(projectId) && (!task.archived || getRoadmapStage(columns, task.status) === 'complete'));
}

const byEndDate = (left: ProjectMilestone, right: ProjectMilestone) => (left.endDate || '9999').localeCompare(right.endDate || '9999') || left.title.localeCompare(right.title);

export function buildProjectEntries({ projects, tasks, milestones, statusColumns, figures, today }: {
  projects: TimelineSwimlane[];
  tasks: Task[];
  milestones: ProjectMilestone[];
  statusColumns: StatusColumn[];
  figures: WorkspaceFigures;
  today: Date;
}): ProjectEntry[] {
  const day = toLocalISODate(today);
  return projects.flatMap(project => {
    const figure = figures.projects.get(project.id);
    if (!figure) return [];
    const projectTasks = getProjectTasks(project.id, tasks, statusColumns);
    const next = milestones
      .filter(milestone => !milestone.archived && getMilestoneProjectIds(milestone).includes(project.id)
        && summarizeMilestone(milestone, projectTasks, statusColumns).health !== 'complete')
      .sort(byEndDate)[0];
    const present = figure.allocation.contributors.filter(item => !item.removed);
    return [{
      project,
      figure,
      openTasks: figure.totalTasks - figure.completedTasks,
      nextMilestone: next ? { title: next.title, date: formatShortDate(next.endDate), overdue: Boolean(next.endDate && next.endDate < day) } : null,
      team: [...present.filter(item => item.kind === 'agentic'), ...present.filter(item => item.kind !== 'agentic')],
    }];
  });
}

/** Projects that match, in the order they need attention. Empty groups are left out. */
export function groupProjects(entries: ProjectEntry[], filters: ProjectFilters): ProjectGroup[] {
  const search = filters.query.trim().toLocaleLowerCase();
  const matching = entries.filter(({ project, figure, team }) => (filters.health === 'all' || figure.health === filters.health)
    && (filters.person === 'all' || team.some(item => item.personId === filters.person))
    && (!search || `${project.name}\n${project.description ?? project.subtitle ?? ''}`.toLocaleLowerCase().includes(search)));
  if (filters.grouping === 'none') return matching.length > 0 ? [{ id: 'all', label: 'All projects', projects: matching }] : [];
  return HEALTH_ORDER
    .map(health => ({
      id: health as string,
      label: health === 'at-risk' ? 'Needs attention' : getMilestoneHealthVisual(health).label,
      projects: matching.filter(entry => entry.figure.health === health),
    }))
    .filter(group => group.projects.length > 0);
}

export interface ProjectReportTask {
  task: Task;
  title: string;
  status: string;
  milestone?: string;
  milestoneId: string | null;
  owner?: { name: string; kind: 'agentic' | 'human' };
  date: string | null;
  /** Why the task is late, or null. */
  late: string | null;
}

export interface ProjectReportMilestone {
  id: string;
  title: string;
  milestone: ProjectMilestone | null;
  date: string | null;
  health: MilestoneHealth;
  healthLabel: string;
  overdue: boolean;
  progress: string;
  percent: number;
  allocation: AllocationReport | null;
}

export interface ProjectReport {
  project: TimelineSwimlane;
  description: string;
  health: MilestoneHealth;
  healthLabel: string;
  risks: string[];
  progress: string;
  stages: Array<{ id: 'complete' | 'in-review' | 'in-progress' | 'not-started'; count: number; label: string }>;
  openWork: string;
  milestones: ProjectReportMilestone[];
  allocation: AllocationReport;
  groups: Array<{ id: string; label: string; finished: boolean; counted: boolean; tasks: ProjectReportTask[] }>;
}

const STAGES = [['complete', 'done'], ['in-review', 'in review'], ['in-progress', 'in progress'], ['not-started', 'not started']] as const;

export function buildProjectReport({ project, tasks, milestones, people, statusColumns, figures, history, today }: {
  project: TimelineSwimlane;
  tasks: Task[];
  milestones: ProjectMilestone[];
  people: Person[];
  statusColumns: StatusColumn[];
  figures: WorkspaceFigures;
  history: HistoryState;
  today: Date;
}): ProjectReport | null {
  const figure = figures.projects.get(project.id);
  if (!figure) return null;
  const day = toLocalISODate(today);
  const projectTasks = getProjectTasks(project.id, tasks, statusColumns);
  const personById = new Map(people.map(person => [person.id, person]));

  const lateBy = new Map<string, string>();
  figure.reasons.forEach(reason => {
    if (reason.kind === 'late-for-milestone') reason.taskIds.forEach(id => lateBy.set(id, `Ends after ${milestones.find(item => item.id === reason.milestoneId)?.title ?? 'its milestone'}`));
    if (reason.kind === 'task-overdue') reason.taskIds.forEach(id => lateBy.set(id, 'Past its date'));
  });

  const allocationById = new Map(figure.milestones.map(item => [item.milestoneId, describeAllocation(item.allocation, history)]));
  const ownMilestones = milestones
    .filter(milestone => allocationById.has(milestone.id) || (!milestone.archived && getMilestoneProjectIds(milestone).includes(project.id)))
    .sort(byEndDate)
    .map((milestone): ProjectReportMilestone => {
      // Only this project's part of a milestone it shares.
      const summary = summarizeMilestone(milestone, projectTasks, statusColumns);
      return {
        id: milestone.id,
        title: milestone.title,
        milestone,
        date: milestone.endDate && parseISODateLocal(milestone.endDate) ? milestone.endDate : null,
        health: summary.health,
        healthLabel: getMilestoneHealthVisual(summary.health).label,
        overdue: Boolean(milestone.endDate && milestone.endDate < day) && summary.totalTasks > summary.completedTasks,
        progress: summary.totalTasks === 0 ? 'No tasks yet' : `${summary.completedTasks} of ${summary.totalTasks} done`,
        percent: summary.completionPercent,
        allocation: allocationById.get(milestone.id) ?? null,
      };
    });
  const rest = allocationById.get(null);

  const stages = STAGES.map(([id, label]) => ({ id, label, count: figure.stageCounts[id] })).filter(stage => stage.count > 0);
  return {
    project,
    description: project.description || project.subtitle || '',
    health: figure.health,
    healthLabel: getMilestoneHealthVisual(figure.health).label,
    risks: figure.health === 'at-risk' ? figure.reasons.map(reason => describeRisk(reason, milestones)) : [],
    progress: figure.totalTasks === 0 ? 'No tasks yet' : `${figure.completedTasks} of ${countOf(figure.totalTasks, 'task')} done`,
    stages,
    openWork: stages.filter(stage => stage.id !== 'complete').reverse().map(stage => `${stage.count} ${stage.label}`).join(', ') || 'None',
    milestones: rest
      ? [...ownMilestones, { id: 'none', title: 'No milestone', milestone: null, date: null, health: 'empty', healthLabel: '', overdue: false, progress: '', percent: 0, allocation: rest }]
      : ownMilestones,
    allocation: describeAllocation(figure.allocation, history),
    groups: groupTasksByColumn(projectTasks, statusColumns).map(({ column, tasks: columnTasks, finished }) => ({
      id: column.id,
      label: column.title,
      finished,
      counted: getRoadmapStage(statusColumns, column.id) !== 'excluded',
      tasks: columnTasks.map((task): ProjectReportTask => {
        const owner = task.assigneeId ? personById.get(task.assigneeId) : undefined;
        const milestone = getMilestoneForTask(task, milestones);
        return {
          task,
          title: task.title,
          status: column.title,
          milestone: milestone?.title,
          milestoneId: milestone?.id ?? null,
          owner: owner && { name: owner.name, kind: owner.kind === 'agentic' ? 'agentic' : 'human' },
          date: formatShortDate(task.endDate),
          late: lateBy.get(task.id) ?? null,
        };
      }),
    })),
  };
}
