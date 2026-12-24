const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const StoreModule = require('electron-store');
const { ABANDONED_TEMP_FILE_AGE_MS, createWorkspaceStorageService } = require('./workspace-storage-service.cjs');

const Store = StoreModule.default || StoreModule;
const TASKS = 'omvra.tasks.v1';
const PEOPLE = 'omvra.people.v1';
const PREFERENCES = 'omvra.preferences.v1';

function setup(t, tasks = []) {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'omvra-storage-'));
  t.after(() => fs.rmSync(cwd, { recursive: true, force: true }));
  const backend = new Store({ name: 'workspace', cwd });
  backend.set(TASKS, tasks);
  return { cwd, backend, storage: createWorkspaceStorageService(backend) };
}
const update = (id, set, base = {}, unset = []) => ({ type: 'update', key: TASKS, id, set, unset, base });
const ids = storage => storage.get(TASKS).map(task => task.id);

test('an update writes only named fields, keeps unknown ones and raises the revision', t => {
  const { storage } = setup(t, [{ id: 'a', title: 'Old', future: { x: 1 }, __mcpRevision: 4 }, { id: 'b', title: 'B' }]);
  const result = storage.applyChanges([update('a', { title: 'New' }, { title: 'Old' })]);
  assert.deepEqual(storage.get(TASKS), [{ id: 'a', title: 'New', future: { x: 1 }, __mcpRevision: 5 }, { id: 'b', title: 'B' }]);
  assert.deepEqual(result.revisions, { [TASKS]: { a: 5 } });
});

test('a field changed by someone else is a conflict; other fields still save', t => {
  const { storage } = setup(t, [{ id: 'a', title: 'Agent', notes: 'n', __mcpRevision: 2 }]);
  const result = storage.applyChanges([update('a', { title: 'Mine', notes: 'mine' }, { title: 'Old', notes: 'n' })]);
  assert.equal(storage.get(TASKS)[0].title, 'Agent');
  assert.equal(storage.get(TASKS)[0].notes, 'mine');
  assert.deepEqual(result.conflicts.map(({ id, reason, fields }) => ({ id, reason, fields })), [{ id: 'a', reason: 'changed', fields: ['title'] }]);
});

test('the interface cannot set fields the main process owns', t => {
  const { storage } = setup(t, [{ id: 'a', __mcpRevision: 7 }]);
  storage.applyChanges([update('a', { __mcpRevision: 1, mcpLastActor: 'x' })]);
  assert.deepEqual(storage.get(TASKS), [{ id: 'a', __mcpRevision: 7 }]);
});

test('sending the same batch twice changes nothing the second time', t => {
  const { storage } = setup(t, [{ id: 'a', title: 'A' }, { id: 'b' }, { id: 'c' }]);
  const batch = [
    { type: 'delete', key: TASKS, id: 'c', expectedRevision: 0 },
    { type: 'create', key: TASKS, record: { id: 'n', title: 'N' }, afterId: null },
    update('a', { title: 'A2' }, { title: 'A' }),
    { type: 'move', key: TASKS, id: 'b', afterId: 'n' },
  ];
  storage.applyChanges(batch);
  const once = storage.get(TASKS);
  assert.deepEqual(ids(storage), ['n', 'b', 'a']);
  const again = storage.applyChanges(batch);
  assert.deepEqual(storage.get(TASKS), once);
  assert.deepEqual([again.changedKeys, again.conflicts], [[], []]);
});

test('a delete does not beat a newer edit, and an edit does not revive a deleted record', t => {
  const { storage } = setup(t, [{ id: 'a', __mcpRevision: 3 }]);
  const result = storage.applyChanges([
    { type: 'delete', key: TASKS, id: 'a', expectedRevision: 2 },
    update('gone', { title: 'x' }),
  ]);
  assert.deepEqual(ids(storage), ['a']);
  assert.deepEqual(result.conflicts.map(item => item.reason), ['changed-before-delete', 'deleted']);
});

test('a new record or move whose neighbour is gone stays in the list', t => {
  const { storage } = setup(t, [{ id: 'a' }, { id: 'b' }]);
  storage.applyChanges([
    { type: 'create', key: TASKS, record: { id: 'n' }, afterId: 'gone' },
    { type: 'move', key: TASKS, id: 'a', afterId: 'gone' },
  ]);
  assert.deepEqual(ids(storage), ['a', 'b', 'n']);
});

test('several keys are one write, and documents keep unknown settings', t => {
  const { backend, storage } = setup(t);
  backend.set(PREFERENCES, { updateChannel: 'stable', future: true });
  let writes = 0;
  backend.onDidAnyChange(() => { writes += 1; });
  const result = storage.applyChanges([
    { type: 'patch', key: PREFERENCES, set: { updateChannel: 'rc' }, unset: [] },
    { type: 'create', key: PEOPLE, record: { id: 'p', name: 'P' }, afterId: null },
  ]);
  assert.equal(writes, 1);
  assert.deepEqual(storage.get(PREFERENCES), { updateChannel: 'rc', future: true });
  assert.deepEqual(result.documents[PREFERENCES], { updateChannel: 'rc', future: true });
});

test('invalid changes are refused before anything is written', t => {
  const { storage } = setup(t, [{ id: 'a', title: 'A' }]);
  const bad = [
    { type: 'update', key: 'omvra.mcp.audit.v1', id: 'a', set: {}, unset: [] },
    { type: 'delete', key: TASKS },
    { type: 'patch', key: TASKS, set: {}, unset: [] },
    { type: 'update', key: TASKS, id: 'a', set: {}, unset: ['constructor'] },
    { type: 'replace', key: TASKS, value: [{}] },
  ];
  for (const change of bad) {
    assert.throws(() => storage.applyChanges([update('a', { title: 'B' }, { title: 'A' }), change]), { code: 'WORKSPACE_CHANGE_INVALID' });
  }
  assert.equal(storage.get(TASKS)[0].title, 'A');
});

test('a failed write is reported, leaves the file alone and works on retry', t => {
  const { backend } = setup(t, [{ id: 'a', title: 'A' }]);
  let fail = true;
  const flaky = Object.create(backend, {
    store: {
      get: () => backend.store,
      set: value => { if (fail) throw Object.assign(new Error('full'), { code: 'ENOSPC' }); backend.store = value; },
    },
    path: { get: () => backend.path },
  });
  const storage = createWorkspaceStorageService(flaky);
  const change = update('a', { title: 'B' }, { title: 'A' });
  assert.throws(() => storage.applyChanges([change]), { code: 'ENOSPC' });
  assert.equal(storage.getLastSaveError().code, 'ENOSPC');
  assert.equal(backend.get(TASKS)[0].title, 'A');
  fail = false;
  storage.applyChanges([change]);
  assert.equal(storage.getLastSaveError(), null);
  assert.equal(backend.get(TASKS)[0].title, 'B');
});

test('usage reports the real file size', t => {
  const { backend, storage } = setup(t, [{ id: 'a' }]);
  assert.equal(storage.getUsage().workspaceBytes, fs.statSync(backend.path).size);
});

test('only old temporary copies are removed, and only when the main file is readable', t => {
  const { cwd, backend } = setup(t, [{ id: 'a' }]);
  const name = path.basename(backend.path);
  const files = {
    old: `${name}.tmp-1234567890abcdef`,
    fresh: `${name}.tmp-1234567890abcde0`,
    unrelated: `${name}.tmp-keep-me`,
    otherStore: 'other.json.tmp-1234567890abcdef',
  };
  Object.values(files).forEach(file => fs.writeFileSync(path.join(cwd, file), '{}'));
  const later = Date.now() + ABANDONED_TEMP_FILE_AGE_MS + 1000;
  fs.utimesSync(path.join(cwd, files.fresh), later / 1000, later / 1000);
  const storage = createWorkspaceStorageService(backend, { now: () => later });

  const readable = fs.readFileSync(backend.path);
  fs.writeFileSync(backend.path, '{"cut off');
  assert.deepEqual(storage.removeAbandonedTempFiles(), []);
  fs.writeFileSync(backend.path, readable);
  assert.deepEqual(storage.removeAbandonedTempFiles(), [files.old]);
  assert.deepEqual(fs.readdirSync(cwd).sort(), [name, files.fresh, files.unrelated, files.otherStore].sort());
});
