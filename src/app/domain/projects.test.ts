import assert from 'node:assert/strict';
import test from 'node:test';
import type { Person, ProjectMilestone, StatusColumn, Task, TimelineSwimlane } from '../types.ts';
import { buildProjectReportHtml } from '../utils/projectPdfExport.ts';
import { formatMinutes, formatTokenCount, formatTokens } from './allocationReport.ts';
import { calculateFigures, type WorkHistory } from './figures.ts';
import { buildProjectEntries, buildProjectReport, describeRisk, groupProjects, NO_PROJECT_FILTERS } from './projects.ts';

const today = new Date(2026, 11, 24);
const statusColumns = [['open', 'Backlog'], ['in-progress', 'In progress'], ['under-review', 'In review'], ['done', 'Done']].map(([id, title]) => ({ id, title })) as StatusColumn[];
const agents = ['Edgar', 'Ted', 'Iris', 'Mark'].map((name): Person => ({ id: name, name, role: `${name}’s role`, kind: 'agentic' }));
const people: Person[] = [...agents, { id: 'John', name: 'John', role: 'Lead', kind: 'human' }];
const project = { id: 'p', name: 'Desktop <b>', description: 'Core "work"' } as TimelineSwimlane;
const release = { id: 'm', title: 'Release', endDate: '2026-12-31', projectIds: ['p'] } as ProjectMilestone;
const task = (id: string, assigneeId: string | undefined, status: string, extra: Partial<Task> = {}) => ({ id, title: `Task ${id}`, status, size: 'm', complexity: 'medium', projectIds: ['p'], milestoneId: 'm', assigneeId, ...extra }) as Task;
const tasks = [...agents.map(agent => task(agent.id, agent.id, 'done')), task('late', 'John', 'in-progress', { endDate: '2027-01-05' }), task('new', undefined, 'open')];
const session = (sessionId: string, tokens: number | null) => ({ sessionId, taskId: 'Edgar', attemptId: 'a', contributionId: null, tokens });
const history: WorkHistory = { sessions: [session('1', 1_200_000), session('2', null)], attempts: [{ id: 'a', taskId: 'Edgar', contributionId: null, personId: 'Edgar' }] };

const setup = (overrides: { tasks?: Task[]; milestones?: ProjectMilestone[]; projects?: TimelineSwimlane[]; history?: WorkHistory } = {}) => {
  const input = { tasks, milestones: [release], projects: [project], people, statusColumns, today, history, ...overrides };
  const figures = calculateFigures(input);
  return { ...input, figures, entries: buildProjectEntries({ ...input, figures }), report: buildProjectReport({ ...input, project: input.projects[0], figures, history: 'ready' }) };
};

test('a milestone worked on by four agents names all four and gives each share', () => {
  const { report } = setup();
  const { allocation } = report.milestones[0];
  assert.deepEqual(allocation.agents.names.toSorted(), ['Edgar', 'Iris', 'Mark', 'Ted']);
  assert.equal(allocation.crew, '4 agents · 1 person');
  assert.deepEqual(allocation.rows.map(row => row.share), ['≈20%', '≈20%', '≈20%', '≈20%', '≈20%']);
  assert.equal(allocation.rows.at(-1).kind, 'human');
});

test('missing token use reads "not reported", and people have none', () => {
  const { report } = setup();
  assert.equal(formatTokens({ tokens: null, sessions: 2, sessionsReporting: 0 }), 'not reported');
  assert.equal(formatTokens({ tokens: null, sessions: 0, sessionsReporting: 0 }, 'failed'), 'unavailable');
  assert.deepEqual(Object.fromEntries(report.allocation.rows.map(row => [row.id, row.tokens])), { Edgar: '≈1.2M', Iris: 'Not reported', Mark: 'Not reported', Ted: 'Not reported', John: '–' });
  assert.match(report.allocation.basis.at(-1), /1 of 2 agent sessions reported their use\. The other 1 is not counted/);
  assert.deepEqual([950, 1000, 999_400, 999_500, 10_700_000].map(formatTokenCount), ['≈950', '≈1K', '≈999K', '≈1M', '≈10.7M']);
  assert.deepEqual([0, 45, 60, 1040].map(formatMinutes), ['None', '45m', '1h', '17h 20m']);
});

test('the PDF shows every figure of the page, and escapes names', () => {
  const { report } = setup();
  const html = buildProjectReportHtml(report, undefined, today);
  const text = html.slice(html.indexOf('<main')).replace(/<[^>]+>/g, '\n').replaceAll('&#39;', "'").replaceAll('&amp;', '&').replaceAll('&quot;', '"').replaceAll('&lt;', '<').replaceAll('&gt;', '>');
  for (const allocation of [report.allocation, report.milestones[0].allocation]) {
    for (const row of allocation.rows) for (const value of [row.name, row.share, row.led, row.helped, row.logged, row.tokens]) assert.ok(text.includes(value), value);
    assert.ok(text.includes(allocation.agents.share) && text.includes(allocation.people.share));
  }
  for (const value of [report.progress, report.openWork, ...report.risks, ...report.allocation.basis, 'Task late', 'Task new', 'Desktop <b>']) assert.ok(text.includes(value), value);
  assert.ok(!html.includes('Desktop <b>'));
});

test('a project says why it is at risk in words', () => {
  const { report, entries } = setup();
  assert.deepEqual(report.risks, ['1 task ends after the Release date']);
  assert.equal(report.groups.find(group => group.id === 'in-progress').tasks[0].late, 'Ends after Release');
  assert.equal(describeRisk({ kind: 'task-overdue', taskIds: ['a', 'b'] }, []), '2 tasks are past their date');
  assert.equal(describeRisk({ kind: 'milestone-overdue', milestoneId: 'm' }, [release]), 'Release is past its date');
  assert.deepEqual(entries[0].nextMilestone.title, 'Release');
});

test('projects are grouped by health, searched and filtered', () => {
  const other = { id: 'q', name: 'Website' } as TimelineSwimlane;
  const { entries } = setup({ projects: [other, project] });
  assert.deepEqual(groupProjects(entries, NO_PROJECT_FILTERS).map(group => [group.label, group.projects.length]), [['Needs attention', 1], ['No tasks', 1]]);
  assert.deepEqual(groupProjects(entries, { ...NO_PROJECT_FILTERS, query: ' CORE ' }).flatMap(group => group.projects.map(entry => entry.project.id)), ['p']);
  assert.deepEqual(groupProjects(entries, { ...NO_PROJECT_FILTERS, person: 'Iris', grouping: 'none' })[0].projects.length, 1);
  assert.deepEqual(groupProjects(entries, { ...NO_PROJECT_FILTERS, health: 'complete' }), []);
});

test('projects with no tasks, no milestones or 200 tasks have a report', () => {
  const empty = setup({ tasks: [], milestones: [] }).report;
  assert.deepEqual([empty.progress, empty.openWork, empty.milestones, empty.groups, empty.allocation.crew], ['No tasks yet', 'None', [], [], 'No one yet']);
  assert.match(buildProjectReportHtml(empty), /No milestones yet\./);
  const many = setup({ tasks: Array.from({ length: 200 }, (_, index) => task(String(index), 'Ted', 'in-progress', { milestoneId: undefined })), milestones: [] }).report;
  assert.equal(many.groups[0].tasks.length, 200);
  assert.equal(many.milestones[0].title, 'No milestone');
});
