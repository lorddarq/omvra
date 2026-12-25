const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { gunzipSync, gzipSync } = require('node:zlib');
const { createHash } = require('node:crypto');
const { spawnSync } = require('node:child_process');
const { createWorkspaceFolderService } = require('./workspace-folder.cjs');
const { createWorkspaceStorageService } = require('./workspace-storage-service.cjs');
const { createWorkspaceSyncService } = require('./workspace-sync.cjs');
const { copiesToRemove, copyName, lineage, parseCopyName, trimHistory } = require('../domain/workspace-copies.cjs');
const { mergeWorkspaces } = require('../domain/workspace-merge.cjs');

const TASKS = 'omvra.tasks.v1';
const quiet = { warn() {}, error() {}, log() {} };

function memoryStore(file, values) {
  const listeners = new Set();
  const write = entries => {
    const changedKeys = new Set();
    for (const [key, value] of Object.entries(entries)) { if (value === undefined) delete values[key]; else values[key] = structuredClone(value); changedKeys.add(key); }
    listeners.forEach(listener => listener({ changedKeys, read: key => values[key], readPrevious: () => undefined }));
  };
  return createWorkspaceStorageService({
    path: file,
    databasePath: undefined,
    read: key => values[key],
    get: key => structuredClone(values[key]),
    set: (key, value) => write({ [key]: value }),
    setMany: write,
    delete: key => write({ [key]: undefined }),
    onDidChangeKeys: listener => { listeners.add(listener); return () => listeners.delete(listener); },
  });
}

/** One computer with its own app data. `skew` makes its clock wrong. */
function computer(world, name, { tasks = [], values = {}, skew = 0, ...options } = {}) {
  const dataFolder = path.join(world.root, name);
  fs.mkdirSync(path.join(dataFolder, 'omvra-store'), { recursive: true });
  const store = memoryStore(path.join(dataFolder, 'omvra-store.json'), { [TASKS]: tasks, 'omvra.swimlanes.v1': [{ id: 'p', name: 'Project' }], ...values });
  const now = () => new Date(world.time += 1000);
  const clock = () => new Date(now().getTime() + skew);
  const flags = { agent: false, editing: false, upload: 'unknown' };
  const folder = createWorkspaceFolderService({ store, dataFolder, logger: quiet, timeoutMs: 1000, now: clock });
  const make = () => createWorkspaceSyncService({
    store, carrier: folder.carrier, computerName: name, home: `/Users/${name}`, now: clock, quietMs: 60_000, logger: quiet,
    isAgentRunning: async () => flags.agent, isEditing: async () => flags.editing, uploadStatus: async () => flags.upload, ...options,
  });
  let sync = make();
  world.after.push(() => sync.stop());
  return {
    name, store, folder, flags, dataFolder,
    get sync() { return sync; },
    restart() { sync.stop(); sync = make(); },
    tasks: () => store.get(TASKS),
    task: id => store.get(TASKS).find(task => task.id === id),
    add: task => store.setMany({ [TASKS]: [...store.get(TASKS), { __mcpRevision: 1, ...task }] }),
    edit: (id, fields) => store.setMany({ [TASKS]: store.get(TASKS).map(task => (task.id === id ? { ...task, ...fields, __mcpRevision: (task.__mcpRevision || 0) + 1 } : task)) }),
    async join(shared) {
      const first = await folder.link({ path: shared });
      const result = first.code === 'CONFIRM_REPLACE' ? await folder.link({ path: shared, replaceWorkspaceId: first.workspaceId }) : first;
      assert.equal(result.ok, true);
      await sync.linkChanged({ created: !result.backupPath });
    },
  };
}

function setUp(t) {
  const world = { root: fs.mkdtempSync(path.join(os.tmpdir(), 'omvra-sync-')), time: Date.parse('2026-12-24T10:00:00Z'), after: [] };
  world.shared = path.join(world.root, 'Shared');
  fs.mkdirSync(world.shared);
  t.after(() => { world.after.forEach(stop => stop()); fs.chmodSync(world.shared, 0o700); fs.rmSync(world.root, { recursive: true, force: true }); });
  world.copies = () => fs.readdirSync(path.join(world.shared, 'copies')).map(parseCopyName).filter(Boolean).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  world.file = copy => path.join(world.shared, 'copies', copy.name);
  return world;
}

async function twoComputers(t, options = {}) {
  const world = setUp(t);
  const a = computer(world, 'anna', { tasks: [{ id: 't1', title: 'One', status: 'open', swimlaneId: 'p', __mcpRevision: 1 }], ...options.a });
  const b = computer(world, 'ben', { tasks: [{ id: 'old', title: 'Work Ben had before' }], ...options.b });
  await a.join(world.shared);
  await b.join(world.shared);
  return { world, a, b };
}

test('joining a folder loads its work, keeps a backup, and hides this computer\'s own paths', async t => {
  const { world, a, b } = await twoComputers(t, { a: { values: {
    'omvra.preferences.v1': { mcpAccessToken: 'secret-token' },
    'omvra.goals.v1': [{ id: 'g', title: 'Goal', inputs: [{ id: 'i', kind: 'file', ref: '/Users/anna/Documents/plan.md' }] }],
  } } });
  assert.deepEqual(b.tasks().map(task => task.id), ['t1']);
  assert.equal(b.sync.describe().loadPending, false);
  assert.equal(fs.readdirSync(path.join(b.dataFolder, 'omvra-store')).filter(name => name.startsWith('before-link-')).length, 1);
  assert.equal(b.store.get('omvra.goals.v1')[0].inputs[0].ref, '/Users/ben/Documents/plan.md');
  const text = world.copies().map(copy => gunzipSync(fs.readFileSync(world.file(copy))).toString()).join('');
  assert.doesNotMatch(text, /secret-token|Users\/anna/);
});

test('ten switches between two computers lose nothing and ask nothing', async t => {
  const { world, a, b } = await twoComputers(t);
  for (let turn = 0; turn < 10; turn += 1) {
    const here = turn % 2 ? b : a;
    await here.sync.sync();
    here.add({ id: `turn-${turn}`, title: `Turn ${turn}`, status: 'open' });
    here.edit('t1', { notes: `Edited in turn ${turn}` });
    await here.sync.publishNow();
  }
  await a.sync.sync();
  await b.sync.sync();
  for (const side of [a, b]) {
    assert.deepEqual(side.tasks().map(task => task.id), ['t1', ...Array.from({ length: 10 }, (_, turn) => `turn-${turn}`)]);
    assert.equal(side.task('t1').notes, 'Edited in turn 9');
    assert.equal(side.sync.describe().choices, 0);
    assert.equal(side.sync.describe().state, 'saved');
  }
  const before = world.copies().length;
  await a.sync.sync(); await b.sync.sync(); await a.sync.sync();
  assert.equal(world.copies().length, before, 'nothing new is published when nothing changed');
});

test('opening the second computer too early keeps both sides once the first one\'s work arrives', async t => {
  const { world, a, b } = await twoComputers(t);
  a.add({ id: 'from-a', title: 'Made on A' });
  a.edit('t1', { status: 'done' });
  await a.sync.publishNow();
  const late = world.file(world.copies().at(-1));
  fs.renameSync(late, path.join(world.root, 'on-its-way'));

  await b.sync.sync();
  b.add({ id: 'from-b', title: 'Made on B' });
  b.edit('t1', { notes: 'Written on B' });
  await b.sync.publishNow();

  fs.renameSync(path.join(world.root, 'on-its-way'), late);
  await b.sync.sync();
  await a.sync.sync();
  await b.sync.sync();
  for (const side of [a, b]) {
    assert.deepEqual(side.tasks().map(task => task.id).sort(), ['from-a', 'from-b', 't1']);
    assert.equal(side.task('t1').status, 'done');
    assert.equal(side.task('t1').notes, 'Written on B');
    assert.equal(side.task('t1').__mcpRevision, 3, 'above both sides, so an agent with either old version is refused');
    assert.equal(side.sync.describe().choices, 0);
  }
  assert.deepEqual(a.tasks(), b.tasks());
});

test('work an agent finishes on one computer and work done on the other are both kept', async t => {
  const { a, b } = await twoComputers(t);
  a.flags.agent = true;
  await b.sync.sync();
  b.edit('t1', { title: 'Renamed on B' });
  await b.sync.publishNow();
  await a.sync.sync();
  assert.equal(a.task('t1').title, 'One', 'nothing is loaded under a running agent');
  assert.equal(a.sync.describe().state, 'ready');
  assert.equal(a.sync.describe().hold, 'agent');
  a.edit('t1', { completionDescription: 'The agent finished', status: 'under-review' });
  a.flags.agent = false;
  await a.sync.sync();
  await b.sync.sync();
  for (const side of [a, b]) assert.deepEqual([side.task('t1').title, side.task('t1').status, side.task('t1').completionDescription], ['Renamed on B', 'under-review', 'The agent finished']);
});

test('nothing is loaded while the person has unsaved work', async t => {
  const { a, b } = await twoComputers(t);
  a.edit('t1', { title: 'New title' });
  await a.sync.publishNow();
  b.flags.editing = true;
  await b.sync.sync();
  assert.equal(b.task('t1').title, 'One');
  assert.equal(b.sync.describe().hold, 'editing');
  b.flags.editing = false;
  await b.sync.sync();
  assert.equal(b.task('t1').title, 'New title');
});

test('the same text changed on both computers is one question, and the version not chosen is kept', async t => {
  const { world, a, b } = await twoComputers(t);
  a.edit('t1', { notes: 'Anna wrote this' });
  b.edit('t1', { notes: 'Ben wrote this' });
  await a.sync.publishNow();
  await b.sync.publishNow();
  await a.sync.sync(); await b.sync.sync(); await a.sync.sync();
  assert.deepEqual(a.tasks(), b.tasks());
  const [question] = a.sync.choices();
  assert.equal(a.sync.choices().length, 1);
  assert.deepEqual(question.versions, [{ text: 'Anna wrote this', computer: 'anna' }, { text: 'Ben wrote this', computer: 'ben' }]);
  assert.equal(b.sync.choices().length, 1, 'it can be answered on either computer');
  assert.deepEqual(a.sync.choose({ id: question.id, version: 1 }), { ok: true, remaining: 0 });
  assert.equal(a.sync.choose({ id: question.id, version: 0 }).ok, false, 'answering twice changes nothing');
  await a.sync.publishNow();
  await b.sync.sync();
  assert.equal(b.task('t1').notes, 'Ben wrote this');
  assert.equal(b.sync.choices().length, 0);
  assert.equal(b.store.get('omvra.workspaceChoices.v1')[0].versions[0].text, 'Anna wrote this');
  assert.match(b.task('t1').comments.at(-1).content, /description, from anna:\n\nAnna wrote this$/, 'the other text is where a person looks');
  const shown = await b.sync.preview({ path: world.shared ?? world.folder, workspaceId: undefined });
  assert.ok(shown.here.tasks > 0);
  assert.ok(world.copies().length < 12);
});

test('a delete never beats an edit, and a plain delete stays deleted', async t => {
  const { a, b } = await twoComputers(t, { a: { tasks: [{ id: 't1', title: 'One', swimlaneId: 'p' }, { id: 't2', title: 'Two' }], values: { 'omvra.swimlanes.v1': [{ id: 'p', name: 'Project' }, { id: 'q', name: 'Other' }] } } });
  a.store.setMany({ [TASKS]: [], 'omvra.swimlanes.v1': [{ id: 'q', name: 'Other' }] });
  b.edit('t1', { title: 'Still needed' });
  await a.sync.publishNow();
  await b.sync.publishNow();
  await a.sync.sync(); await b.sync.sync();
  for (const side of [a, b]) {
    assert.deepEqual(side.tasks().map(task => task.title), ['Still needed']);
    assert.ok(side.store.get('omvra.swimlanes.v1').some(project => project.id === 'p'), 'its project comes back with it');
  }
});

test('late, repeated, damaged and not-downloaded copies', async t => {
  const { world, a, b } = await twoComputers(t);
  const folder = path.join(world.shared, 'copies');
  a.edit('t1', { title: 'Second' });
  await a.sync.publishNow();
  const second = world.copies().at(-1);
  a.edit('t1', { title: 'Third' });
  await a.sync.publishNow();
  const third = world.copies().at(-1);

  const whole = fs.readFileSync(world.file(third));
  fs.writeFileSync(world.file(third), whole.subarray(0, whole.length - 20));
  await b.sync.sync();
  assert.equal(b.task('t1').title, 'Second', 'the newest undamaged copy is used');
  assert.equal(b.sync.describe().damagedCopies, 1);

  fs.unlinkSync(world.file(third));
  fs.writeFileSync(path.join(folder, `.${third.name}.icloud`), 'placeholder');
  await b.sync.sync();
  assert.equal(b.sync.describe().state, 'waiting');
  assert.equal(b.task('t1').title, 'Second');

  fs.writeFileSync(world.file(third), whole);
  fs.writeFileSync(path.join(folder, `${second.name.replace('.omvra', ' 2.omvra')}`), 'a sync service made this');
  await b.sync.sync();
  assert.equal(b.task('t1').title, 'Third');
  assert.equal(b.sync.describe().unknownFiles, 1, 'reported, not opened or deleted');
  assert.ok(fs.existsSync(path.join(folder, second.name.replace('.omvra', ' 2.omvra'))));

  b.edit('t1', { title: 'Fourth' });
  await b.sync.publishNow();
  await b.sync.sync();
  assert.equal(b.task('t1').title, 'Fourth', 'an old copy that is seen again changes nothing');
});

test('a folder from a newer version is read, never written, and keeps its fields', async t => {
  const { world, a, b } = await twoComputers(t);
  const last = world.copies().at(-1);
  const content = JSON.parse(gunzipSync(fs.readFileSync(world.file(last))));
  content.id = 'abcdefabcdef';
  content.parents = [last.id];
  content.formatVersion = 2;
  content.values[TASKS][0].futureField = { kept: true };
  content.values['omvra.future.v1'] = [{ id: 'x' }];
  const bytes = gzipSync(JSON.stringify(content));
  const name = copyName({ createdAt: '2026-12-24T12:00:00.000Z', id: content.id, computerId: last.computerId, parents: content.parents, hash: createHash('sha256').update(bytes).digest('hex') }).replace(/^v1_/, 'v2_');
  fs.writeFileSync(path.join(world.shared, 'copies', name), bytes);
  const before = fs.readdirSync(path.join(world.shared, 'copies'));
  await b.sync.sync();
  assert.deepEqual(b.tasks()[0].futureField, { kept: true });
  b.edit('t1', { title: 'Changed here' });
  await b.sync.sync();
  await b.sync.publishNow();
  assert.equal(b.sync.describe().state, 'newer');
  assert.deepEqual(b.tasks()[0].futureField, { kept: true });
  assert.deepEqual(fs.readdirSync(path.join(world.shared, 'copies')), before, 'nothing in the folder changed');
  assert.ok(a);
});

test('data this version does not know travels on in the same format', async t => {
  const { world, a, b } = await twoComputers(t);
  const last = world.copies().at(-1);
  const content = JSON.parse(gunzipSync(fs.readFileSync(world.file(last))));
  Object.assign(content, { id: 'abcdefabcdef', parents: [last.id] });
  content.values['omvra.future.v1'] = [{ id: 'x' }];
  const bytes = gzipSync(JSON.stringify(content));
  fs.writeFileSync(path.join(world.shared, 'copies', copyName({ createdAt: '2026-12-24T12:00:00.000Z', id: content.id, computerId: last.computerId, parents: [last.id], hash: createHash('sha256').update(bytes).digest('hex') })), bytes);
  await b.sync.sync();
  b.restart();
  await b.sync.sync();
  b.edit('t1', { title: 'Changed here' });
  await b.sync.publishNow();
  const sent = world.copies().find(copy => copy.parents.includes('abcdefabcdef'));
  assert.deepEqual(JSON.parse(gunzipSync(fs.readFileSync(world.file(sent)))).values['omvra.future.v1'], [{ id: 'x' }]);
  assert.ok(a);
});

test('closing between sending a copy and noting it does not look like someone else\'s work', async t => {
  const { a, b } = await twoComputers(t);
  const stateFile = path.join(a.dataFolder, 'omvra-store', 'folder-copies.json');
  const before = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
  a.edit('t1', { notes: 'First' });
  await a.sync.publishNow();
  const after = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
  fs.writeFileSync(stateFile, JSON.stringify({ ...before, graph: after.graph, unsent: [{ ...after.lastSaved, digest: after.parents[0].digest }] }));
  a.edit('t1', { notes: 'Second' });
  a.restart();
  await a.sync.sync();
  await b.sync.sync();
  assert.equal(a.sync.describe().choices, 0);
  assert.equal(b.task('t1').notes, 'Second');
});

/** Stops a computer's app after the work is saved and before the record of loaded copies is. */
async function stopWhileLoading(t, side) {
  let saved = false;
  const listen = side.store.onDidChangeKeys(change => { if (change.changedKeys.has('omvra.loadedCopy.v1')) saved = true; });
  const rename = fs.promises.rename;
  const mock = t.mock.method(fs.promises, 'rename', async (from, to) => {
    if (saved && String(to).startsWith(side.dataFolder)) throw Object.assign(new Error('The app stopped.'), { code: 'STOPPED' });
    return rename(from, to);
  });
  await side.sync.sync();
  side.sync.stop();
  mock.mock.restore();
  listen();
  assert.ok(saved, 'the work was saved before the app stopped');
  side.restart();
}

test('stopping while a copy is loaded does not combine it twice', async t => {
  const { a, b } = await twoComputers(t);
  a.edit('t1', { timeSpentMinutes: 10 });
  await a.sync.publishNow();
  await b.sync.sync();
  a.edit('t1', { timeSpentMinutes: 40, tags: ['a'] });
  await a.sync.publishNow();
  b.edit('t1', { timeSpentMinutes: 25, tags: ['b'] });
  await stopWhileLoading(t, b);
  assert.equal(b.task('t1').timeSpentMinutes, 55);
  await b.sync.sync();
  await a.sync.sync();
  for (const side of [a, b]) {
    assert.equal(side.task('t1').timeSpentMinutes, 55);
    assert.deepEqual(side.task('t1').tags, ['a', 'b']);
  }
});

test('stopping during the first load after linking keeps work saved before the next start', async t => {
  const world = setUp(t);
  const a = computer(world, 'anna', { tasks: [{ id: 't1', title: 'One', swimlaneId: 'p' }] });
  const b = computer(world, 'ben');
  await a.join(world.shared);
  const first = await b.folder.link({ path: world.shared });
  assert.equal((await b.folder.link({ path: world.shared, replaceWorkspaceId: first.workspaceId })).ok, true);
  await stopWhileLoading(t, b);
  b.add({ id: 'agent', title: 'Added by an agent while Omvra was closed' });
  await b.sync.sync();
  assert.equal(b.sync.describe().loadPending, false);
  assert.deepEqual(b.tasks().map(task => task.id).sort(), ['agent', 't1']);
  await b.sync.publishNow();
  await a.sync.sync();
  assert.ok(a.task('agent'));
});

/** Ben as a real process with a real store on disk. `kill` stops it between saving the work and the record. */
function runBen(world, { database, link = false, minutes, kill = false }) {
  const script = `
    const fs = require('node:fs');
    const load = name => require(${JSON.stringify(__dirname)} + '/' + name);
    const Store = require('electron-store');
    const { openWorkspace } = load('workspace-open.cjs');
    const { createWorkspaceFolderService } = load('workspace-folder.cjs');
    const { createWorkspaceSyncService } = load('workspace-sync.cjs');
    const options = JSON.parse(process.argv[1]);
    const logger = { log() {}, warn() {}, error() {} };
    (async () => {
      const { store, storage, close } = openWorkspace({ Store, directory: options.directory, name: 'omvra-store', allowMove: options.database, logger });
      const folder = createWorkspaceFolderService({ store, dataFolder: options.directory, logger });
      const sync = createWorkspaceSyncService({ store, carrier: folder.carrier, computerName: 'ben', logger });
      if (options.link) {
        const first = await folder.link({ path: options.shared });
        await folder.link({ path: options.shared, replaceWorkspaceId: first.workspaceId });
      }
      if (options.minutes) store.set('omvra.tasks.v1', store.get('omvra.tasks.v1').map(task => ({ ...task, timeSpentMinutes: options.minutes })));
      if (options.kill) {
        let saved = false;
        store.onDidChangeKeys(change => { if (change.changedKeys.has('omvra.loadedCopy.v1')) saved = true; });
        const rename = fs.promises.rename;
        fs.promises.rename = (from, to) => { if (saved && String(to).endsWith('folder-copies.json')) process.kill(process.pid, 'SIGKILL'); return rename(from, to); };
      }
      await sync.sync();
      sync.stop();
      console.log(JSON.stringify({ storage, minutes: store.get('omvra.tasks.v1')[0].timeSpentMinutes }));
      close();
    })().catch(error => { console.error(error); process.exit(1); });`;
  const directory = path.join(world.root, 'ben-process');
  fs.mkdirSync(directory, { recursive: true });
  const child = spawnSync(process.execPath, ['-e', script, JSON.stringify({ directory, shared: world.shared, database, link, minutes, kill })], { encoding: 'utf8', cwd: path.join(__dirname, '../..'), timeout: 30_000 });
  if (kill) { assert.equal(child.signal, 'SIGKILL', child.stderr); return null; }
  assert.equal(child.status, 0, child.stderr);
  return JSON.parse(child.stdout.trim().split('\n').at(-1));
}

for (const database of [true, false]) test(`killing the app while it loads a copy counts nothing twice (${database ? 'database' : 'JSON file'})`, async t => {
  const world = setUp(t);
  const a = computer(world, 'anna', { tasks: [{ id: 't1', title: 'One', swimlaneId: 'p', timeSpentMinutes: 10 }] });
  await a.join(world.shared);
  assert.deepEqual(runBen(world, { database, link: true }), { storage: database ? 'database' : 'json', minutes: 10 });
  a.edit('t1', { timeSpentMinutes: 40 });
  await a.sync.publishNow();
  runBen(world, { database, minutes: 25, kill: true });
  assert.equal(runBen(world, { database }).minutes, 55);
  await a.sync.sync();
  assert.equal(a.task('t1').timeSpentMinutes, 55);
});

test('joining the same workspace again still starts over from the folder', async t => {
  const { world, a, b } = await twoComputers(t);
  await b.folder.unlink();
  await b.sync.linkChanged();
  b.edit('t1', { title: 'Changed while unlinked' });
  a.edit('t1', { notes: 'Newer' });
  await a.sync.publishNow();
  await b.join(world.shared);
  assert.deepEqual([b.task('t1').title, b.task('t1').notes], ['One', 'Newer']);
});

test('a full, read-only or missing folder is said plainly, and the work is sent later', async t => {
  const { world, a, b } = await twoComputers(t);
  fs.chmodSync(path.join(world.shared, 'copies'), 0o500);
  a.edit('t1', { title: 'Offline work' });
  await a.sync.publishNow();
  assert.equal(a.sync.describe().state, 'read-only');
  assert.equal(a.sync.describe().safeToSwitch, false);
  fs.chmodSync(path.join(world.shared, 'copies'), 0o700);
  fs.renameSync(world.shared, `${world.shared}-away`);
  await a.sync.sync();
  assert.equal(a.sync.describe().state, 'not-found');
  assert.ok(!fs.existsSync(world.shared), 'a missing folder is not created again');
  fs.renameSync(`${world.shared}-away`, world.shared);
  await a.sync.sync();
  await b.sync.sync();
  assert.equal(b.task('t1').title, 'Offline work');
});

test('a folder that answers slowly is waited for once, and nothing is lost or asked', async t => {
  const { world, a, b } = await twoComputers(t);
  const copyFile = fs.promises.copyFile;
  let calls = 0;
  let release;
  const slow = new Promise(resolve => { release = resolve; });
  t.mock.method(fs.promises, 'copyFile', async (...args) => { calls += 1; await slow; return copyFile(...args); });
  a.edit('t1', { notes: 'Slowly sent' });
  await a.sync.sync();
  assert.equal(a.sync.describe().state, 'failed');
  a.edit('t1', { notes: 'Changed while waiting' });
  await a.sync.sync();
  assert.equal(calls, 1, 'a second copy is not started behind the first');
  release();
  await new Promise(resolve => { setTimeout(resolve, 100); });
  await a.sync.sync();
  await b.sync.sync();
  assert.equal(b.task('t1').notes, 'Changed while waiting');
  assert.equal(a.sync.describe().choices + b.sync.describe().choices, 0);
  assert.ok(world.copies().length >= 3);
});

test('a wrong clock on one computer changes nothing about which work is newer', async t => {
  const { a, b } = await twoComputers(t, { b: { skew: -3 * 24 * 60 * 60 * 1000 } });
  a.edit('t1', { title: 'From A' });
  await a.sync.publishNow();
  await b.sync.sync();
  b.edit('t1', { title: 'From B, later' });
  await b.sync.publishNow();
  await a.sync.sync();
  assert.equal(a.task('t1').title, 'From B, later');
  assert.equal(a.sync.describe().choices, 0);
});

test('"uploaded" needs the system to say so, for the last copy', async t => {
  const { a } = await twoComputers(t);
  await a.sync.sync();
  assert.deepEqual([a.sync.describe().state, a.sync.describe().safeToSwitch], ['saved', false]);
  a.flags.upload = 'uploading';
  await a.sync.sync();
  assert.equal(a.sync.describe().safeToSwitch, false);
  a.flags.upload = 'uploaded';
  await a.sync.sync();
  assert.deepEqual([a.sync.describe().state, a.sync.describe().safeToSwitch], ['uploaded', true]);
  a.edit('t1', { title: 'One more thing' });
  assert.deepEqual([a.sync.describe().state, a.sync.describe().safeToSwitch], ['saving', false]);
});

const pause = ms => new Promise(resolve => { setTimeout(resolve, ms); });
async function until(check) {
  for (let tries = 0; tries < 200 && !check(); tries += 1) await pause(10);
  assert.ok(check(), 'did not happen in time');
}

test('a copy goes out soon after the last change, but a busy agent does not send one per save', async t => {
  const world = setUp(t);
  const real = () => new Date();
  const a = computer(world, 'anna', { tasks: [{ id: 't1', title: 'One', swimlaneId: 'p' }], now: real, quietMs: 20, longestWaitMs: 100, betweenCopiesMs: 700 });
  await a.join(world.shared);
  const start = world.copies().length;
  const began = Date.now();
  for (let index = 0; Date.now() - began < 500; index += 1) { a.edit('t1', { notes: `Save ${index}` }); await pause(40); }
  assert.equal(world.copies().length, start, 'the last copy is too recent');
  a.edit('t1', { notes: 'The end' });
  await until(() => world.copies().length === start + 1);
  assert.ok(Date.now() - began >= 500);
  await until(() => a.sync.describe().state === 'saved');
  assert.equal(JSON.parse(gunzipSync(fs.readFileSync(world.file(world.copies().at(-1))))).values[TASKS][0].notes, 'The end');

  await pause(750);
  a.edit('t1', { notes: 'After a break' });
  const changed = Date.now();
  await until(() => world.copies().length === start + 2);
  assert.ok(Date.now() - changed < 600, 'the first change after a break does not wait for the limit');

  a.edit('t1', { notes: 'Leaving' });
  await a.sync.sync();
  assert.equal(world.copies().length, start + 3, 'leaving the app sends at once');
});

test('an upload is followed until it is confirmed, without waiting for the next regular check', async t => {
  let asked = 0;
  let answer = 'uploading';
  const { a } = await twoComputers(t, { a: { uploadCheckMs: 10, uploadStatus: async () => { asked += 1; return answer; } } });
  await until(() => asked >= 3);
  assert.equal(a.sync.describe().safeToSwitch, false);
  answer = 'uploaded';
  await until(() => a.sync.describe().safeToSwitch);
  const before = asked;
  await pause(60);
  assert.equal(asked, before, 'no more questions once it is confirmed');
});

test('a folder outside iCloud is not asked about again and again', async t => {
  let asked = 0;
  await twoComputers(t, { a: { uploadCheckMs: 5, uploadStatus: async () => { asked += 1; return 'not-synced'; } } });
  await pause(150);
  assert.ok(asked <= 6, `asked ${asked} times`);
});

test('clean-up keeps one copy an hour for a day', () => {
  const graph = {};
  const copies = Array.from({ length: 30 * 60 }, (_, minute) => {
    const id = minute.toString(16).padStart(12, '0');
    return graph[id] = { id, computerId: 'a', parents: minute ? [(minute - 1).toString(16).padStart(12, '0')] : [], createdAt: new Date(Date.parse('2026-12-23T06:00:00Z') + minute * 60_000).toISOString(), format: 1 };
  });
  const removed = new Set(copiesToRemove({ copies, graph, loaded: [copies.at(-1).id], now: new Date('2026-12-24T12:00:00Z') }).map(copy => copy.id));
  const left = copies.filter(copy => !removed.has(copy.id));
  const hours = new Set(left.map(copy => copy.createdAt.slice(0, 13)));
  for (let hour = 0; hour < 24; hour += 1) assert.ok(hours.has(new Date(Date.parse('2026-12-23T12:00:00Z') + hour * 3_600_000).toISOString().slice(0, 13)));
  assert.ok(left.length <= 10 + 24 + 7, `${left.length} copies left`);
});

const PREFERENCES = 'omvra.preferences.v1';
const SETTINGS = 'omvra.workspaceSettings.v1';
const prefer = (side, fields) => side.store.setMany({ [PREFERENCES]: { ...side.store.get(PREFERENCES), ...fields } });
const preferences = side => side.store.get(PREFERENCES);

test('the shared preferences travel, and every other one stays on its computer', async t => {
  const { world, a, b } = await twoComputers(t, {
    a: { values: { [PREFERENCES]: { skillFallback: 'stop', mcpAccessToken: 'secret-token', skillRoots: [{ root: '/private/skills' }], condensedUI: true, fieldFromTheFuture: 'private' } } },
    b: { values: { [PREFERENCES]: { mcpAccessToken: 'bens-token', condensedUI: false, autoArchivePolicy: { mode: 'on-completion', days: 1 } } } },
  });
  assert.equal(preferences(b).skillFallback, 'stop');
  assert.equal(preferences(b).autoArchivePolicy.mode, 'off', 'joining takes the folder\'s rules, also where they are the default');
  assert.deepEqual([preferences(b).mcpAccessToken, preferences(b).condensedUI, preferences(b).skillRoots], ['bens-token', false, undefined]);
  prefer(b, { markdownAppearance: { taskIndent: '2rem' }, executionLoadStatusIds: ['in-progress', 'under-review'], mcpAccessToken: 'new-token' });
  await b.sync.publishNow();
  await a.sync.sync();
  assert.equal(preferences(a).markdownAppearance.taskIndent, '2rem');
  assert.deepEqual(preferences(a).executionLoadStatusIds, ['in-progress', 'under-review']);
  assert.deepEqual([preferences(a).mcpAccessToken, preferences(a).condensedUI], ['secret-token', true]);
  const text = world.copies().map(copy => gunzipSync(fs.readFileSync(world.file(copy))).toString()).join('');
  assert.doesNotMatch(text, /secret-token|bens-token|new-token|private|condensedUI|mcpAccess|mcpPort/);
});

test('shared preferences changed on both computers are combined, and the later choice wins', async t => {
  const { a, b } = await twoComputers(t);
  prefer(a, { skillFallback: 'stop', autoArchivePolicy: { mode: 'after-completion', days: 30 } });
  prefer(b, { autoArchivePolicy: { mode: 'after-completion', days: 90 }, pipelineLoadStatusIds: ['open', 'later'] });
  await a.sync.publishNow(); await b.sync.publishNow();
  await a.sync.sync(); await b.sync.sync(); await a.sync.sync();
  for (const side of [a, b]) {
    assert.deepEqual([preferences(side).skillFallback, preferences(side).autoArchivePolicy.days, preferences(side).pipelineLoadStatusIds], ['stop', 90, ['open', 'later']]);
    assert.equal(side.sync.describe().choices, 0);
  }
  prefer(a, { skillFallback: 'chain' });
  await a.sync.publishNow(); await b.sync.sync();
  assert.equal(preferences(b).skillFallback, 'chain', 'going back to the default travels too');
});

test('a preference that stays here sends no copy', async t => {
  const { world, a } = await twoComputers(t);
  await a.sync.sync();
  const before = world.copies().length;
  prefer(a, { condensedUI: true, mcpPort: 1234 });
  assert.notEqual(a.sync.describe().state, 'saving');
  await a.sync.publishNow();
  assert.equal(world.copies().length, before);
});

test('computers linked before preferences were shared agree, and a choice beats a default', async t => {
  const { a, b } = await twoComputers(t);
  // What an older Omvra leaves: work in the folder, no shared record, its own preferences.
  for (const side of [a, b]) {
    side.sync.stop();
    const file = path.join(side.dataFolder, 'omvra-store', 'folder-copies.json');
    const saved = JSON.parse(fs.readFileSync(file, 'utf8'));
    fs.writeFileSync(file, JSON.stringify({ ...saved, parents: saved.parents.map(({ id }) => ({ id })) }));
    side.store.delete(SETTINGS);
  }
  b.store.setMany({ [PREFERENCES]: { skillFallback: 'stop' } });
  a.restart(); b.restart();
  await a.sync.sync(); await b.sync.sync(); await a.sync.sync();
  assert.deepEqual([preferences(a)?.skillFallback, preferences(b).skillFallback], ['stop', 'stop']);
});

test('after an update, choices an older version only passed on are used', async t => {
  const { a, b } = await twoComputers(t);
  prefer(a, { skillFallback: 'stop' });
  await a.sync.publishNow(); await b.sync.sync();
  b.sync.stop();
  const file = path.join(b.dataFolder, 'omvra-store', 'folder-copies.json');
  const saved = JSON.parse(fs.readFileSync(file, 'utf8'));
  fs.writeFileSync(file, JSON.stringify({ ...saved, extra: { [SETTINGS]: b.store.get(SETTINGS) } }));
  b.store.delete(SETTINGS);
  b.store.setMany({ [PREFERENCES]: { skillFallback: 'chain', markdownAppearance: { taskIndent: '3rem' } } });
  b.restart();
  await b.sync.sync(); await a.sync.sync();
  for (const side of [a, b]) assert.deepEqual([preferences(side).skillFallback, preferences(side).markdownAppearance.taskIndent], ['stop', '3rem']);
});

test('stopping before the preferences are saved does not undo the other computer\'s choice', async t => {
  const { a, b } = await twoComputers(t);
  prefer(a, { skillFallback: 'stop' });
  await a.sync.publishNow();
  await stopWhileLoading(t, b);
  // The database saved the record, but the settings file still holds the old preference.
  b.store.setMany({ [PREFERENCES]: { skillFallback: 'chain' } });
  await b.sync.sync(); await a.sync.sync();
  assert.deepEqual([preferences(a).skillFallback, preferences(b).skillFallback], ['stop', 'stop']);
});

test('shared preference defaults match the interface', () => {
  const { DEFAULTS } = require('../domain/workspace-settings.cjs');
  const { DEFAULT_MARKDOWN_APPEARANCE } = require('../../src/app/utils/markdownAppearance.ts');
  const { normalizeAutoArchivePolicy } = require('../domain/auto-archive.mjs');
  const { sanitizeSkillFallback } = require('../../src/app/utils/skillRoots.ts');
  assert.deepEqual(DEFAULTS.markdownAppearance, DEFAULT_MARKDOWN_APPEARANCE);
  assert.deepEqual(DEFAULTS.autoArchivePolicy, JSON.parse(JSON.stringify(normalizeAutoArchivePolicy())));
  assert.equal(DEFAULTS.skillFallback, sanitizeSkillFallback());
});

test('Goal schedules run on the chosen computer only', async t => {
  const { a, b } = await twoComputers(t);
  assert.deepEqual([a.sync.mayRunSchedules(), b.sync.mayRunSchedules()], [true, false]);
  assert.equal(b.sync.describe().schedules.computer, 'anna');
  b.sync.runSchedulesHere();
  await b.sync.publishNow();
  await a.sync.sync();
  assert.deepEqual([a.sync.mayRunSchedules(), b.sync.mayRunSchedules()], [false, true]);
});

test('combining gives the same result on both computers', () => {
  const base = { [TASKS]: [{ id: '1', title: 'a', tags: ['x', 'y'], timeSpentMinutes: 10, __mcpRevision: 4 }, { id: '2', title: 'b' }] };
  const one = { [TASKS]: [{ id: '2', title: 'b' }, { id: '1', title: 'a', tags: ['x'], timeSpentMinutes: 25, color: 'red', __mcpRevision: 5 }, { id: '3', title: 'c' }] };
  const two = { [TASKS]: [{ id: '1', title: 'a', tags: ['x', 'y', 'z'], timeSpentMinutes: 15, color: 'blue', __mcpRevision: 7 }, { id: '2', title: 'b' }, { id: '4', title: 'd' }] };
  const left = mergeWorkspaces({ base, local: one, remote: two, names: { local: 'A', remote: 'B' } });
  const right = mergeWorkspaces({ base, local: two, remote: one, names: { local: 'B', remote: 'A' } });
  assert.deepEqual(left, right);
  assert.deepEqual(left.choices, []);
  const task = left.values[TASKS].find(item => item.id === '1');
  assert.deepEqual([task.tags, task.timeSpentMinutes, task.__mcpRevision, task.color], [['x', 'z'], 30, 8, 'blue']);
  assert.deepEqual(left.values[TASKS].map(item => item.id).sort(), ['1', '2', '3', '4']);
});

/** Both computers combine each other's copy before either sees the combined copy of the other. */
async function combineAtTheSameMoment(world, first, second, changeFirst, changeSecond) {
  const hide = copy => {
    const hidden = path.join(world.root, copy.name);
    fs.renameSync(world.file(copy), hidden);
    return () => fs.renameSync(hidden, world.file(copy));
  };
  changeFirst();
  await first.sync.publishNow();
  const showFirst = hide(world.copies().at(-1));
  changeSecond();
  await second.sync.publishNow();
  showFirst();
  const before = new Set(world.copies().map(copy => copy.id));
  await first.sync.sync();
  const showCombined = world.copies().filter(copy => !before.has(copy.id)).map(hide);
  assert.equal(showCombined.length, 1);
  await second.sync.sync();
  showCombined.forEach(show => show());
}

for (const annaFirst of [true, false]) {
  test(`after both computers combined at the same moment, a later change stands (${annaFirst ? 'Anna' : 'Ben'} first)`, async t => {
    const { world, a, b } = await twoComputers(t, { a: { tasks: [{ id: 't1', title: 'One', notes: 'old', status: 'open', swimlaneId: 'p', timeSpentMinutes: 0, __mcpRevision: 1 }] } });
    const changeA = () => { a.add({ id: 'fromA', title: 'A' }); a.edit('t1', { timeSpentMinutes: 10 }); };
    const changeB = () => { b.add({ id: 'gone', title: 'Deleted later' }); b.edit('t1', { status: 'done', notes: 'Written on B', timeSpentMinutes: 7 }); };
    await (annaFirst ? combineAtTheSameMoment(world, a, b, changeA, changeB) : combineAtTheSameMoment(world, b, a, changeB, changeA));
    assert.deepEqual([a.task('t1').timeSpentMinutes, b.task('t1').timeSpentMinutes], [17, 17]);
    // Clean-up may remove every copy from before that moment.
    const latest = new Set(world.copies().slice(-2).map(copy => copy.name));
    for (const folder of [path.join(world.shared, 'copies'), path.join(a.folder.carrier.localFolder, 'copies'), path.join(b.folder.carrier.localFolder, 'copies')]) {
      for (const name of fs.readdirSync(folder)) if (parseCopyName(name) && !latest.has(name)) fs.rmSync(path.join(folder, name));
    }

    a.store.setMany({ [TASKS]: a.tasks().filter(task => task.id !== 'gone') });
    a.edit('t1', { status: 'open', notes: 'Rewritten on A', timeSpentMinutes: 22 });
    await a.sync.publishNow();
    for (let turn = 0; turn < 3; turn += 1) { await b.sync.sync(); await a.sync.sync(); }
    for (const side of [a, b]) {
      const { status, notes, timeSpentMinutes } = side.task('t1');
      assert.deepEqual({ status, notes, timeSpentMinutes }, { status: 'open', notes: 'Rewritten on A', timeSpentMinutes: 22 });
      assert.equal(side.task('gone'), undefined, 'a deleted task stays deleted');
      assert.ok(side.task('fromA'));
      assert.equal(side.sync.describe().choices, 0);
    }
  });
}

test('time logged on both computers is added up, also the same amount', () => {
  const total = (start, one, two, options) => {
    const values = minutes => ({ [TASKS]: [{ id: '1', title: 'a', timeSpentMinutes: minutes }] });
    const side = (minutes, tag) => ({ [TASKS]: [{ ...values(minutes)[TASKS][0], tags: [tag] }] });
    const results = [[one, 'x', two, 'y'], [two, 'y', one, 'x']].map(([mine, tag, theirs, otherTag]) => mergeWorkspaces({
      base: start === null ? {} : values(start), local: side(mine, tag), remote: side(theirs, otherTag), ...options,
    }).values[TASKS][0].timeSpentMinutes);
    assert.equal(results[0], results[1], 'both computers reach the same total');
    return results[0];
  };
  assert.equal(total(0, 30, 30), 60);
  assert.equal(total(10, 40, 40), 70);
  assert.equal(total(undefined, 30, 30), 60, 'the first time logged on a task');
  assert.equal(total(undefined, 30, 20), 50);
  assert.equal(total(60, 30, 30), 30, 'the same correction on both');
  assert.equal(total(60, 60, 20), 20, 'a correction on one');
  assert.equal(total(null, 30, 30), 30, 'nothing known about the start');
  assert.equal(total(10, 40, 40, { exactBase: false }), 40, 'the start may lack work both already have');
});

test('clean-up keeps new work, the shared start and one copy a day', () => {
  const copies = [];
  const graph = {};
  const add = (index, computerId, parents, day) => {
    const id = index.toString(16).padStart(12, '0');
    copies.push({ id, computerId, parents, createdAt: `2026-12-${String(day).padStart(2, '0')}T10:00:${String(index % 60).padStart(2, '0')}.000Z`, format: 1 });
    graph[id] = copies.at(-1);
    return id;
  };
  let last = add(1, 'a', [], 1);
  const shared = last;
  const other = add(2, 'b', [last], 1);
  for (let index = 3; index < 60; index += 1) last = add(index, 'a', [last], index < 20 ? 20 : index < 30 ? 21 : 24);
  const removed = copiesToRemove({ copies, graph, loaded: [last], now: new Date('2026-12-24T12:00:00Z') }).map(copy => copy.id);
  assert.ok(!removed.includes(other), 'work that is not loaded here is never removed');
  assert.ok(!removed.includes(shared));
  const left = copies.filter(copy => !removed.includes(copy.id));
  assert.equal(left.filter(copy => copy.createdAt.startsWith('2026-12-20')).length, 1);
  assert.equal(left.filter(copy => copy.createdAt.startsWith('2026-12-21')).length, 1);
  assert.ok(left.length <= 14);
  const trimmed = trimHistory(graph, [shared, last], 5);
  assert.ok(Object.keys(trimmed).length < 10);
  assert.ok(lineage(trimmed, [last]).has(shared), 'forgetting old copies keeps the descent');
});
