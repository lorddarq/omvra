import assert from 'node:assert/strict';
import test from 'node:test';
import type { GoalRecord, Person, StatusColumn, Task, TimelineSwimlane } from '../types.ts';
import { resolveAgentTaskAttention } from '../utils/agentRuntimeActivity.ts';
import type { SupervisedSession } from './agents.ts';
import { buildNotifications, countNeedsYou, describeEnding, describeSince, filterNotifications, groupNotifications, NO_NOTIFICATION_FILTERS, NO_PROJECT, notificationProjects, splitTaskNotes, statusForStage, WORKFLOWS, type NotificationFilters } from './notifications.ts';

const now = new Date(2026, 11, 24, 12);
const ago = (hours: number) => new Date(now.getTime() - hours * 3_600_000).toISOString();
const people = [['edgar', 'agentic'], ['ted', 'agentic'], ['john', 'human']].map(([id, kind]) => ({ id, name: id[0].toUpperCase() + id.slice(1), role: 'Role', kind })) as Person[];
const projects = [{ id: 'desk', name: 'Desktop', color: '#000' }] as TimelineSwimlane[];
const columns = [{ id: 'in-progress', title: 'Doing' }, { id: 'under-review', title: 'Bugs', roadmapStage: 'not-started' }, { id: '177', title: 'Check', roadmapStage: 'in-review' }, { id: 'done', title: 'Done' }] as StatusColumn[];
const task = (id: string, status = 'in-progress', more: Partial<Task> = {}) => ({ id, title: id, status, assigneeId: 'ted', projectIds: ['desk'], ...more } as Task);
const session = (id: string, on: Task | undefined, state: string, turn?: string, { hours = 1, scope = {}, request }: { hours?: number; scope?: object; request?: 'input' | 'permission' } = {}): SupervisedSession => {
  const binding = { id, state, updatedAt: ago(hours), scope: { kind: 'task', taskId: on?.id ?? 'gone', ...scope }, turn: turn ? { id: 't', state: turn } : undefined };
  return { binding, task: on, attention: resolveAgentTaskAttention({ binding, taskStatus: on?.status, pendingRequest: request && { requestId: 1, message: 'May I?', kind: request } }) };
};
const build = (sessions: SupervisedSession[], tasks: Task[] = [], goals: GoalRecord[] = []) => buildNotifications({ people, tasks, projects, statusColumns: columns, sessions, goals, attempts: [], now });
const kinds = (...input: Parameters<typeof build>) => build(...input).map(item => `${item.title} ${item.kind} ${item.label}`);

test('questions come first, and working or finished sessions need nobody', () => {
  const items = build([
    session('1', task('review', '177'), 'ready', 'completed'), session('2', task('busy'), 'ready', 'active'),
    session('3', task('ask'), 'ready', 'waiting-input', { hours: 30, request: 'input' }), session('4', task('allow'), 'ready', 'waiting-input', { hours: 40, request: 'permission' }),
    session('5', task('ended', 'done', { completedAt: ago(20) }), 'closed'), session('6', task('broken'), 'failed'), session('7', task('stopped'), 'closed'),
  ]);
  assert.deepEqual(groupNotifications(items).map(group => [group.label, group.items.map(item => `${item.title} ${item.label}`)]), [
    ['Needs you', ['ask Question', 'allow Permission', 'review Review', 'broken Failed']],
    ['Working now', ['busy Working']],
    ['Earlier', ['stopped Closed', 'ended Done']],
  ]);
  assert.equal(countNeedsYou(items), 4);
});

test('the column decides what waits for review, not its first name', () => {
  assert.deepEqual(kinds([], [task('a', 'under-review'), task('b', '177'), task('c', 'requires-human-review'), task('d', '177', { assigneeId: 'john' }), task('e', '177', { archived: true })]), ['b review Review', 'c review Review']);
  // The session still says "ready for review" after the task was sent back.
  const sentBack = session('1', task('a'), 'closed');
  assert.deepEqual(kinds([{ ...sentBack, attention: { ...sentBack.attention!, kind: 'review' } }]), ['a earlier Sent back']);
});

test('a task shows once, by its newest session or the one that still runs', () => {
  const a = task('a');
  assert.deepEqual(kinds([session('new', a, 'closed'), session('old', a, 'failed')], [a]), ['a earlier Closed']);
  assert.deepEqual(kinds([session('new', a, 'closed'), session('old', a, 'ready', 'active')], [a]), ['a working Working']);
});

test('a problem nobody went back to stops counting after a week', () => {
  assert.deepEqual(kinds([session('1', task('a'), 'failed', undefined, { hours: 6 * 24 }), session('2', task('b'), 'failed', undefined, { hours: 8 * 24 })]), ['a problem Failed', 'b earlier Failed']);
});

test('a question of a workflow or of a task without an agent is not lost', () => {
  const goals = [{ id: 'g', title: 'Weekly report', elements: [{ id: 'e', assigneeId: 'edgar' }] }] as unknown as GoalRecord[];
  const scope = { kind: 'goal-node', taskId: undefined, goalId: 'g', goalElementId: 'e' };
  const items = build([session('1', undefined, 'ready', 'waiting-input', { scope, request: 'input' }), session('2', task('a', 'in-progress', { assigneeId: undefined }), 'ready', 'waiting-input', { request: 'input' }), session('3', undefined, 'failed')], [], goals);
  assert.deepEqual(items.map(item => [item.title, item.agentName, item.kind]), [['Weekly report', 'Edgar', 'question'], ['a', 'The agent', 'question']]);
});

test('accepting and sending back use the columns this workspace has', () => {
  assert.deepEqual([statusForStage(columns, 'complete'), statusForStage(columns, 'in-progress')], ['done', 'in-progress']);
  assert.equal(statusForStage([{ id: 'shipped', title: 'Shipped', roadmapStage: 'complete' }] as unknown as StatusColumn[], 'complete'), 'shipped');
  assert.equal(statusForStage([], 'complete'), 'done');
});

test('times read well in a row and in a sentence', () => {
  const ending = (at: string) => describeEnding({ label: 'Done', at }, now);
  assert.deepEqual([ending(ago(2)), ending(ago(20)), ending('')], ['Done today', 'Done yesterday', 'Done']);
  assert.deepEqual([describeSince(ago(0), now), describeSince(ago(0.2), now), describeSince(ago(2), now), describeSince('', now)], ['just now', '12 min ago', '2h ago', '']);
  assert.match(describeSince(ago(48), now), /^on /);
});

test('the handover is told apart from what was asked', () => {
  const notes = 'Make it reconnect.\n\n<!-- MCP_COMPLETION_START -->\n### Agent Completion\n- It reconnects now.\n<!-- MCP_COMPLETION_END -->';
  assert.deepEqual(splitTaskNotes(notes), { asked: 'Make it reconnect.', handover: 'It reconnects now.' });
  assert.deepEqual(splitTaskNotes(undefined), { asked: '', handover: '' });
});

test('search, project and date narrow the list together', () => {
  const goals = [{ id: 'g', title: 'Weekly report', elements: [{ id: 'e', assigneeId: 'edgar' }] }] as unknown as GoalRecord[];
  const items = build(
    [session('1', undefined, 'ready', 'waiting-input', { scope: { kind: 'goal-node', taskId: undefined, goalId: 'g', goalElementId: 'e' }, request: 'input' })],
    [task('Fix login', '177', { mcpUpdatedAt: ago(2) }), task('Login page', '177', { mcpUpdatedAt: ago(5 * 24), projectIds: ['web', 'desk'] }), task('Old menu', '177', { mcpUpdatedAt: ago(40 * 24), projectIds: [] })],
    goals,
  );
  const found = (filters: Partial<NotificationFilters>) => filterNotifications(items, { ...NO_NOTIFICATION_FILTERS, ...filters }, now).map(item => item.title);
  assert.equal(found({}).length, 4);
  assert.deepEqual(found({ query: ' LOGIN  ted ' }), ['Fix login', 'Login page']);
  assert.deepEqual(found({ query: 'question' }), ['Weekly report']);
  assert.deepEqual([found({ project: 'web' }), found({ project: NO_PROJECT }), found({ project: WORKFLOWS })], [['Login page'], ['Old menu'], ['Weekly report']]);
  assert.deepEqual([found({ period: 'today' }), found({ period: 'week' }), found({ period: 'older' })], [['Weekly report', 'Fix login'], ['Weekly report', 'Fix login', 'Login page'], ['Old menu']]);
  assert.deepEqual(found({ query: 'login', project: 'desk', period: 'today' }), ['Fix login']);
  const names = (chosen: string) => notificationProjects(items, [...projects, { id: 'gone', name: 'Unused', color: '' }] as TimelineSwimlane[], chosen).map(option => option.name);
  assert.deepEqual(names('x'), ['Desktop', 'Workflows', 'No project']);
  assert.deepEqual(names('gone'), ['Desktop', 'Unused', 'Workflows', 'No project']);
});

test('dates count whole days', () => {
  const at = (days: number, hour: number) => new Date(2026, 11, 24 - days, hour).toISOString();
  const items = build([], [['a', at(0, 0)], ['b', at(1, 23)], ['c', at(6, 0)], ['d', at(7, 23)], ['e', at(29, 0)], ['f', at(30, 23)]].map(([id, mcpUpdatedAt]) => task(id, '177', { mcpUpdatedAt })));
  const found = (period: NotificationFilters['period']) => filterNotifications(items, { ...NO_NOTIFICATION_FILTERS, period }, now).map(item => item.title).join('');
  assert.deepEqual([found('today'), found('week'), found('month'), found('older')], ['a', 'abc', 'abcde', 'f']);
});

test('earlier work starts with the latest ten and says how many there are', () => {
  const items = build([], Array.from({ length: 14 }, (_, index) => task(`t${index}`, 'done', { completedAt: ago(index + 1) })));
  const sizes = (showAll: boolean) => groupNotifications(items, showAll).map(group => [group.items.length, group.total]);
  assert.deepEqual([sizes(false), sizes(true)], [[[10, 14]], [[14, 14]]]);
});
