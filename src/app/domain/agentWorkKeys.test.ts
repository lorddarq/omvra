import assert from 'node:assert/strict';
import test from 'node:test';
import type { ProjectMilestone, Task } from '../types.ts';
import { getAgentWorkKeys } from './agentWorkKeys.ts';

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
