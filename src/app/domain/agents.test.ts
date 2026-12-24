import assert from 'node:assert/strict';
import test from 'node:test';
import type { GoalRecord, Person, StatusColumn, Task, TimelineSwimlane } from '../types.ts';
import { buildAgentReportHtml } from '../utils/agentPdfExport.ts';
import { resolveAgentTaskAttention } from '../utils/agentRuntimeActivity.ts';
import { addUsage, buildAgentEntries, buildAgentsReport, formatSince, groupAgents, type SupervisedSession } from './agents.ts';
import { calculateFigures, type WorkHistory } from './figures.ts';

const people = [['edgar', 'agentic'], ['ted', 'agentic'], ['nora', 'agentic'], ['john', 'human']].map(([id, kind]) => ({ id, name: id[0].toUpperCase() + id.slice(1), role: 'Role', kind })) as Person[];
const projects = [{ id: 'desk', name: 'Desktop', color: '#000' }] as TimelineSwimlane[];
const statusColumns = [{ id: 'in-progress', title: 'In progress' }, { id: 'under-review', title: 'In review' }, { id: 'done', title: 'Done' }] as StatusColumn[];
const task = (id: string, assigneeId: string, status = 'in-progress') => ({ id, title: id, status, assigneeId, projectIds: ['desk'] } as Task);
const session = (id: string, on: Task | undefined, state: string, turn?: string, scope = {}): SupervisedSession => {
  const binding = { id, state, updatedAt: '2026-12-24T10:00:00.000Z', scope: { kind: 'task', taskId: on?.id ?? 'gone', ...scope }, turn: turn ? { id: 't', state: turn } : undefined };
  return { binding, task: on, attention: resolveAgentTaskAttention({ binding, taskStatus: on?.status }) };
};
const none: WorkHistory = { sessions: [], attempts: [] };
const build = (sessions: SupervisedSession[], work = none, goals: GoalRecord[] = []) => buildAgentEntries({ people, sessions, work, goals, projects });
const states = (sessions: SupervisedSession[], work?: WorkHistory) => build(sessions, work).map(entry => `${entry.agent.id} ${entry.state} ${entry.badge?.label ?? '-'}`);

test('work states come from sessions, not from task status', () => {
  // Tasks in progress without a session leave everyone idle.
  assert.deepEqual(states([]), ['edgar idle -', 'ted idle -', 'nora idle -']);
  assert.deepEqual(states([session('1', task('a', 'edgar', 'done'), 'ready', 'active'), session('2', task('b', 'ted'), 'failed')]), ['edgar working Working', 'ted needs-you Failed', 'nora idle -']);
  // Waiting for an answer is not working, even when the task is already in review.
  assert.equal(states([session('1', task('a', 'edgar', 'under-review'), 'ready', 'waiting-input')])[0], 'edgar needs-you Question');
});

test('a session belongs to the agent of its attempt, and the newest one per task counts', () => {
  const a = task('a', 'edgar');
  const work = { sessions: [], attempts: [{ id: 'x', taskId: 'a', contributionId: null, personId: 'ted' }] };
  assert.deepEqual(states([session('1', a, 'ready', 'active', { executionAttemptId: 'x' })], work).slice(0, 2), ['edgar idle -', 'ted working Working']);
  assert.equal(states([session('new', a, 'closed'), session('old', a, 'failed')])[0], 'edgar idle -');
  assert.equal(states([session('new', a, 'closed'), session('old', a, 'ready', 'active')])[0], 'edgar working Working');
});

test('an agent running a Goal is working too', () => {
  const goals = [{ id: 'g', title: 'Weekly report', elements: [{ id: 'e', assigneeId: 'nora' }] }] as unknown as GoalRecord[];
  const entry = build([session('1', undefined, 'ready', 'active', { kind: 'goal-node', taskId: undefined, goalId: 'g', goalElementId: 'e' })], none, goals)[2];
  assert.deepEqual([entry.state, entry.work[0].title, entry.work[0].detail], ['working', 'Weekly report', 'Goal · Active execution']);
});

test('agents are grouped and searched, and not sorted by state while that is unknown', () => {
  const entries = build([session('1', task('a', 'ted'), 'ready', 'active')]);
  assert.deepEqual(groupAgents(entries).map(group => [group.label, group.agents.map(item => item.agent.id)]), [['Working', ['ted']], ['Idle', ['edgar', 'nora']]]);
  assert.deepEqual(groupAgents(entries, 'no').map(group => group.agents.length), [1]);
  assert.deepEqual(groupAgents(entries, '', false).map(group => group.label), ['All agents']);
});

test('report totals equal the sum of the agents, with the share of sessions that reported', () => {
  const tasks = [task('a', 'edgar'), task('b', 'ted', 'done'), task('c', 'john')];
  const work: WorkHistory = {
    attempts: [['1', 'a', 'edgar'], ['2', 'b', 'ted'], ['3', 'z', 'gone']].map(([id, taskId, personId]) => ({ id, taskId, personId, contributionId: null })),
    sessions: [['s1', 'a', '1', 1000], ['s2', 'a', '1', null], ['s3', 'b', '2', 500], ['s4', 'z', '3', 250], ['s5', 'z', null, 9]].map(([sessionId, taskId, attemptId, tokens]) => ({ sessionId, taskId, attemptId, tokens, contributionId: null })) as WorkHistory['sessions'],
  };
  const today = new Date(2026, 11, 24);
  const source = { people, tasks, projects, milestones: [], statusColumns, figures: calculateFigures({ tasks, people, projects, milestones: [], statusColumns, history: work, today }), history: 'ready' as const, work, today };
  const report = buildAgentsReport(source);
  assert.deepEqual(report.total.usage, { tokens: 1750, sessions: 4, sessionsReporting: 3 });
  assert.deepEqual(report.total.usage, addUsage(report.rows.map(row => row.usage)));
  assert.equal(report.total.led, 2);
  assert.deepEqual(report.rows.map(row => [row.name, row.tokens, row.reporting]), [['Edgar', '≈1K', '1 of 2'], ['Ted', '≈500', '1 of 1'], ['Removed contributor', '≈250', '1 of 1'], ['Nora', 'No sessions', '–']]);
  assert.match(report.basis[1], /^1 session is in no row/);
  assert.match(buildAgentReportHtml(report, { include: ['summary'], names: true }), /3 of 4/);
  assert.doesNotMatch(buildAgentReportHtml(report, { include: ['summary', 'open', 'done'], names: false }), /Edgar|Ted|Nora/);
  const one = buildAgentReportHtml(buildAgentsReport({ ...source, agentId: 'nora' }), { include: ['summary'], names: true });
  assert.match(one, /Provider<\/div>\s*<div class="value">Not set/);
  assert.equal(buildAgentsReport({ ...source, history: 'failed' }).total.tokens, 'Unavailable');
});

test('times are short', () => {
  const now = new Date('2026-12-24T12:00:00');
  assert.deepEqual(['2026-12-24T11:46:00', '2026-12-24T07:00:00', '', 'x'].map(at => formatSince(at, now)), ['14 min', '5h', '', '']);
});
