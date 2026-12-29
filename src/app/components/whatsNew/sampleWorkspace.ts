// Made-up work for the What's new pictures. It is only ever passed to components as props:
// nothing here reads or writes the person's own workspace.
import { swimlanes } from '../../constants/swimlanes.ts';
import { calculateFigures, type WorkHistory } from '../../domain/figures.ts';
import { buildNotifications } from '../../domain/notifications.ts';
import { buildProjectReport } from '../../domain/projects.ts';
import type { Person, ProjectMilestone, Task, TimelineSwimlane } from '../../types.ts';
import { resolveAgentTaskAttention } from '../../utils/agentRuntimeActivity.ts';
import { startOfWeek, toLocalISODate } from '../../utils/date.ts';
import { addCalendarDays } from '../../utils/timeSurface.ts';

export const SAMPLE_PROJECTS: TimelineSwimlane[] = [
  { id: 'launch', name: 'Product launch', description: 'Everything for the spring launch.', color: '#f59e0b' },
  { id: 'website', name: 'Website refresh', color: '#0ea5e9' },
];

export const PLANNER: Person = {
  id: 'planner', name: 'Launch Planner', role: 'Product planner', kind: 'agentic', providerPreference: 'claude', modelPreference: 'Claude Opus',
  availableForSubagentDelegation: true, preferredSkills: ['Launch planning', 'Copywriting'],
  agentInstructions: 'Friendly and to the point. Ask when a decision is missing.',
  agentOperationalInstructions: 'Find open decisions first. Give every task a clear finish line.',
};

export const SAMPLE_PEOPLE: Person[] = [
  PLANNER,
  { id: 'reviewer', name: 'Brand Reviewer', role: 'Editor', kind: 'agentic', providerPreference: 'codex' },
  { id: 'maya', name: 'Maya Lind', role: 'Marketing lead', kind: 'human' },
  { id: 'jon', name: 'Jon Reyes', role: 'Designer', kind: 'human' },
];

export function buildSampleWorkspace(today: Date) {
  const monday = startOfWeek(today);
  const day = (offset: number) => toLocalISODate(addCalendarDays(monday, offset));
  const task = (id: string, title: string, status: string, assigneeId: string, from: number, to: number, extra: Partial<Task> = {}): Task => ({
    id, title, status: status as Task['status'], assigneeId, startDate: day(from), endDate: day(to), swimlaneId: 'launch', projectIds: ['launch'], milestoneId: 'beta', size: 'm', complexity: 'medium', priority: 'normal', ...extra,
  });
  const logged = (minutes: number) => ({ timeSpentMinutes: minutes });
  const milestones: ProjectMilestone[] = [
    { id: 'beta', title: 'Beta launch', projectIds: ['launch'], startDate: day(-7), endDate: day(11) },
    { id: 'public', title: 'Public launch', projectIds: ['launch'], startDate: day(12), endDate: day(32) },
  ];
  const tasks: Task[] = [
    task('brief', 'Prepare launch brief', 'in-progress', 'planner', 0, 3, { priority: 'moderate', size: 'l', ...logged(260) }),
    task('faq', 'Draft pricing FAQ', 'under-review', 'reviewer', 1, 2, logged(90)),
    task('press', 'Update press kit', 'done', 'maya', -6, -3, logged(180)),
    task('video', 'Record demo video', 'open', 'jon', 7, 10, { milestoneId: 'public' }),
    task('feedback', 'Collect beta feedback', 'in-progress', 'planner', 8, 14, { priority: 'urgent', ...logged(120) }),
    task('photos', 'Choose product photos', 'in-progress', 'jon', 2, 2, logged(60)),
    task('email', 'Write launch email', 'open', 'maya', 3, 3, { milestoneId: 'public', priority: 'moderate' }),
    task('home', 'Refresh the homepage', 'in-progress', 'jon', -7, -4, { swimlaneId: 'website', projectIds: ['website'], milestoneId: undefined, ...logged(150) }),
  ];
  const history: WorkHistory = {
    sessions: [
      { sessionId: 's1', taskId: 'brief', attemptId: 'a1', contributionId: null, tokens: 412_000 },
      { sessionId: 's2', taskId: 'faq', attemptId: 'a2', contributionId: null, tokens: 96_000 },
      { sessionId: 's3', taskId: 'feedback', attemptId: 'a3', contributionId: null, tokens: 158_000 },
    ],
    attempts: [
      { id: 'a1', taskId: 'brief', contributionId: null, personId: 'planner' },
      { id: 'a2', taskId: 'faq', contributionId: null, personId: 'reviewer' },
      { id: 'a3', taskId: 'feedback', contributionId: null, personId: 'planner' },
    ],
  };
  const statusColumns = swimlanes;
  const shared = { tasks, projects: SAMPLE_PROJECTS, milestones, people: SAMPLE_PEOPLE, statusColumns, today };
  const figures = calculateFigures({ ...shared, history });
  return {
    tasks, statusColumns, milestones, history, figures,
    projectReport: buildProjectReport({ ...shared, project: SAMPLE_PROJECTS[0], figures, history: 'ready' })!,
  };
}

/** Two finished tasks, one that is still going, and one from before. `accepted` moves the first one on. */
export function buildSampleNotifications(now: Date, accepted: boolean) {
  const ago = (minutes: number) => new Date(now.getTime() - minutes * 60_000).toISOString();
  const task = (id: string, title: string, status: string, assigneeId: string, extra: Partial<Task>): Task => ({ id, title, status: status as Task['status'], assigneeId, projectIds: ['launch'], ...extra });
  const handover = (asked: string, did: string) => `${asked}\n\n<!-- MCP_COMPLETION_START -->\n### Agent Completion\n- ${did}\n<!-- MCP_COMPLETION_END -->`;
  const brief = task('brief', 'Prepare launch brief', 'in-progress', 'planner', {});
  const tasks = [
    task('faq', 'Draft pricing FAQ', accepted ? 'done' : 'under-review', 'reviewer', {
      mcpUpdatedAt: ago(4), completedAt: accepted ? ago(0) : undefined,
      notes: handover('Answer the questions people ask before they buy.\n\n- [x] Cover refunds\n- [x] Keep each answer short', 'The FAQ answers the eight most common questions, each in two sentences.'),
    }),
    task('names', 'Compare product names', 'under-review', 'planner', { mcpUpdatedAt: ago(26), notes: handover('Find three names that are easy to say.', 'Three names are ready, with the reasons for each.') }),
    brief,
    task('press', 'Update press kit', 'done', 'reviewer', { completedAt: ago(26 * 60) }),
  ];
  const binding = { id: 'sample', state: 'ready', updatedAt: ago(9), scope: { kind: 'task', taskId: 'brief' }, turn: { id: 'turn', state: 'active' } };
  return buildNotifications({
    people: SAMPLE_PEOPLE, tasks, projects: SAMPLE_PROJECTS, statusColumns: swimlanes, goals: [], attempts: [], now,
    sessions: [{ binding, task: brief, attention: resolveAgentTaskAttention({ binding, taskStatus: brief.status }) }],
  });
}
