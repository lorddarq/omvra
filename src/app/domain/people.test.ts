import test from 'node:test';
import assert from 'node:assert/strict';
import type { Person, StatusColumn, Task } from '../types.ts';
import { getTaskLoadPoints, PERSON_CAPACITY_POINTS } from '../utils/taskLoad.ts';
import {
  assignTasks,
  describeCapacity,
  describeLoadChange,
  describePersonDelete,
  getActiveTasks,
  getAssignableTasks,
  getInitials,
  groupPeopleByLoad,
  groupTasksByColumn,
  previewLoad,
  releaseTasks,
} from './people.ts';

const person = (id: string, name = id, extra: Partial<Person> = {}): Person => ({ id, name, role: 'Lead', kind: 'human', ...extra });
const task = (id: string, extra: Partial<Task> = {}): Task => ({ id, title: id, status: 'open', size: 'm', complexity: 'medium', ...extra });
const columns = [
  { id: 'open', title: 'Open' },
  { id: 'in-progress', title: 'In progress' },
  { id: 'under-review', title: 'In review' },
  { id: 'done', title: 'Done' },
] as StatusColumn[];
const statuses = { execution: ['in-progress', 'under-review'], pipeline: ['open'] };
const heavy = { status: 'in-progress', size: 'l', complexity: 'medium' } as const; // 6 points, 50%

test('people are grouped by load, busiest first, without agents', () => {
  const people = [person('free'), person('small'), person('busy'), person('agent', 'agent', { kind: 'agentic' }), person('full')];
  const tasks = [
    ...['a', 'b', 'c'].map(id => task(id, { ...heavy, assigneeId: 'busy' })),
    task('d', { ...heavy, assigneeId: 'small' }),
    ...['e', 'f'].map(id => task(id, { ...heavy, assigneeId: 'full' })),
    task('g', { assigneeId: 'free' }),
    task('h', { ...heavy, assigneeId: 'agent' }),
  ];
  const groups = groupPeopleByLoad(people, tasks, statuses);
  assert.deepEqual(groups.map(group => [group.label, group.people.map(entry => [entry.person.id, entry.load.execution])]), [
    ['Over capacity', [['busy', 150]]],
    ['Working', [['full', 100], ['small', 50]]],
    ['Free', [['free', 0]]],
  ]);
  assert.equal(groups[2].people[0].load.pipeline, 12, 'open work is pipeline load, not execution load');
  assert.deepEqual(groupPeopleByLoad(people, tasks, statuses, 'sma').flatMap(group => group.people.map(entry => entry.person.id)), ['small']);
  assert.deepEqual(groupPeopleByLoad([], tasks, statuses), []);
});

test('the capacity sentence explains the load', () => {
  assert.equal(describeCapacity([]), 'Nothing in progress or review. 12 of 12 points free.');
  assert.equal(describeCapacity([task('a', heavy)]), '6 of 12 points in progress or review. 6 points free.');
  assert.equal(describeCapacity(['a', 'b'].map(id => task(id, heavy))), '12 of 12 points in progress or review. 0 points free.');
  assert.equal(describeCapacity(getActiveTasks([
    task('x', { status: 'in-progress', size: 'm', complexity: 'medium' }), task('a', heavy), task('b', heavy), task('open'),
  ], statuses)), '15.6 of 12 points in progress or review. 3.6 points over.');
});

test('the load preview is the load after assigning', () => {
  const tasks = [task('mine', { assigneeId: 'p' }), task('one', { size: 'l' }), task('two', { size: 's' })];
  const preview = previewLoad(tasks, 'p', [tasks[1], tasks[2]], statuses);
  const assigned = assignTasks(tasks, ['one', 'two'], 'p', [person('p')]);
  const after = Math.round(assigned.reduce((sum, item) => sum + getTaskLoadPoints(item), 0) / PERSON_CAPACITY_POINTS * 100);
  assert.deepEqual(preview, { text: `Pipeline load goes from 12% to ${after}%`, overCapacity: false });
  assert.equal(previewLoad(tasks, 'p', [], statuses), null);
  assert.equal(describeLoadChange({ execution: 0, pipeline: 0 }, { execution: 130, pipeline: 0 }, 'Ana')?.text, 'Ana’s execution load goes from 0% to 130%, which is over capacity.');
  assert.equal(describeLoadChange({ execution: 0, pipeline: 0 }, { execution: 10, pipeline: 5 }, 'Ana')?.text, 'Ana’s execution load goes from 0% to 10%. Their pipeline load goes from 0% to 5%.');
});

test('only unfinished work without an owner can be assigned', () => {
  const people = [person('p')];
  const tasks = [
    task('later', { endDate: '2027-02-01' }), task('undated'), task('soon', { endDate: '2027-01-01' }),
    task('owned', { assigneeId: 'p' }), task('done', { status: 'done' }), task('archived', { archived: true }),
    task('owner-gone', { assigneeId: 'removed-elsewhere' }),
    task('delivered', { collaboration: { schemaVersion: 1, orchestratorId: 'x', contributions: [{ id: 'c', personId: 'x', role: 'subagent', scope: '', state: 'submitted' }] } }),
  ];
  assert.deepEqual(getAssignableTasks(tasks, columns, people).map(item => item.id), ['soon', 'later', 'undated', 'owner-gone']);
  const assigned = assignTasks(tasks, ['soon', 'owned', 'owner-gone'], 'q', [...people, person('q')]);
  assert.deepEqual(assigned.filter(item => item.assigneeId === 'q').map(item => item.id), ['soon', 'owner-gone'], 'a task someone else took meanwhile stays theirs');
});

test('handover moves unfinished work and leaves finished work without an owner', () => {
  const john = person('john', 'John');
  const tasks = [
    task('a', { assigneeId: 'john' }),
    task('b', { ...heavy, assigneeId: 'john', collaboration: { schemaVersion: 1, orchestratorId: 'john', contributions: [] } }),
    task('done', { status: 'done', assigneeId: 'john' }), task('other', { assigneeId: 'ana' }),
  ];
  const next = releaseTasks(tasks, john, { toPersonId: 'ana', columns });
  assert.deepEqual(next.map(item => item.assigneeId), ['ana', 'ana', undefined, 'ana']);
  assert.equal(next[1].collaboration?.orchestratorId, 'ana');
  assert.equal(next[3], tasks[3], 'other people’s tasks are not touched');
  assert.deepEqual(next[2].formerContributors, [{ id: 'john', name: 'John', role: 'Lead', kind: 'human', led: true }], 'reports keep the name');
  assert.deepEqual(releaseTasks(tasks, john).map(item => item.assigneeId), [undefined, undefined, undefined, 'ana']);

  const summary = describePersonDelete(john, tasks, columns, true);
  const changed = next.filter((item, index) => item !== tasks[index]).length;
  assert.equal(summary.unfinished.length + summary.finished.length, changed, 'the dialog names exactly the tasks that change');
  assert.equal(summary.intro, 'John leads 2 unfinished tasks. Hand them over now, or they will have no owner.');
  assert.equal(summary.outcome, 'The 1 finished task stays in its project without an owner, and reports keep John’s name. This can’t be undone.');
  assert.equal(describePersonDelete(person('new', 'Nina'), tasks, columns, true).intro, 'Nina leads no unfinished tasks.');
  assert.equal(describePersonDelete(john, [tasks[0]], columns, false).intro, 'John leads 1 unfinished task. It will have no owner, because there is no one to hand it to.');
});

test('task groups follow the board, with finished work last', () => {
  const extra = [...columns.slice(0, 1), { id: 'waiting', title: 'Waiting' }, ...columns.slice(1)] as StatusColumn[];
  const groups = groupTasksByColumn(['done', 'open', 'waiting', 'in-progress', 'under-review', 'gone'].map(status => task(status, { status } as Partial<Task>)), extra);
  assert.deepEqual(groups.map(group => group.column.title), ['In review', 'In progress', 'Waiting', 'Other', 'Open', 'Done']);
  assert.equal(groups.at(-1)?.finished, true);
});

test('initials come from the name', () => {
  assert.deepEqual(['John', 'Ana Maria Pop', '  ', 'Ștefan', '👩‍🚀'].map(getInitials).slice(0, 4), ['JO', 'AP', '?', 'ȘT']);
});
