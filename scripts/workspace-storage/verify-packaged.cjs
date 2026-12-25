// Runs the packaged app twice, as two computers with made-up data, and carries work
// between them through a new folder in iCloud Drive. Never opens a real workspace.
//
//   node scripts/workspace-storage/verify-packaged.cjs "<path to Omvra.app>"
//
// Both run on this Mac, so this proves the packaged app and Apple's upload answer,
// not how long a second Mac takes to download.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn, spawnSync } = require('node:child_process');

const appPath = path.resolve(process.argv[2]);
const binary = path.join(appPath, 'Contents/MacOS/Omvra');
const undoScript = path.join(__dirname, '../../electron/scripts/workspace-storage.cjs');
const TASKS = 'omvra.tasks.v1';
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'omvra-packaged-'));
const shared = path.join(os.homedir(), 'Library/Mobile Documents/com~apple~CloudDocs', `Omvra storage check ${Date.now()}`);
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
const passed = [];
const running = new Set();
const pass = text => { passed.push(text); console.log('ok', text); };

async function until(check, label, ms = 30_000) {
  const end = Date.now() + ms;
  for (;;) {
    const value = await Promise.resolve().then(check).catch(() => null);
    if (value) return value;
    if (Date.now() > end) throw new Error(`Timed out: ${label}`);
    await pause(100);
  }
}

let nextPort = 19_340;
async function launch(name, { database = true } = {}) {
  const port = nextPort++;
  const child = spawn(binary, [`--user-data-dir=${path.join(root, name)}`, `--remote-debugging-port=${port}`], { stdio: 'ignore', env: { ...process.env, OMVRA_DISABLE_MCP_SERVER: '1', ...(database ? { OMVRA_WORKSPACE_DATABASE: '1' } : {}) } });
  running.add(child);
  const closed = new Promise(resolve => child.once('exit', (code, signal) => { running.delete(child); resolve({ code, signal }); }));
  const target = await until(async () => (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(item => item.type === 'page' && !item.url.startsWith('devtools')), `${name} window`);
  const socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
  const waiting = new Map();
  let id = 0;
  socket.onmessage = event => { const message = JSON.parse(event.data); waiting.get(message.id)?.(message); };
  const js = expression => new Promise((resolve, reject) => {
    const key = ++id;
    waiting.set(key, ({ result, error }) => (error || result.exceptionDetails ? reject(new Error(JSON.stringify(error || result.exceptionDetails))) : resolve(result.result.value)));
    socket.send(JSON.stringify({ id: key, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } }));
  });
  await until(() => js('Boolean(window.electron?.workspaceFolder && document.querySelector("#root")?.children.length)'), `${name} interface`);
  return {
    js, closed, child,
    tasks: () => js(`window.electron.storeGet(${JSON.stringify(TASKS)})`),
    status: () => js('window.electron.workspaceFolder.getStatus()'),
    /** Saves the way the interface does: with the value it started from. Fails unless the app accepted it. */
    async edit(taskId, { title }) {
      const key = JSON.stringify(TASKS);
      const answer = await js(`window.electron.storeGet(${key}).then(tasks => window.electron.storeApplyChanges([{ type: 'update', key: ${key}, id: ${JSON.stringify(taskId)}, set: { title: ${JSON.stringify(title)} }, unset: [], base: { title: tasks.find(task => task.id === ${JSON.stringify(taskId)}).title } }]))`);
      assert.ok(answer.ok && answer.changedKeys.length === 1 && answer.conflicts.length === 0, JSON.stringify(answer).slice(0, 300));
    },
    check: () => js('window.electron.workspaceFolder.checkNow()'),
  };
}

function seed(name, tasks) {
  const folder = path.join(root, name);
  fs.mkdirSync(folder, { recursive: true });
  fs.writeFileSync(path.join(folder, 'omvra-store.json'), JSON.stringify({ omvra: {
    tasks: { v1: tasks }, swimlanes: { v1: [{ id: 'p', name: 'Made up' }] },
    preferences: { v1: { mcpAgentAccessEnabled: false } }, onboarding: { v1: { version: 2, status: 'dismissed' } },
  } }));
}
const made = (id, more) => ({ id, title: `Task ${id}`, status: 'open', swimlaneId: 'p', projectIds: ['p'], future: { kept: true }, ...more });
const titleOf = async (computer, id) => (await computer.tasks()).find(task => task.id === id)?.title;

(async () => {
  seed('anna', Array.from({ length: 650 }, (_, index) => made(`t${index}`)));
  seed('ben', [made('mine')]);
  fs.mkdirSync(shared);

  let a = await launch('anna');
  assert.match(fs.readFileSync(path.join(root, 'anna/omvra-store.json'), 'utf8'), /^Omvra 2 moved this workspace/);
  assert.equal((await a.tasks()).length, 650);
  assert.deepEqual((await a.tasks())[3].future, { kept: true });
  pass('Upgrade: the packaged app moved a 1.0 file of 650 tasks into the database, unknown fields included');

  let killed = 0;
  for (let index = 0; index < 8; index += 1) {
    await a.edit(`t${index}`, { title: `Saved before kill ${index}` });
    a.child.kill('SIGKILL');
    await a.closed;
    killed += 1;
    a = await launch('anna');
    for (let earlier = 0; earlier <= index; earlier += 1) assert.equal(await titleOf(a, `t${earlier}`), `Saved before kill ${earlier}`);
  }
  pass(`Killed right after a save ${killed} times: every accepted change was there at the next start`);

  const linkResult = await a.js(`window.electron.workspaceFolder.link({ path: ${JSON.stringify(shared)} })`);
  assert.equal(linkResult.ok, true, JSON.stringify(linkResult));
  const linkedAt = Date.now();
  const uploaded = await until(async () => { const status = await a.status(); return JSON.stringify(status).includes('"safeToSwitch":true') && status; }, 'uploaded to iCloud', 60_000);
  pass(`Real iCloud Drive: macOS confirmed the upload ${((Date.now() - linkedAt) / 1000).toFixed(1)} s after linking, and only then did Omvra say it is safe to switch (${JSON.stringify(uploaded).match(/"upload":"[a-z]+"/)?.[0]})`);

  let b = await launch('ben');
  const first = await b.js(`window.electron.workspaceFolder.link({ path: ${JSON.stringify(shared)} })`);
  assert.equal(first.code, 'CONFIRM_REPLACE');
  await b.js(`window.electron.workspaceFolder.link({ path: ${JSON.stringify(shared)}, replaceWorkspaceId: ${JSON.stringify(first.workspaceId)} })`);
  await until(async () => (await b.tasks()).length === 650, 'first load on the second computer');
  assert.ok(fs.readdirSync(path.join(root, 'ben/omvra-store')).some(name => name.startsWith('before-link-')));
  pass('The second computer asked first, kept a backup and loaded all 650 tasks');

  for (let turn = 0; turn < 10; turn += 1) {
    const [here, there] = turn % 2 ? [b, a] : [a, b];
    await here.edit('t20', { title: `Turn ${turn}` });
    await until(async () => { await here.check(); await there.check(); return await titleOf(there, 't20') === `Turn ${turn}`; }, `turn ${turn}`, 60_000);
  }
  assert.equal(await a.js('window.electron.workspaceFolder.getChoices().then(list => list.length)'), 0);
  assert.deepEqual((await a.tasks()).map(task => [task.id, task.title]), (await b.tasks()).map(task => [task.id, task.title]));
  pass('Ten switches through iCloud Drive: both the same, no question');

  // Quit normally straight after an edit: the last copy must still go out.
  await a.edit('t30', { title: 'Edited right before quitting' });
  a.child.kill('SIGTERM');
  await a.closed;
  await until(async () => { await b.check(); return await titleOf(b, 't30') === 'Edited right before quitting'; }, 'edit made right before quitting', 60_000);
  pass('An edit made right before quitting reached the other computer');

  await b.edit('t31', { title: 'New after the move' });
  b.child.kill('SIGTERM');
  await b.closed;
  const undo = spawnSync(process.execPath, [undoScript, 'undo', '--folder', path.join(root, 'ben')], { encoding: 'utf8' });
  assert.equal(undo.status, 0, undo.stdout + undo.stderr);
  b = await launch('ben', { database: false });
  assert.equal(await titleOf(b, 't31'), 'New after the move');
  assert.equal((await b.tasks()).length, 650);
  assert.equal(JSON.parse(fs.readFileSync(path.join(root, 'ben/omvra-store.json'), 'utf8')).omvra.tasks.v1.length, 650);
  pass('Rollback: going back to the 1.0 file kept work done after the move');
})().catch(error => { console.error('FAILED', error); process.exitCode = 1; }).finally(async () => {
  for (const child of running) child.kill('SIGKILL');
  await pause(500);
  fs.rmSync(root, { recursive: true, force: true });
  fs.rmSync(shared, { recursive: true, force: true });
  console.log(JSON.stringify({ ok: !process.exitCode, passed: passed.length }));
  process.exit();
});
