import assert from 'node:assert/strict';
import test from 'node:test';
import type { ProjectMilestone, Task } from '../types.ts';
import { getAgentWorkKeys, takeAgentChangedTasks } from './agentWorkKeys.ts';

const task = (id: string, extra: Partial<Task> = {}): Task => ({ id, title: id, status: 'in-progress', ...extra });
const milestone = (id: string, extra: Partial<ProjectMilestone> = {}): ProjectMilestone => ({ id, title: id, projectIds: [], endDate: '2026-12-31', ...extra });
const session = (turn: string, item?: Task, state = 'ready') => ({ binding: { id: 's1', state, turn: { state: turn } }, task: item });

test('A working agent lights up its task, the projects and the milestones it belongs to', () => {
  const work = task('t1', { projectIds: ['p1'], swimlaneId: 'p1', milestoneId: 'm1' });
  const milestones = [milestone('m1'), milestone('m2', { linkedTaskIds: ['t1'] }), milestone('m3', { linkedTaskIds: ['t9'] })];
  assert.deepEqual(getAgentWorkKeys([session('active', work)], milestones), ['milestone:m1', 'milestone:m2', 'project:p1', 'session:s1', 'task:t1']);
});

test('Nothing lights up while no agent is working', () => {
  const work = task('t1');
  assert.deepEqual(getAgentWorkKeys([], []), []);
  assert.deepEqual(getAgentWorkKeys([session('waiting-input', work), session('completed', work), session('active', work, 'closed')], []), []);
});

test('A workflow step without a task still lights up its agent', () => {
  assert.deepEqual(getAgentWorkKeys([session('active')], []), ['session:s1']);
});

test('A change by an agent is reported once, and the newest comes first', () => {
  const seen = new Map<string, string>();
  const since = '2026-12-30T10:00:00.000Z';
  const old = task('old', { mcpUpdatedAt: '2026-12-29T10:00:00.000Z' });
  const ids = (tasks: Task[]) => takeAgentChangedTasks(tasks, seen, since).map(({ id }) => id);
  assert.deepEqual(ids([old, task('own')]), [], 'opening a workspace is not a change');
  const changed = [{ ...old, mcpUpdatedAt: '2026-12-30T10:01:00.000Z' }, task('own', { mcpUpdatedAt: '2026-12-30T10:02:00.000Z' })];
  assert.deepEqual(ids(changed), ['own', 'old']);
  assert.deepEqual(ids(changed.map(item => ({ ...item, title: 'Edited by a person' }))), [], 'a person does not set it off');
  assert.deepEqual(ids([...changed, task('new', { mcpUpdatedAt: '2026-12-30T10:03:00.000Z' })]), ['new'], 'a task an agent adds');
});

test('What Omvra writes itself when a session starts is not a change by an agent', () => {
  const seen = new Map([['t1', '']]);
  assert.deepEqual(takeAgentChangedTasks([task('t1', { mcpUpdatedAt: '2026-12-30T10:00:00.000Z', mcpLastActor: 'agent-runtime' })], seen, ''), []);
});
