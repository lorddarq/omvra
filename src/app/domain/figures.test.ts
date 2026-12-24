import test from 'node:test';
import assert from 'node:assert/strict';
import type { Person, ProjectMilestone, StatusColumn, Task, TimelineSwimlane } from '../types.ts';
import { calculateFigures, toWholePercents } from './figures.ts';
import type { FiguresInput, SessionUsage } from './figures.ts';

const statusColumns = [
  { id: 'open', title: 'Open' }, { id: 'in-progress', title: 'In progress' }, { id: 'under-review', title: 'In review' }, { id: 'done', title: 'Done' },
] as StatusColumn[];
const people: Person[] = [
  { id: 'edgar', name: 'Edgar', role: 'Engineer', kind: 'agentic' },
  { id: 'iris', name: 'Iris', role: 'QA', kind: 'agentic' },
  { id: 'john', name: 'John', role: 'Product lead', kind: 'human' },
];
const task = (fields: Partial<Task>): Task => ({ title: fields.id, status: 'done', projectIds: ['desktop'], ...fields } as Task);
const helper = (personId: string, state = 'accepted') => ({ schemaVersion: 1, orchestratorId: 'edgar', contributions: [{ id: `by-${personId}`, personId, role: 'subagent', scope: 'help', state }] }) as unknown as Task['collaboration'];
const entry = (actor: string, minutes: number) => ({ id: `${actor}-${minutes}`, actor, minutes, loggedAt: '2026-12-20T10:00:00.000Z' });
const session = (sessionId: string, taskId: string, attemptId: string, tokens: number | null): SessionUsage => ({ sessionId, taskId, attemptId, contributionId: null, tokens });

// The worked example in docs/architecture/project-figures.md. Change both together.
const example = (): FiguresInput => ({
  today: new Date(2026, 11, 24),
  statusColumns, people,
  projects: [{ id: 'desktop', name: 'Desktop', color: 'bg-blue-500' }] as TimelineSwimlane[],
  milestones: [{ id: 'release', title: 'Release', projectIds: ['desktop'], endDate: '2026-12-31' }] as ProjectMilestone[],
  tasks: [
    task({ id: 'installer', size: 'l', complexity: 'hard', assigneeId: 'edgar', milestoneId: 'release', timeSpentMinutes: 120 }),
    task({ id: 'restore', size: 'm', complexity: 'medium', assigneeId: 'john', milestoneId: 'release', collaboration: helper('iris'), timeSpentMinutes: 120, timeEntries: [entry('john', 90), entry('iris', 30)] }),
    task({ id: 'keyboard', size: 's', complexity: 'routine', status: 'in-progress', assigneeId: 'edgar', milestoneId: 'release', startDate: '2026-12-20', endDate: '2027-01-05', collaboration: helper('iris', 'working') }),
    task({ id: 'notes', size: 'm', complexity: 'hard', status: 'open', assigneeId: 'john' }),
    task({ id: 'website', size: 'xs', complexity: 'medium', formerContributors: [{ id: 'mark', name: 'Mark', role: 'Marketing', kind: 'agentic', led: true }] }),
  ],
  history: {
    attempts: [
      { id: 'a1', taskId: 'installer', contributionId: null, personId: 'edgar' },
      { id: 'a2', taskId: 'keyboard', contributionId: null, personId: 'edgar' },
      { id: 'a3', taskId: 'restore', contributionId: 'by-iris', personId: 'iris' },
      { id: 'a4', taskId: 'keyboard', contributionId: 'by-iris', personId: 'iris' },
      { id: 'a5', taskId: 'website', contributionId: null, personId: 'mark' },
    ],
    sessions: [
      session('s1', 'installer', 'a1', 1_200_000), session('s2', 'keyboard', 'a2', 300_000), session('s3', 'restore', 'a3', 400_000),
      session('s4', 'keyboard', 'a4', null), session('s5', 'website', 'a5', 150_000),
    ],
  },
});

test('the worked example gives the documented numbers', () => {
  const figures = calculateFigures(example());
  const project = figures.projects.get('desktop')!;
  assert.equal(project.health, 'at-risk');
  assert.deepEqual(project.reasons, [{ kind: 'late-for-milestone', milestoneId: 'release', taskIds: ['keyboard'] }]);
  assert.deepEqual([project.completedTasks, project.totalTasks, project.completionPercent], [3, 5, 60]);
  const { allocation } = project;
  assert.deepEqual(allocation.contributors.map(item => [item.name, item.sharePercent, item.tasksLed, item.tasksHelped, item.loggedMinutes, item.usage.tokens, item.usage.sessionsReporting, item.usage.sessions, item.removed]), [
    ['Edgar', 60, 2, 0, 120, 1_500_000, 2, 2, false],
    ['John', 19, 2, 0, 90, null, 0, 0, false],
    ['Iris', 13, 0, 2, 30, 400_000, 1, 2, false],
    ['Mark', 8, 1, 0, 0, 150_000, 1, 1, true],
  ]);
  assert.deepEqual([allocation.agents.sharePercent, allocation.people.sharePercent], [81, 19]);
  assert.deepEqual(allocation.usage, { tokens: 2_050_000, sessions: 5, sessionsReporting: 4 });
  assert.deepEqual(allocation.basis, { countedTasks: 4, notStartedTasks: 1, unassignedTasks: 0, sharedByLoggedTime: 1, sharedEqually: 1 });
  assert.equal(figures.milestones.get('release')!.summary.health, 'at-risk');
  assert.deepEqual(project.milestones.map(item => [item.milestoneId, item.allocation.contributors.reduce((sum, row) => sum + row.sharePercent!, 0)]), [['release', 100], [null, 100]]);
});

test('whole percents always add up to 100', () => {
  assert.deepEqual(toWholePercents([1, 1, 1]), [34, 33, 33]);
  assert.deepEqual(toWholePercents([0, 0]), [null, null]);
  for (let round = 1; round < 300; round += 1) {
    const weights = Array.from({ length: (round % 40) + 1 }, (_value, index) => ((round * 7919 + index * 104729) % 997) + 0.1);
    assert.equal(toWholePercents(weights).reduce<number>((sum, value) => sum + value!, 0), 100);
  }
});

test('missing usage is "not reported" and a measured zero stays zero', () => {
  const input = example();
  input.history.sessions = [session('s1', 'installer', 'a1', null), session('s2', 'keyboard', 'a2', 0)];
  const figures = calculateFigures(input);
  assert.deepEqual(figures.tasks.get('installer'), { tokens: null, sessions: 1, sessionsReporting: 0 });
  assert.deepEqual(figures.tasks.get('keyboard'), { tokens: 0, sessions: 1, sessionsReporting: 1 });
});

test('a shared task with only some time logged is split equally and says so', () => {
  const input = example();
  input.tasks = [task({ id: 'shared', assigneeId: 'john', collaboration: helper('iris'), timeSpentMinutes: 60, timeEntries: [entry('john', 40), entry('mcp-agent', 20)] })];
  const { allocation } = calculateFigures(input).projects.get('desktop')!;
  assert.deepEqual(allocation.contributors.map(item => item.sharePercent), [50, 50]);
  assert.equal(allocation.basis.sharedEqually, 1);
  assert.equal(allocation.unattributedMinutes, 20);
});

test('past helpers count from attempts, pending helpers do not, and unknown agents still appear', () => {
  const input = example();
  input.tasks = [task({ id: 'one', assigneeId: 'john', collaboration: helper('edgar', 'pending') })];
  input.history = { sessions: [], attempts: [{ id: 'x', taskId: 'one', contributionId: null, personId: 'gone' }] };
  const rows = calculateFigures(input).projects.get('desktop')!.allocation.contributors;
  assert.deepEqual(rows.map(item => [item.personId, item.name, item.kind, item.removed]).sort(), [['gone', 'Removed contributor', 'agentic', true], ['john', 'John', 'human', false]]);
});

test('health covers overdue work, late dependencies, finished and empty projects', () => {
  const health = (tasks: Task[]) => { const input = example(); input.tasks = tasks; const { health: value, reasons } = calculateFigures(input).projects.get('desktop')!; return [value, ...reasons.map(item => item.kind)]; };
  assert.deepEqual(health([]), ['empty']);
  assert.deepEqual(health([task({ id: 'a' }), task({ id: 'b', status: 'open', archived: true })]), ['complete']);
  assert.deepEqual(health([task({ id: 'a', status: 'open' })]), ['planned']);
  assert.deepEqual(health([task({ id: 'a', status: 'in-progress', endDate: '2026-12-24' })]), ['in-progress']);
  assert.deepEqual(health([task({ id: 'a', status: 'in-progress', endDate: '2026-12-23' })]), ['at-risk', 'task-overdue']);
  assert.deepEqual(health([task({ id: 'a', status: 'open', endDate: '2027-02-02' }), task({ id: 'b', status: 'open', startDate: '2027-02-01', dependencyIds: ['a'] })]), ['at-risk', 'dependency-late']);
});

test('usage of deleted tasks stays with the agent and is counted once', () => {
  const input = example();
  input.history.attempts.push({ id: 'old', taskId: 'deleted', contributionId: null, personId: 'edgar' });
  input.history.sessions.push(session('s6', 'deleted', 'old', 1_000));
  const figures = calculateFigures(input);
  assert.equal(figures.usageOutsideTasks.tokens, 1_000);
  assert.equal(figures.contributors.find(item => item.personId === 'edgar')!.usage.tokens, 1_501_000);
  assert.equal(figures.projects.get('desktop')!.allocation.usage.tokens, 2_050_000);
});

test('650 tasks are calculated in under 100 ms', () => {
  const input = example();
  const projects = Array.from({ length: 20 }, (_value, index) => ({ id: `p${index}`, name: `P${index}`, color: 'bg-blue-500' }));
  const milestones = Array.from({ length: 40 }, (_value, index) => ({ id: `m${index}`, title: `M${index}`, projectIds: [`p${index % 20}`], endDate: '2027-01-10' }));
  const tasks = Array.from({ length: 650 }, (_value, index) => task({
    id: `t${index}`, projectIds: [`p${index % 20}`], milestoneId: `m${index % 40}`, assigneeId: people[index % 3].id, status: statusColumns[index % 4].id as Task['status'],
    startDate: '2026-12-01', endDate: '2027-01-15', dependencyIds: index ? [`t${index - 1}`] : [], ...(index % 5 ? {} : { collaboration: helper(people[(index + 1) % 3].id) }),
  }));
  const attempts = Array.from({ length: 1000 }, (_value, index) => ({ id: `a${index}`, taskId: `t${index % 650}`, contributionId: null, personId: 'edgar' }));
  const sessions = attempts.map((attempt, index) => session(`s${index}`, attempt.taskId, attempt.id, index % 9 ? 1000 : null));
  const start = performance.now();
  calculateFigures({ ...input, projects: projects as TimelineSwimlane[], milestones: milestones as ProjectMilestone[], tasks, history: { sessions, attempts } });
  const elapsed = performance.now() - start;
  console.log(`650 tasks, 1,000 sessions: ${elapsed.toFixed(1)} ms`);
  assert.ok(elapsed < 100, `${elapsed} ms`);
});
