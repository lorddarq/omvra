// Runs the real app (main process, preload, built interface) on a temporary
// workspace of made-up data and checks saving, failure, retry and quitting.
// It never opens a real workspace.
//
//   npm run build && npx electron scripts/workspace-storage/verify-app.cjs [screenshot folder]
//
// Add OMVRA_WORKSPACE_DATABASE=1 to move the made-up workspace into the database first.
const { app, BrowserWindow, dialog } = require('electron');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { DatabaseSync } = require('node:sqlite');
const { makeWorkspace } = require('./benchmark.cjs');

const usesDatabase = process.env.OMVRA_WORKSPACE_DATABASE === '1';

const TASKS_KEY = 'omvra.tasks.v1';
const screenshots = process.argv.at(-1) !== __filename && !process.argv.at(-1).endsWith('verify-app.cjs') ? process.argv.at(-1) : null;
const appData = fs.mkdtempSync(path.join(os.tmpdir(), 'omvra-app-check-'));
const userData = path.join(appData, 'Omvra');
const file = path.join(userData, 'omvra-store-dev.json');
const abandoned = `${file}.tmp-1234567890abcdef`;
const passed = [];
const questions = [];
let answer = 0;
let finished = false;
let shootFailure = async () => {};

const databaseFile = path.join(userData, 'omvra-store-dev', 'workspace-v1.sqlite');
// Reads the disk itself, not what the app remembers.
const readTasks = () => {
  if (!usesDatabase) return JSON.parse(fs.readFileSync(file, 'utf8')).omvra.tasks.v1;
  const database = new DatabaseSync(databaseFile, { readOnly: true });
  try {
    return database.prepare("SELECT json FROM records WHERE collection='omvra.tasks.v1' ORDER BY position").all().map(row => JSON.parse(row.json));
  } finally {
    database.close();
  }
};
const readTarget = () => readTasks().find(task => task.id === 'task-1');
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
async function until(check, label) {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    if (await check()) return;
    await pause(50);
  }
  throw new Error(`Timed out: ${label}`);
}

/** Makes the next saves fail, as a full or read-only disk would. */
function blockSaves() {
  if (!usesDatabase) {
    fs.chmodSync(userData, 0o555);
    return () => fs.chmodSync(userData, 0o755);
  }
  const blocker = new DatabaseSync(databaseFile);
  blocker.exec('BEGIN IMMEDIATE');
  return () => { blocker.exec('ROLLBACK'); blocker.close(); };
}

/** The stdio script must hand its request to this running app. */
function agentWrites(args) {
  const script = path.join(__dirname, '../../electron/scripts/mcp-stdio.cjs');
  const child = spawn('node', [script], { env: { ...process.env, NODE_ENV: 'development', OMVRA_APP_DATA_PATH: appData }, stdio: ['pipe', 'pipe', 'inherit'] });
  child.stdin.end(`${JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'tasks.update_description', arguments: args } })}\n`);
  return new Promise((resolve, reject) => {
    let output = '';
    child.stdout.on('data', chunk => { output += chunk; });
    child.once('error', reject);
    child.once('exit', () => { try { resolve(JSON.parse(output)); } catch (error) { reject(error); } });
  });
}

/** The same end-to-end MCP check as `npm run mcp:smoke`, against this app. */
function smokeTest() {
  const child = spawn('node', [path.join(__dirname, '../mcp-smoke-test.mjs'), '--endpoint', 'http://127.0.0.1:34917/mcp', '--token', 'made-up-token'], { stdio: ['ignore', 'ignore', 'inherit'] });
  return new Promise((resolve, reject) => { child.once('error', reject); child.once('exit', resolve); });
}

fs.mkdirSync(userData, { recursive: true });
const { [TASKS_KEY]: tasks, 'omvra.goalEvidence.v1': evidence } = makeWorkspace(1);
fs.writeFileSync(file, JSON.stringify({ omvra: {
  tasks: { v1: tasks.map(task => task.id === 'task-1' ? { ...task, future: { kept: true } } : task) },
  goalEvidence: { v1: evidence },
  preferences: { v1: { mcpAgentAccessEnabled: true, mcpCapabilityProfile: 'admin', mcpBindHost: '127.0.0.1', mcpPort: 34917, mcpAccessToken: 'made-up-token', mcpAccessTokenIssuedAt: new Date().toISOString() } },
  onboarding: { v1: { version: 2, status: 'dismissed' } },
  swimlanes: { v1: [{ id: '1', name: 'Made-up project', color: '#3b82f6' }] },
} }));
fs.writeFileSync(abandoned, 'half-written');
fs.utimesSync(abandoned, 1, 1);

// Stands in for the installed app: holds its lock on the same data folder.
const installedScript = path.join(appData, 'installed.cjs');
fs.writeFileSync(installedScript, `const { app } = require('electron');
app.setPath('userData', ${JSON.stringify(userData)});
console.log(app.requestSingleInstanceLock() ? 'holds the lock' : 'refused');`);
const installed = spawn(process.execPath, [installedScript], { stdio: ['ignore', 'pipe', 'inherit'] });
const installedReady = new Promise((resolve, reject) => {
  installed.stdout.on('data', data => { if (String(data).includes('holds the lock')) resolve(); });
  installed.once('exit', () => reject(new Error('The stand-in for the installed app closed early')));
});
installedReady.catch(() => {});

// A covered window stops drawing on macOS, and notices only leave on a drawn frame.
app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');
app.setPath('appData', appData);
dialog.showErrorBox = (title, message) => console.log('[error box]', title, message);
dialog.showMessageBoxSync = (...args) => { questions.push(args.at(-1).message); return answer; };
process.on('exit', () => {
  try {
    if (finished) {
      assert.equal(readTarget().title, 'Edited right before quitting');
      passed.push('An edit made right before quitting is on disk after exit');
      console.log(JSON.stringify({ ok: true, passed }, null, 2));
    }
  } catch (error) {
    console.error(error);
    process.exitCode = 1;
  } finally {
    installed.kill();
    fs.rmSync(appData, { recursive: true, force: true });
  }
});

(async () => {
  await installedReady;
  require('../../electron/main.cjs');
  await app.whenReady();
  await until(() => BrowserWindow.getAllWindows()[0], 'window');
  assert.equal(installed.exitCode, null);
  assert.equal(app.getPath('userData'), userData);
  passed.push('Development opens while the installed app is running');
  const page = BrowserWindow.getAllWindows()[0].webContents;
  const js = code => page.executeJavaScript(code, true);
  const button = label => `[...document.querySelectorAll('button')].find(item => item.textContent.trim() === ${JSON.stringify(label)})`;
  const click = async label => { await until(() => js(`Boolean(${button(label)})`), `button ${label}`); await js(`${button(label)}.click()`); };
  const shoot = async name => {
    if (!screenshots) return;
    fs.mkdirSync(screenshots, { recursive: true });
    fs.writeFileSync(path.join(screenshots, `${name}.png`), (await page.capturePage()).toPNG());
  };
  shootFailure = () => shoot('failed');
  await until(() => js('Boolean(document.querySelector("#root")?.children.length)').catch(() => false), 'interface');
  await pause(1500);
  await shoot('1-started');

  if (usesDatabase) {
    assert.match(fs.readFileSync(file, 'utf8'), /^Omvra 2 moved this workspace/);
    assert.equal(readTasks().length, tasks.length);
    passed.push('The workspace moved into the database at start');
  } else {
    assert.equal(fs.existsSync(abandoned), false);
    passed.push('An abandoned temporary copy was removed at start');
  }
  assert.deepEqual(readTarget().notes, tasks[1].notes);

  const card = `[...document.querySelectorAll('button[aria-label="Edit task"]')].find(item => item.closest('[class*="group"], article, li, div[draggable]')?.textContent.includes('task 1') && !item.closest('[role=dialog]'))`;
  const openTask = async () => {
    await until(() => js('!document.querySelector("#title")'), 'dialog closed');
    await until(() => js(`Boolean(${card})`), 'task card');
    await js(`${card}.click()`);
    await until(() => js('Boolean(document.querySelector("#title")?.value)'), 'task dialog');
  };
  const typeTitle = title => js(`(() => {
    const input = document.querySelector('#title');
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, ${JSON.stringify(title)});
    input.dispatchEvent(new Event('input', { bubbles: true }));
  })()`);
  const notice = text => js(`document.body.textContent.includes(${JSON.stringify(text)})`);

  await js(`document.querySelector('.app-sidebar [aria-label="Kanban"]').click()`);
  // Only one card is needed; the first open task is task-1.
  await openTask();
  await typeTitle('Saved task 1');
  await click('Update');
  await until(() => readTarget().title === 'Saved task 1', 'first save');
  assert.deepEqual(readTarget().future, { kept: true });
  assert.equal(readTarget().__mcpRevision, tasks[1].__mcpRevision + 1);
  passed.push('An edit is saved, keeps an unknown field and raises the revision');

  const release = blockSaves();
  await openTask();
  await typeTitle('Unsaved task 1');
  await click('Update');
  await until(() => notice('Your latest changes are not saved'), 'save failure notice');
  await pause(600);
  await shoot('2-save-failed');
  assert.equal(readTarget().title, 'Saved task 1');
  answer = 0;
  app.quit();
  await pause(300);
  assert.equal(questions.length, 1, 'quitting must ask first');
  assert.equal(BrowserWindow.getAllWindows().length, 1);
  passed.push('A failed save is visible, and quitting asks before losing it');

  release();
  await click('Try again');
  await until(() => readTarget().title === 'Unsaved task 1', 'retry');
  await until(async () => !(await notice('Your latest changes are not saved')), 'notice cleared');
  passed.push('The change is saved on retry and the notice goes away');

  // An agent rewrites the description and the title while the form is open.
  await openTask();
  const written = await agentWrites({ taskId: 'task-1', expectedRevision: readTarget().__mcpRevision, description: 'Written by an agent' });
  assert.equal(written.error, undefined, JSON.stringify(written));
  await pause(500);
  await typeTitle('Edited beside an agent task 1');
  await click('Update');
  await until(() => readTarget().title === 'Edited beside an agent task 1', 'edit beside an agent');
  assert.equal(readTarget().notes, 'Written by an agent');
  passed.push('An agent description written through the stdio script while the form was open survives');
  assert.equal(await smokeTest(), 0);
  passed.push('The MCP smoke test passes against this app');
  assert.deepEqual(await js('window.electron.agentRuntime.sessions.workHistory()'), { ok: true, sessions: [], attempts: [] });
  passed.push('The interface can read the agent work history');

  await js(`document.querySelector('.app-sidebar [aria-label="Settings"]').click()`);
  await pause(800);
  const storageTab = `[...document.querySelectorAll('button,[role=tab]')].find(item => /^(storage|data)/i.test(item.textContent.trim().replace(/^[a-z0-9-]*(?=[A-Z])/, '')))`;
  if (await js(`Boolean(${storageTab})`)) await js(`${storageTab}.click()`);
  await until(() => notice('Workspace file on this computer'), 'storage usage');
  await js(`[...document.querySelectorAll('div')].filter(item => item.textContent.startsWith('Storage Usage')).at(-1)?.scrollIntoView({ block: 'center' })`);
  await pause(400);
  await shoot('3-storage-usage');
  passed.push('Settings shows the workspace file size');

  await js(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`);
  await pause(500);
  await openTask();
  await typeTitle('Edited right before quitting');
  finished = true;
  await js(`${button('Update')}.click()`);
  app.quit();
})().catch(async error => { console.error('FAILED', error, { passed }); await shootFailure().catch(() => {}); try { fs.chmodSync(userData, 0o755); } catch {} app.exit(1); });
