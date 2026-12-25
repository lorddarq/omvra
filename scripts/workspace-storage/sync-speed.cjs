// How long carrying a made-up workspace takes, and how long it blocks the main process.
//
//   node scripts/workspace-storage/sync-speed.cjs
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { performance } = require('node:perf_hooks');
const Store = require('electron-store');
const { makeWorkspace } = require('./benchmark.cjs');
const { openWorkspace } = require('../../electron/services/workspace-open.cjs');
const { createWorkspaceFolderService } = require('../../electron/services/workspace-folder.cjs');
const { createWorkspaceSyncService } = require('../../electron/services/workspace-sync.cjs');

const TASKS = 'omvra.tasks.v1';
const quiet = { log() {}, warn() {}, error() {} };

/** Runs something and returns its time and the longest gap in which nothing else could run. */
async function timed(action) {
  let longest = 0;
  let last = performance.now();
  let running = true;
  const tick = () => { const now = performance.now(); longest = Math.max(longest, now - last); last = now; if (running) setImmediate(tick); };
  setImmediate(tick);
  const started = performance.now();
  await action();
  const total = performance.now() - started;
  await new Promise(resolve => setImmediate(resolve));
  running = false;
  return { total, longest };
}

const summary = samples => {
  const at = (field, fraction) => Math.round([...samples].sort((a, b) => a[field] - b[field])[Math.min(samples.length - 1, Math.floor(samples.length * fraction))][field]);
  return { medianMs: at('total', 0.5), slowestMs: at('total', 1), blockedMedianMs: at('longest', 0.5), blockedSlowestMs: at('longest', 1) };
};

async function measure(scale, runs) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'omvra-sync-speed-'));
  const shared = path.join(root, 'shared');
  fs.mkdirSync(shared);
  const open = async (name, values) => {
    const directory = path.join(root, name);
    fs.mkdirSync(directory);
    const { store, close } = openWorkspace({ Store, directory, name: 'omvra-store', allowMove: true, logger: quiet });
    store.setMany({ 'omvra.swimlanes.v1': [{ id: '1', name: 'Made up' }], ...values });
    const folder = createWorkspaceFolderService({ store, dataFolder: directory, logger: quiet });
    const sync = createWorkspaceSyncService({ store, carrier: folder.carrier, computerName: name, quietMs: 1e8, checkEveryMs: 1e8, logger: quiet });
    const first = await folder.link({ path: shared });
    if (first.code === 'CONFIRM_REPLACE') await folder.link({ path: shared, replaceWorkspaceId: first.workspaceId });
    await sync.linkChanged({ created: first.code !== 'CONFIRM_REPLACE' });
    const edit = (id, title) => store.set(TASKS, store.get(TASKS).map(task => (task.id === id ? { ...task, title, __mcpRevision: task.__mcpRevision + 1 } : task)));
    return { store, sync, edit, close };
  };
  try {
    const a = await open('a', makeWorkspace(scale));
    const b = await open('b', {});
    const samples = { publish: [], load: [], combine: [] };
    for (let run = 0; run < runs; run += 1) {
      a.edit('task-1', `Edit ${run}`);
      samples.publish.push(await timed(() => a.sync.publishNow()));
      samples.load.push(await timed(() => b.sync.sync()));
      // Both changed: a real combination.
      a.edit('task-3', `A ${run}`);
      b.edit('task-5', `B ${run}`);
      await a.sync.publishNow();
      samples.combine.push(await timed(() => b.sync.sync()));
      await a.sync.sync();
      if (a.store.get(TASKS).length !== b.store.get(TASKS).length || b.store.get(TASKS).find(task => task.id === 'task-3').title !== `A ${run}`) throw new Error('The computers differ');
    }
    [a, b].forEach(side => { side.sync.stop(); side.close(); });
    const copies = fs.readdirSync(path.join(shared, 'copies')).map(name => fs.statSync(path.join(shared, 'copies', name)).size);
    return { tasks: 650 * scale, copyMB: Number((Math.max(...copies) / 1e6).toFixed(1)), ...Object.fromEntries(Object.entries(samples).map(([name, list]) => [name, summary(list)])) };
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}

(async () => { for (const [scale, runs] of [[1, 12], [10, 5]]) console.log(JSON.stringify(await measure(scale, runs))); })();
