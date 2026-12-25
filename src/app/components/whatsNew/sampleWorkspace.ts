// Made-up work for the What's new pictures. It is only ever passed to components as props:
// nothing here reads or writes the person's own workspace.
import { swimlanes } from '../../constants/swimlanes.ts';
import { buildAgentsReport } from '../../domain/agents.ts';
import { calculateFigures, type WorkHistory } from '../../domain/figures.ts';
import { buildProjectReport } from '../../domain/projects.ts';
import type { Person, ProjectMilestone, Task, TimelineSwimlane } from '../../types.ts';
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
    tasks, statusColumns,
    projectReport: buildProjectReport({ ...shared, project: SAMPLE_PROJECTS[0], figures, history: 'ready' })!,
    agentReport: buildAgentsReport({ ...shared, agentId: PLANNER.id, figures, history: 'ready', work: history }),
  };
}
