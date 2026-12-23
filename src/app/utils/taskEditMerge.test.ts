import test from 'node:test';
import assert from 'node:assert/strict';
import type { Task } from '../types.ts';
import { getEditedTaskFields, getOverwrittenTaskFields } from './taskEditMerge.ts';

const opened: Task = { id: 't', title: 'Title', status: 'open', notes: 'Old', projectIds: ['p'], dependencyIds: [], attachments: [] };
const form: Partial<Task> = {
  id: 't', title: 'Title', status: 'open', notes: 'Old', size: 'm', complexity: 'medium', priority: 'normal',
  blocked: false, projectIds: ['p'], dependencyIds: [], attachments: [], startDate: undefined, endDate: undefined,
};

test('an untouched form saves nothing', () => {
  assert.deepEqual(getEditedTaskFields(form, opened), { id: 't' });
});

test('only touched fields are saved, including cleared ones', () => {
  assert.deepEqual(getEditedTaskFields({ ...form, title: 'New' }, opened), { id: 't', title: 'New' });
  const cleared = getEditedTaskFields({ ...form, assigneeId: undefined }, { ...opened, assigneeId: 'a' });
  assert.ok('assigneeId' in cleared && cleared.assigneeId === undefined);
});

test('a new task keeps every field', () => {
  assert.equal(getEditedTaskFields(form, null), form);
});

test('a field changed on both sides is reported, others are not', () => {
  const current = { ...opened, notes: 'Agent version', status: 'done' as const };
  assert.deepEqual(getOverwrittenTaskFields({ id: 't', notes: 'My version', title: 'New' }, opened, current), ['notes']);
  assert.deepEqual(getOverwrittenTaskFields({ id: 't', notes: 'Agent version' }, opened, current), []);
});
