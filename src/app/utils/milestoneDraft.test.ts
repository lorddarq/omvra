import test from 'node:test';
import assert from 'node:assert/strict';
import type { ProjectMilestone, StatusColumn, Task } from '../types.ts';
import {
  createMilestoneDraft, editMilestoneField, getDraftFields, getDraftTaskIds, getMilestoneFields, getOutsideChanges,
  linkDraftTasks, takeSavedFields, unlinkDraftTask,
} from './milestoneDraft.ts';
import { describeColumnDelete, describeMilestoneDelete, describeProjectDelete } from './deleteSummaries.ts';

const milestone = (extra: Partial<ProjectMilestone> = {}): ProjectMilestone => ({
  id: 'm1', title: 'Launch', projectIds: ['p1'], startDate: '2026-01-01', endDate: '2026-01-31', notes: 'Ship it', linkedTaskIds: ['t1'], ...extra,
});
const task = (id: string, extra: Partial<Task> = {}) => ({ id, title: id, status: 'open', ...extra }) as Task;
const fields = (value: ProjectMilestone) => getMilestoneFields(value, '#000000');

test('a change made elsewhere is shown and never replaces what the person typed', () => {
  const before = fields(milestone());
  const draft = editMilestoneField(editMilestoneField(createMilestoneDraft(before), before, 'notes', 'My'), before, 'notes', 'My text');
  const after = fields(milestone({ notes: 'Their text', endDate: '2026-02-15' }));

  assert.deepEqual(getOutsideChanges(draft, before), { updated: [], clashes: [] });
  assert.deepEqual(getOutsideChanges(draft, after), { updated: ['endDate'], clashes: ['notes'] });
  assert.equal(getDraftFields(draft, after).notes, 'My text');
  assert.equal(getDraftFields(draft, after).endDate, '2026-02-15');

  const settled = takeSavedFields(draft, after, ['notes']);
  assert.equal(getDraftFields(settled, after).notes, 'Their text');
  assert.deepEqual(getOutsideChanges(settled, after).clashes, []);
});

test('links made elsewhere survive, and tasks linked only from their own record are kept', () => {
  const tasks = [task('t1'), task('t2'), task('t3', { milestoneId: 'm1' }), task('t4')];
  const draft = unlinkDraftTask(linkDraftTasks(createMilestoneDraft(fields(milestone())), ['t2', 'gone']), 't1');
  assert.deepEqual(getDraftTaskIds(draft, milestone({ linkedTaskIds: ['t1', 't4'] }), tasks).sort(), ['t2', 't3', 't4']);
});

test('delete messages name what is lost and what stays', () => {
  const tasks = [task('t1', { projectIds: ['p1'], dependencyIds: ['t2'] }), task('t2')];
  assert.match(describeMilestoneDelete(milestone(), tasks), /1 task stays.*dependencies of 1 task are cleared/);
  assert.match(describeProjectDelete('p1', tasks, [milestone(), milestone({ id: 'm2', title: 'Shared', projectIds: ['p1', 'p2'] })]), /1 task stays.*1 milestone that only belongs.*“Launch”\.$/);
  const columns = [{ id: 'open', title: 'Open' }, { id: 'done', title: 'Done' }] as StatusColumn[];
  assert.match(describeColumnDelete('open', columns, tasks), /2 tasks move to “Done”/);
});
