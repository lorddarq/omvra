const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn, spawnSync } = require('node:child_process');
const { DatabaseSync } = require('node:sqlite');
const Store = require('electron-store');
const { assignPositions, openWorkspaceDatabase } = require('./workspace-database.cjs');
const { MOVED_NOTE, moveWorkspace, openMovedWorkspace, readMove, readText, returnToJson, workspacePaths } = require('./workspace-move.cjs');
const { DATABASE_KEYS, SETTINGS_KEYS } = require('./workspace-keys.cjs');
const { claimWorkspace } = require('./workspace-owner.cjs');
const { openWorkspace } = require('./workspace-open.cjs');
const { createWorkspaceStorageService } = require('./workspace-storage-service.cjs');

const TASKS = 'omvra.tasks.v1';
const quiet = { log() {}, warn() {}, error() {} };

function makeWorkspace() {
  return { omvra: {
    tasks: { v1: [
      { id: 'b', title: 'Second', __mcpRevision: 4, status: 'done', archived: true, archivedAt: '2026-01-02', completedAt: '2026-01-01', dependencyIds: ['a'], milestoneId: 'm', projectIds: ['p'], assigneeId: 'person', timeSpentMinutes: 30, timeEntries: [{ id: 't', minutes: 30 }], attachments: [{ id: 'f', path: '/made-up/file.txt' }], comments: [{ id: 'c', content: 'Ünïcode 🚀\u2028' }], collaboration: { contributions: [{ id: 'x', state: 'accepted' }] }, fieldFromTheFuture: { nested: [null, 1.5, true, ''] } },
      { id: 'a', title: 'First', __mcpRevision: 0, ['__proto__-like']: 1 },
      { id: '10', title: 'Numeric id' }, { id: '9', title: 'Order must stay' },
    ] },
    swimlanes: { v1: [{ id: 'p', name: 'Project' }] },
    people: { v1: [{ id: 'person', name: 'Made up', kind: 'agentic' }] },
    milestones: { v1: [{ id: 'm', title: 'Milestone', linkedTaskIds: ['b'], __mcpRevision: 2 }] },
    statusColumns: { v1: [{ id: 'done', title: 'Done' }] },
    taskContextEntries: { v1: [{ id: 'e1', taskId: 'a' }] },
    goalEvidence: { v1: [] },
    goalPolicy: { v1: { policyRevision: 3, dimensions: { tokens: null } } },
    goalMutationCommands: { v1: [{ commandId: 'one' }, { commandId: 'one' }] },
    mcp: { audit: { v1: [{ id: 1 }, { id: 1 }, 'text', null] }, boardWatchers: { v1: [{ session: 's' }] } },
    preferences: { v1: { theme: 'dark', mcpAccessToken: 'made-up-token' } },
    unknownFeature: { v1: { kept: true } },
    emptyThing: {},
  }, omvra_viewstate_timeline: { zoom: 2 } };
}

function withFolder(run) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'omvra-workspace-db-'));
  const clean = () => fs.rmSync(directory, { recursive: true, force: true });
  let result;
  try { result = run(directory); } catch (error) { clean(); throw error; }
  if (result?.then) return result.finally(clean);
  clean();
  return result;
}

function writeLegacy(directory, data = makeWorkspace(), name = 'omvra-store') {
  const paths = workspacePaths({ directory, name });
  fs.writeFileSync(paths.legacy, JSON.stringify(data, null, '\t'));
  return paths;
}

const plain = value => JSON.parse(JSON.stringify(value));

test('every key the code saves has a declared home', () => {
  const root = path.resolve(__dirname, '../..');
  const found = new Set();
  const visit = folder => {
    for (const entry of fs.readdirSync(folder, { withFileTypes: true })) {
      const file = path.join(folder, entry.name);
      if (entry.isDirectory()) visit(file);
      else if (/\.(cjs|mjs|tsx?)$/.test(entry.name) && !entry.name.includes('.test.')) {
        for (const [key] of fs.readFileSync(file, 'utf8').matchAll(/omvra\.[a-zA-Z.]+\.v\d+/g)) found.add(key);
      }
    }
  };
  visit(path.join(root, 'electron'));
  visit(path.join(root, 'src'));
  const known = new Set([...DATABASE_KEYS, ...SETTINGS_KEYS]);
  assert.deepEqual([...found].filter(key => !known.has(key)), [], 'add new keys to workspace-keys.cjs');
});

test('moving keeps every record, field and order, and settings leave the database', () => withFolder(directory => {
  const source = makeWorkspace();
  const paths = writeLegacy(directory, source);
  const originalText = fs.readFileSync(paths.legacy, 'utf8');
  const result = moveWorkspace(paths);

  assert.equal(result.moved, true);
  assert.equal(result.counts[TASKS], 4);
  assert.equal(fs.readFileSync(result.backupPath, 'utf8'), originalText);
  const store = openMovedWorkspace(paths, { Store, logger: quiet });
  assert.deepEqual(plain(store.store), source);
  store.close();
  const settings = JSON.parse(fs.readFileSync(paths.settings, 'utf8'));
  assert.equal(settings.omvra.tasks, undefined);
  assert.deepEqual(settings.omvra.emptyThing, {});
  assert.equal(settings.omvra.preferences.v1.mcpAccessToken, 'made-up-token');
  for (const suffix of ['', '-wal']) {
    if (fs.existsSync(paths.database + suffix)) assert.equal(fs.readFileSync(paths.database + suffix).includes('made-up-token'), false);
  }
}));

test('moving twice changes nothing the second time', () => withFolder(directory => {
  const paths = writeLegacy(directory);
  moveWorkspace(paths);
  const files = () => Object.fromEntries(fs.readdirSync(directory, { recursive: true }).filter(name => fs.statSync(path.join(directory, name)).isFile()).map(name => [name, fs.readFileSync(path.join(directory, name)).toString('base64')]));
  const before = files();
  assert.deepEqual(moveWorkspace(paths), { moved: false });
  assert.deepEqual(files(), before);
}));

test('killing the app at any step leaves exactly one complete store in charge', () => {
  for (const step of ['backup', 'import', 'verify', 'settings', 'switch']) withFolder(directory => {
    const source = makeWorkspace();
    const paths = writeLegacy(directory, source);
    const script = `const m=require(${JSON.stringify(path.join(__dirname, 'workspace-move.cjs'))});
      m.moveWorkspace(m.workspacePaths({directory:${JSON.stringify(directory)},name:'omvra-store'}),{onStep:s=>{if(s===${JSON.stringify(step)})process.kill(process.pid,'SIGKILL')}});`;
    const child = spawnSync(process.execPath, ['-e', script]);
    assert.equal(child.signal || child.status !== 0, child.signal || true, step);

    const inCharge = readMove(readText(paths.legacy)) ? 'database' : 'json';
    assert.equal(inCharge, step === 'switch' ? 'database' : 'json', step);
    if (inCharge === 'json') assert.deepEqual(JSON.parse(readText(paths.legacy)), source, step);
    const opened = openWorkspace({ Store, directory, name: 'omvra-store', allowMove: true, logger: quiet });
    assert.equal(opened.storage, 'database', step);
    assert.deepEqual(plain(opened.store.store), source, step);
    opened.close();
  });
});

test('an older app fails on a moved workspace instead of overwriting it', () => withFolder(directory => {
  const paths = writeLegacy(directory);
  moveWorkspace(paths);
  const before = fs.readFileSync(paths.legacy, 'utf8');
  assert.throws(() => new Store({ name: 'omvra-store', cwd: directory }), SyntaxError);
  assert.equal(fs.readFileSync(paths.legacy, 'utf8'), before);
  assert.ok(before.startsWith(MOVED_NOTE));
}));

test('an existing JSON workspace stays JSON until the move is allowed', () => withFolder(directory => {
  const paths = writeLegacy(directory);
  const before = fs.readFileSync(paths.legacy, 'utf8');
  const opened = openWorkspace({ Store, directory, name: 'omvra-store', logger: quiet });
  assert.equal(opened.storage, 'json');
  opened.close();
  assert.equal(fs.readFileSync(paths.legacy, 'utf8'), before);
  assert.equal(fs.existsSync(paths.database), false);
}));

test('going back keeps new work, and a later move never deletes the used database', () => withFolder(directory => {
  const paths = writeLegacy(directory);
  moveWorkspace(paths);
  let store = openMovedWorkspace(paths, { Store, logger: quiet });
  store.set(TASKS, [...store.get(TASKS), { id: 'new', title: 'After the move' }]);
  const current = plain(store.store);
  store.close();

  assert.equal(returnToJson(paths, { Store }).returned, true);
  assert.deepEqual(plain(new Store({ name: 'omvra-store', cwd: directory }).store), current);
  moveWorkspace(paths);
  assert.equal(fs.readdirSync(paths.folder).filter(name => /set-aside-\d+\.sqlite$/.test(name)).length, 1);
  store = openMovedWorkspace(paths, { Store, logger: quiet });
  assert.deepEqual(plain(store.store), current);
  store.close();
}));

test('refuses a damaged, newer, missing or swapped database without touching it', () => withFolder(directory => {
  const paths = writeLegacy(directory);
  moveWorkspace(paths);
  const good = fs.readFileSync(paths.database);
  const reopen = () => openMovedWorkspace(paths, { Store, logger: quiet });
  const alter = sql => { const db = new DatabaseSync(paths.database); db.exec(sql); db.close(); };

  alter('PRAGMA user_version=99');
  assert.throws(reopen, { code: 'WORKSPACE_DATABASE_TOO_NEW' });
  fs.writeFileSync(paths.database, good);
  alter("UPDATE meta SET value='other' WHERE name='moveId'");
  assert.throws(reopen, { code: 'WORKSPACE_DATABASE_MISMATCH' });
  fs.writeFileSync(paths.database, 'not a database, but long enough to look like something else entirely');
  assert.throws(reopen);
  fs.rmSync(paths.database);
  assert.throws(reopen, { code: 'WORKSPACE_DATABASE_MISSING' });
  assert.equal(fs.existsSync(paths.database), false, 'an empty replacement would hide the loss');
}));

test('the database store answers like electron-store through a long run of random changes', () => withFolder(directory => {
  writeLegacy(directory, makeWorkspace(), 'json');
  const moved = writeLegacy(directory, makeWorkspace(), 'db');
  moveWorkspace(moved);
  const json = createWorkspaceStorageService(new Store({ name: 'json', cwd: directory }));
  let raw = openMovedWorkspace(moved, { Store, logger: quiet });
  let db = createWorkspaceStorageService(raw);
  let seed = 7;
  const random = limit => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % limit; };
  const events = { json: [], db: [] };
  json.onDidChange(TASKS, next => events.json.push(plain(next)));
  const listen = () => db.onDidChange(TASKS, next => events.db.push(plain(next)));
  listen();

  for (let round = 0; round < 250; round += 1) {
    const tasks = json.get(TASKS) || [];
    const pick = tasks[random(tasks.length || 1)];
    const kind = random(9);
    const act = store => {
      if (kind === 0) store.set(TASKS, [...(store.get(TASKS) || []), { id: `n${round}`, title: `New ${round}` }]);
      else if (kind === 1 && pick) store.applyChanges([{ type: 'delete', key: TASKS, id: pick.id, expectedRevision: pick.__mcpRevision || 0 }]);
      else if (kind === 2 && pick) store.applyChanges([{ type: 'move', key: TASKS, id: pick.id, afterId: null }]);
      else if (kind === 3 && pick) store.applyChanges([{ type: 'update', key: TASKS, id: pick.id, set: { title: `Edit ${round}` }, unset: [], base: { title: pick.title } }]);
      else if (kind === 4) store.set(TASKS, [...(store.get(TASKS) || [])].reverse());
      else if (kind === 5) store.set('omvra.mcp.audit.v1', [...(store.get('omvra.mcp.audit.v1') || []), { id: 1, round }].slice(-5));
      else if (kind === 6) store.setMany({ 'omvra.preferences.v1.theme': `t${round}`, 'omvra.goalPolicy.v1.policyRevision': round });
      else if (kind === 7) store.delete('omvra.taskContextEntries.v1');
      else store.set({ 'omvra.taskContextEntries.v1': [{ id: `e${round}` }], omvra_viewstate_timeline: { zoom: round } });
    };
    act(json);
    act(db);
    if (round % 50 === 49) { // What is on disk must match, not only what is in memory.
      raw.close();
      raw = openMovedWorkspace(moved, { Store, logger: quiet });
      db = createWorkspaceStorageService(raw);
      listen();
    }
    const expected = plain(json.store);
    // Deleting a key leaves an empty shell in the JSON file. No reader can tell the difference.
    if (!expected.omvra.taskContextEntries?.v1) delete expected.omvra.taskContextEntries;
    assert.deepEqual(plain(db.store), expected, `round ${round}, change ${kind}`);
    assert.deepEqual(plain(db.get('omvra')), expected.omvra);
  }
  assert.deepEqual(events.db, events.json);
  raw.close();
}));

test('one edit, one append and one move each write one row', () => withFolder(directory => {
  const database = openWorkspaceDatabase(path.join(directory, 'w.sqlite'), { create: true });
  const rows = Array.from({ length: 500 }, (_, index) => ({ id: `t${index}`, title: `Task ${index}` }));
  const log = Array.from({ length: 200 }, (_, index) => ({ id: 1, line: index }));
  database.commit([['tasks', rows], ['log', log]]);
  const counter = new DatabaseSync(path.join(directory, 'w.sqlite'), { readOnly: true });
  const stored = () => new Map(counter.prepare('SELECT collection||id AS k, position||json AS v FROM records').all().map(row => [row.k, row.v]));
  const differences = action => {
    const before = stored();
    action();
    const after = stored();
    return [...after].filter(([key, value]) => before.get(key) !== value).length + [...before.keys()].filter(key => !after.has(key)).length;
  };
  assert.equal(differences(() => database.commit([['tasks', rows.map((row, index) => (index === 250 ? { ...row, title: 'Edited' } : row))]])), 1);
  assert.equal(differences(() => database.commit([['log', [...log, { id: 1, line: 'new' }]]])), 1);
  assert.equal(differences(() => { const next = [...database.read('tasks')]; next.splice(3, 0, next.splice(400, 1)[0]); database.commit([['tasks', next]]); }), 1);
  assert.equal(differences(() => database.commit([['tasks', structuredClone(database.read('tasks'))]])), 0);
  counter.close();
  database.close();
}));

test('positions always rise, also when a gap runs out', () => {
  let order = Array.from({ length: 20 }, (_, index) => ({ id: index }));
  let positions = new Map(order.map((item, index) => [item.id, index]));
  for (let round = 0; round < 300; round += 1) {
    const from = (round * 7) % 20;
    order.splice((round * 3) % 20, 0, order.splice(from, 1)[0]);
    const next = assignPositions(order.map(item => positions.get(item.id)));
    next.forEach((value, index) => { assert.ok(Number.isSafeInteger(value)); if (index) assert.ok(value > next[index - 1]); });
    positions = new Map(order.map((item, index) => [item.id, next[index]]));
  }
});

test('a failed save changes neither the database nor what is read next', () => withFolder(directory => {
  const paths = writeLegacy(directory);
  moveWorkspace(paths);
  const store = openMovedWorkspace(paths, { Store, logger: quiet });
  const blocker = new DatabaseSync(paths.database);
  blocker.exec('BEGIN IMMEDIATE');
  const before = plain(store.store);
  assert.throws(() => store.setMany({ [TASKS]: [], 'omvra.people.v1': [] }), /locked/);
  assert.deepEqual(plain(store.store), before);
  blocker.exec('ROLLBACK');
  blocker.close();
  store.set(TASKS, []);
  assert.deepEqual(store.get(TASKS), []);
  store.close();
}));

test('callers cannot change saved data through what they read', () => withFolder(directory => {
  const paths = writeLegacy(directory);
  moveWorkspace(paths);
  const store = openMovedWorkspace(paths, { Store, logger: quiet });
  store.get(TASKS)[0].title = 'Changed by accident';
  const given = [{ id: 'a', tags: ['x'] }];
  store.set(TASKS, given);
  given[0].tags.push('y');
  assert.deepEqual(store.get(TASKS), [{ id: 'a', tags: ['x'] }]);
  store.close();
}));

test('only one process owns the workspace, and a crash frees it', async () => withFolder(async directory => {
  const script = `require(${JSON.stringify(path.join(__dirname, 'workspace-owner.cjs'))}).claimWorkspace(${JSON.stringify(directory)});console.log('held');setInterval(()=>{},1000)`;
  const child = spawn(process.execPath, ['-e', script], { stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise(resolve => child.stdout.once('data', resolve));
  assert.equal(claimWorkspace(directory), null);
  const exited = new Promise(resolve => child.once('exit', resolve));
  child.kill('SIGKILL');
  await exited;
  const claim = claimWorkspace(directory);
  assert.ok(claim);
  claim.release();
}));
