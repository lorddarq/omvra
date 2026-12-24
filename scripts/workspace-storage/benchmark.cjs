// Measures one task edit through the store IPC handlers, using made-up data in a
// temporary folder. It never opens a real workspace.
//
//   node scripts/workspace-storage/benchmark.cjs
//
// "full-list" is what the interface sent before record-level saves: every task.
// "record" is what it sends now: the changed fields of one task.
// Blocking time covers what the main process does synchronously for one save:
// decode the IPC message, read the store, apply the change, write it, and tell
// listeners which keys changed.
//
// Each size runs on the JSON file and on the database.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const v8 = require('node:v8');
const { performance } = require('node:perf_hooks');
const Store = require('electron-store');
const { registerStoreIpcHandlers } = require('../../electron/ipc/store.cjs');
const { openWorkspace } = require('../../electron/services/workspace-open.cjs');

const TASKS_KEY = 'omvra.tasks.v1';
const PREFERENCES_KEY = 'omvra.preferences.v1';
const TODAY_TASKS = 650;
const TODAY_BYTES = 5.18 * 1000 * 1000;
const RUNS = { 1: 60, 10: 12 };

function makeWorkspace(scale) {
  const words = 'plan build check review ship measure draft agree split record'.split(' ');
  const text = (seed, length) => {
    let out = '';
    for (let index = seed; out.length < length; index += 7) out += `${words[index % words.length]} `;
    return out.slice(0, length);
  };
  const tasks = Array.from({ length: TODAY_TASKS * scale }, (_, index) => ({
    id: `task-${index}`, title: `Made-up task ${index}`, status: index % 2 ? 'open' : 'done',
    notes: text(index, 3300), size: 'm', complexity: 'medium', priority: 'normal', blocked: false,
    projectIds: ['1'], dependencyIds: [], timeEntries: [], attachments: [], __mcpRevision: index % 9,
    comments: [{ id: `comment-${index}`, author: 'You', content: text(index + 3, 900), createdAt: '2026-01-01T00:00:00.000Z' }],
    archived: index % 2 === 0,
  }));
  // The rest of today's file is history and settings that a task edit still rewrites.
  const remaining = Math.max(0, TODAY_BYTES * scale - JSON.stringify(tasks).length);
  return {
    [TASKS_KEY]: tasks,
    'omvra.goalEvidence.v1': Array.from({ length: Math.ceil(remaining / 2000) }, (_, index) => ({ id: index, summary: text(index, 1960) })),
  };
}

function summarize(samples) {
  const sorted = [...samples].sort((left, right) => left - right);
  const at = fraction => Number(sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * fraction))].toFixed(1));
  return { medianMs: at(0.5), p95Ms: at(0.95) };
}

function measure(scale, storage = 'json') {
  const quiet = { log() {}, warn() {}, error() {} };
  const open = cwd => openWorkspace({ Store, directory: cwd, name: 'benchmark', allowMove: storage === 'database', logger: quiet });
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'omvra-storage-benchmark-'));
  try {
    const seed = new Store({ name: 'benchmark', cwd });
    Object.entries(makeWorkspace(scale)).forEach(([key, value]) => seed.set(key, value));
    const moveStarted = performance.now();
    let workspace = open(cwd);
    const moveMs = Number((performance.now() - moveStarted).toFixed(0));
    const { store } = workspace;
    store.onDidChangeKeys(change => void change.changedKeys);
    const walFile = `${store.databasePath}-wal`;
    // SQLite reuses its log file, so count what one save adds after emptying it.
    const writtenBytes = save => {
      if (storage === 'json') { save(); return fs.statSync(store.path).size; }
      const { DatabaseSync } = require('node:sqlite');
      const other = new DatabaseSync(store.databasePath);
      other.exec('PRAGMA wal_checkpoint(TRUNCATE)');
      other.close();
      save();
      return fs.statSync(walFile).size;
    };
    const handlers = new Map();
    registerStoreIpcHandlers({ ipcMain: { handle: (name, handler) => handlers.set(name, handler), on: () => {} }, store, preferencesKey: PREFERENCES_KEY });
    const tasks = store.get(TASKS_KEY);
    const target = tasks[Math.floor(tasks.length / 2)];
    const modes = {
      'full-list': title => ['store/set-many', { [TASKS_KEY]: tasks.map(task => task === target ? { ...task, title } : task) }],
    };
    if (handlers.has('store/apply-changes')) {
      let base = target.title;
      modes.record = title => {
        const change = { type: 'update', key: TASKS_KEY, id: target.id, set: { title }, unset: [], base: { title: base } };
        base = title;
        return ['store/apply-changes', { changes: [change] }];
      };
    }
    const result = { storage, tasks: tasks.length, fileBytes: store.getUsage().workspaceBytes, ...(storage === 'database' ? { moveMs } : {}) };
    for (const [mode, build] of Object.entries(modes)) {
      if (mode === 'record') store.set(TASKS_KEY, tasks);
      const blocked = [];
      let ipcBytes = 0;
      for (let run = 0; run < RUNS[scale]; run += 1) {
        const [channel, payload] = build(`${mode} edit ${run}`);
        const message = v8.serialize(payload);
        ipcBytes = message.length;
        const started = performance.now();
        handlers.get(channel)({}, v8.deserialize(message));
        blocked.push(performance.now() - started);
      }
      const [channel, payload] = build(`${mode} size check`);
      const diskBytes = writtenBytes(() => handlers.get(channel)({}, structuredClone(payload)));
      result[mode] = { ipcBytes, diskBytes, ...summarize(blocked) };
    }
    const startup = [];
    for (let run = 0; run < RUNS[scale]; run += 1) {
      workspace.close();
      const started = performance.now();
      workspace = open(cwd);
      v8.deserialize(v8.serialize(workspace.store.read(TASKS_KEY)));
      startup.push(performance.now() - started);
    }
    workspace.close();
    result.openWorkspace = summarize(startup);
    return result;
  } finally {
    fs.rmSync(cwd, { recursive: true, force: true });
  }
}

if (require.main === module) {
  console.log(JSON.stringify({ node: process.version, platform: `${process.platform}-${process.arch}`, runs: ['json', 'database'].flatMap(storage => [measure(1, storage), measure(10, storage)]) }, null, 2));
}

module.exports = { makeWorkspace, measure };
