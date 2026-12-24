import test from 'node:test';
import assert from 'node:assert/strict';
import { PEOPLE_KEY, PREFERENCES_KEY, TASKS_KEY, WorkspaceChangeTracker, type WorkspaceChange } from './workspaceChangeTracker.ts';
import { sanitizeMilestones, sanitizePeople, sanitizeStatusColumns, sanitizeTasks, sanitizeTimelineSwimlanes } from '../utils/workspaceSanitizers.ts';

type Row = { id: string; [field: string]: unknown };
const rows = (...ids: string[]): Row[] => ids.map(id => ({ id, title: id }));

function start(stored: Row[], clean = stored) {
  const tracker = new WorkspaceChangeTracker();
  const state = tracker.applyExternal<Row[]>(TASKS_KEY, stored, clean, []);
  return { tracker, state };
}

function applyMoves(order: string[], changes: WorkspaceChange[]) {
  const next = [...order];
  changes.forEach(change => {
    if (change.type === 'delete') next.splice(next.indexOf(change.id), 1);
    if (change.type !== 'create' && change.type !== 'move') return;
    const id = change.type === 'create' ? change.record.id : change.id;
    if (change.type === 'move') next.splice(next.indexOf(id), 1);
    next.splice(change.afterId === null ? 0 : next.indexOf(change.afterId) + 1, 0, id);
  });
  return next;
}

test('nothing can be saved before the store was read', () => {
  assert.deepEqual(new WorkspaceChangeTracker().collect(TASKS_KEY, rows('a')), []);
});

test('defaults the interface fills in are not edits', () => {
  const stored = [{ id: 'a', title: 'A' }];
  const { tracker, state } = start(stored, sanitizeTasks(stored, []) as unknown as Row[]);
  assert.deepEqual(tracker.collect(TASKS_KEY, state), []);
  const edited = [{ ...state[0], size: 'l' }];
  assert.deepEqual(tracker.collect(TASKS_KEY, edited), [{ type: 'update', key: TASKS_KEY, id: 'a', set: { size: 'l' }, unset: [], base: {} }]);
});

test('editing one of many sends one change with only that field', () => {
  const { tracker, state } = start(rows('a', 'b', 'c'));
  const changes = tracker.collect(TASKS_KEY, state.map(row => row.id === 'b' ? { ...row, title: 'B2' } : { ...row }));
  assert.deepEqual(changes, [{ type: 'update', key: TASKS_KEY, id: 'b', set: { title: 'B2' }, unset: [], base: { title: 'b' } }]);
});

test('a dropped known field is cleared; a dropped unknown field is kept', () => {
  const { tracker } = start([{ id: 'a', title: 'A', notes: 'n', future: 1 }]);
  const [change] = tracker.collect(TASKS_KEY, [{ id: 'a', title: 'A' }]);
  assert.deepEqual(change.type === 'update' && change.unset, ['notes']);
});

test('one dragged record is one move, and random reorders reproduce the order', () => {
  const ids = Array.from({ length: 12 }, (_, index) => `t${index}`);
  const { tracker, state } = start(rows(...ids));
  const dragged = [state[11], ...state.slice(0, 11)];
  assert.deepEqual(tracker.collect(TASKS_KEY, dragged), [{ type: 'move', key: TASKS_KEY, id: 't11', afterId: null }]);
  let seed = 7;
  const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let round = 0; round < 200; round += 1) {
    const next = [...state.filter(() => random() > 0.2), ...rows('new1', 'new2')]
      .map(row => ({ row, rank: random() })).sort((a, b) => a.rank - b.rank).map(item => item.row);
    assert.deepEqual(applyMoves(ids, tracker.collect(TASKS_KEY, next)), next.map(row => row.id));
  }
});

test('an external change lands beside an unsaved edit to another field', () => {
  const { tracker, state } = start(rows('a', 'b'));
  const mine = [{ ...state[0], title: 'mine' }, state[1]];
  const stored = [{ id: 'a', title: 'a', status: 'done' }, { id: 'b', title: 'b' }, { id: 'c', title: 'c' }];
  const next = tracker.applyExternal(TASKS_KEY, stored, stored as Row[], mine);
  assert.deepEqual(next, [{ id: 'a', title: 'mine', status: 'done' }, { id: 'b', title: 'b' }, { id: 'c', title: 'c' }]);
  assert.equal(next[1], state[1], 'an unchanged record keeps its identity');
  assert.deepEqual(tracker.collect(TASKS_KEY, next).map(change => change.type), ['update']);
});

test('the same field changed on both sides keeps the old base, so saving reports it', () => {
  const { tracker, state } = start(rows('a'));
  const next = tracker.applyExternal(TASKS_KEY, [{ id: 'a', title: 'theirs' }], [{ id: 'a', title: 'theirs' }] as Row[], [{ ...state[0], title: 'mine' }]);
  assert.equal(next[0].title, 'mine');
  const [change] = tracker.collect(TASKS_KEY, next);
  assert.deepEqual(change.type === 'update' && change.base, { title: 'a' });
});

test('an edit to a record someone deleted is not turned into a new record', () => {
  const { tracker, state } = start(rows('a', 'b'));
  const next = tracker.applyExternal(TASKS_KEY, rows('b'), rows('b'), [{ ...state[0], title: 'mine' }, state[1]]);
  assert.deepEqual(next.map(row => row.id).sort(), ['a', 'b']);
  assert.deepEqual(tracker.collect(TASKS_KEY, next).filter(change => change.type !== 'move').map(change => change.type), ['update']);
});

test('settings are patched field by field', () => {
  const tracker = new WorkspaceChangeTracker();
  const state = tracker.applyExternal<Record<string, unknown>>(PREFERENCES_KEY, {}, { a: 1, b: 2 }, {});
  assert.deepEqual(tracker.collect(PREFERENCES_KEY, { ...state, b: 3 }), [{ type: 'patch', key: PREFERENCES_KEY, set: { b: 3 }, unset: [] }]);
});

test('every sanitizer keeps fields from a newer version', () => {
  const future = { future: { deep: true } };
  const lanes = sanitizeTimelineSwimlanes([{ id: 'p', name: 'P', ...future }]);
  const results: unknown[] = [
    lanes[0],
    sanitizePeople([{ id: 'x', name: 'X', kind: 'agentic', ...future }])[0],
    sanitizeStatusColumns([{ id: 'c', title: 'C', ...future }], [])[0],
    sanitizeMilestones([{ id: 'm', title: 'M', projectIds: ['p'], endDate: '2026-01-01', ...future }], lanes)[0],
    sanitizeTasks([{ id: 't', title: 'T', ...future }], lanes)[0],
  ];
  results.forEach(result => assert.deepEqual((result as Row).future, { deep: true }));
  const tracker = new WorkspaceChangeTracker();
  const stored = [{ id: 'x', name: 'X', role: 'R', kind: 'human', ...future }];
  tracker.applyExternal(PEOPLE_KEY, stored, sanitizePeople(stored) as unknown as Row[], []);
  const [change] = tracker.collect(PEOPLE_KEY, [{ id: 'x', name: 'Y', role: 'R', kind: 'human' }]);
  assert.ok(change.type === 'update' && !change.unset.includes('future'));
});

test('agent preferences are saved as single fields and can be cleared', () => {
  const stored = [{ id: 'agent-1', name: 'Edgar', role: 'Engineer', kind: 'agentic', color: '#fff', modelPreference: 'gpt-5', preferredSkills: ['tdd'] }];
  const tracker = new WorkspaceChangeTracker();
  const [edgar] = tracker.applyExternal<Row[]>(PEOPLE_KEY, stored, sanitizePeople(stored) as unknown as Row[], []);
  assert.deepEqual(tracker.collect(PEOPLE_KEY, [edgar]), []);
  const { modelPreference: _model, ...rest } = edgar;
  const [change] = tracker.collect(PEOPLE_KEY, [{ ...rest, preferredSkills: ['tdd', 'research'] }]);
  assert.deepEqual(change.type === 'update' && [change.set, change.unset], [{ preferredSkills: ['tdd', 'research'] }, ['modelPreference']]);
});
