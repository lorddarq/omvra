// Runs the real app (main process, SQLite history, preload, built interface) on a temporary
// workspace with a made-up agent, and measures how the interface holds up while it streams.
// It never opens a real workspace or contacts a provider. A window opens while it runs.
//
//   npm run build && npx electron scripts/agent-output-burst/verify-app.cjs steady 100 60
//   npx electron scripts/agent-output-burst/verify-app.cjs spike 2000 4
//
// Set BURST_MCP_PORT to run `npm run mcp:smoke -- --endpoint …` against this temporary app.
// Add --measure to print figures without failing on the targets.
const { app, BrowserWindow, dialog } = require('electron');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { monitorEventLoopDelay } = require('node:perf_hooks');
const { execFileSync, spawn } = require('node:child_process');
const { Worker } = require('node:worker_threads');

const args = process.argv.slice(process.argv.findIndex(item => item.endsWith('verify-app.cjs')) + 1);
const measureOnly = args.includes('--measure');
const [mode = 'steady', rate = '100', seconds = '60'] = args.filter(item => !item.startsWith('--'));
const total = mode === 'steady' ? Number(rate) * Number(seconds) : Number(rate);
const appData = fs.mkdtempSync(path.join(os.tmpdir(), 'omvra-burst-'));
const userData = path.join(appData, 'Omvra');
const repository = path.join(appData, 'made-up-repository');
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
const percentile = (values, fraction) => values.length ? Math.round([...values].sort((a, b) => a - b)[Math.min(values.length - 1, Math.floor(values.length * fraction))] * 10) / 10 : null;

// Count what crosses each boundary without changing it.
const counts = { storageMessages: 0, eventWrites: 0, eventRows: 0, ipc: {}, deliveryOutputs: 0 };
let counting = false;
const post = Worker.prototype.postMessage;
Worker.prototype.postMessage = function counted(message, ...rest) {
  if (counting && message?.method) {
    counts.storageMessages += 1;
    if (message.method === 'appendBatch') { counts.eventWrites += 1; counts.eventRows += message.input.length; }
  }
  return post.call(this, message, ...rest);
};

fs.mkdirSync(userData, { recursive: true });
fs.mkdirSync(repository);
const now = '2026-01-01T00:00:00.000Z';
const { makeWorkspace } = require('../workspace-storage/benchmark.cjs');
const tasks = makeWorkspace(1)['omvra.tasks.v1'];
tasks[1] = { ...tasks[1], id: 'burst-task', title: 'Made-up burst task', assigneeId: 'agent-1', swimlaneId: '1', status: 'open', archived: false };
const node = execFileSync('/usr/bin/which', ['node'], { encoding: 'utf8' }).trim();
fs.writeFileSync(path.join(userData, 'omvra-store-dev.json'), JSON.stringify({ omvra: {
  tasks: { v1: tasks },
  people: { v1: [{ id: 'agent-1', name: 'Made-up agent', role: 'Tester', kind: 'agentic', color: '#3b82f6', agentInstructions: 'Made up.', agentOperationalInstructions: 'Made up.' }] },
  onboarding: { v1: { version: 2, status: 'dismissed' } },
  swimlanes: { v1: [{ id: '1', name: 'Made-up project', color: '#3b82f6', repositoryFolder: repository }] },
  preferences: { v1: { mcpAgentAccessEnabled: true, mcpPort: Number(process.env.BURST_MCP_PORT) || 40000 + Math.floor(Math.random() * 9000), mcpCapabilityProfile: 'task_write' } },
  agentRuntimeProfiles: { v1: { schemaVersion: 1, profiles: [{ schemaVersion: 1, id: 'made-up', name: 'Made-up agent', integrationMode: 'acp-local-stdio', executablePath: node, fixedArgs: [path.join(__dirname, 'fake-agent.cjs'), mode, rate, seconds], enabled: true, createdAt: now, updatedAt: now }] } },
  agentRuntimeDefaults: { v1: { schemaVersion: 1, acpRuntimeAccessEnabled: true, globalProfileId: 'made-up', globalWorkspacePath: repository, projectProfileIds: {} } },
} }));
app.setPath('appData', appData);
dialog.showErrorBox = (title, message) => console.error('[error box]', title, message);
dialog.showMessageBoxSync = () => 0;
// Electron's helper processes write a little after exit, so the folder is removed just after them.
process.on('exit', () => spawn('/bin/sh', ['-c', 'sleep 2; rm -rf "$1"', 'cleanup', appData], { detached: true, stdio: 'ignore' }).unref());
for (const name of ['log', 'info', 'debug', 'warn']) { const original = console[name]; console[name] = (...items) => { if (process.env.VERBOSE || items[0] === 'RESULT') original(...items); }; }

require('../../electron/main.cjs');

(async () => {
  await app.whenReady();
  for (let i = 0; i < 100 && !BrowserWindow.getAllWindows()[0]; i += 1) await pause(50);
  const window = BrowserWindow.getAllWindows()[0];
  const page = window.webContents;
  page.setBackgroundThrottling(false);
  const js = code => page.executeJavaScript(code, true);
  const until = async (code, label, limit = 15000) => {
    for (const started = Date.now(); Date.now() - started < limit;) { if (await js(code).catch(() => false)) return; await pause(50); }
    throw new Error(`Timed out: ${label}`);
  };
  let permissionSentAt = null;
  const failures = [];
  const send = page.send;
  page.send = function counted(channel, payload, ...rest) {
    if (payload?.kind === 'storage-failure') failures.push(payload.error);
    if (counting) {
      const key = channel === 'agent-runtime/event' ? `${channel}:${payload?.kind}` : channel;
      counts.ipc[key] = (counts.ipc[key] || 0) + 1;
      if (channel === 'agent-runtime/delivery' && payload.kind !== 'state') counts.deliveryOutputs += 1;
    }
    if (!permissionSentAt && payload?.requestId === 'ask-1') permissionSentAt = Date.now();
    return send.call(this, channel, payload, ...rest);
  };
  await until('Boolean(document.querySelector("#root")?.children.length)', 'interface');
  await pause(1500);
  await js(`(() => {
    const seen = window.__burst = { long: [], input: [], renders: 0, permissionAt: null, text: '', truncatedText: false };
    new PerformanceObserver(list => list.getEntries().forEach(entry => seen.long.push(entry.duration))).observe({ type: 'longtask' });
    for (const type of ['keydown', 'mousedown']) window.addEventListener(type, event => requestAnimationFrame(() => setTimeout(() => seen.input.push(performance.now() - event.timeStamp))), true);
    new MutationObserver(() => {
      if (!seen.permissionAt && [...document.querySelectorAll('button')].some(item => item.textContent.trim() === 'Allow')) seen.permissionAt = Date.now();
      const text = document.querySelector('[aria-label="Agent activity"] p.whitespace-pre-wrap')?.textContent || '';
      if (text !== seen.text) { seen.text = text; seen.renders += 1; }
    }).observe(document.body, { subtree: true, childList: true, characterData: true });
  })()`);
  const start = await js(`(async () => {
    const runtime = window.electron.agentRuntime;
    const request = { taskId: 'burst-task', projectId: '1', executionProfileId: 'made-up', workspacePath: ${JSON.stringify(repository)}, expectedRevision: ${tasks[1].__mcpRevision} };
    const ready = await runtime.prepareExecution(request);
    if (!ready.ok) return JSON.stringify(ready).slice(0, 900);
    window.__run = runtime.sessions.start({ ...request, confirmed: true, expectedContractDigest: ready.contractDigest, idempotencyKey: 'burst' }).then(result => { window.__result = result.ok ? 'ok' : result.error || 'failed'; });
    return 'ok';
  })()`);
  if (start !== 'ok') throw new Error(start);
  counting = true;
  const delay = monitorEventLoopDelay({ resolution: 5 });
  delay.enable();
  const startedAt = Date.now();
  const openSupervision = async () => {
    await until(`(() => { const item = document.querySelector('.app-sidebar [aria-label^="Notifications"]'); if (item) item.click(); return Boolean(item); })()`, 'Notifications');
    await until(`(() => {
      if (document.querySelector('[aria-label="Agent activity"]')) return true;
      const named = (scope, text) => [...document.querySelectorAll(scope + ' button')].find(entry => entry.textContent.includes(text));
      named('nav[aria-label="Notifications"]', 'Made-up burst task')?.click();
      named('.notifications-main', 'Follow the session')?.click();
      return false;
    })()`, 'supervision');
  };
  await openSupervision();
  let reopened = mode === 'steady' ? false : null;

  let answered = mode !== 'steady';
  const field = () => js(`(() => { const item = document.querySelector('[aria-label="Agent activity"]')?.parentElement.querySelector('textarea'); if (!item || item.disabled) return null; item.focus(); const box = item.getBoundingClientRect(); return { x: Math.round(box.x + 20), y: Math.round(box.y + 10) }; })()`);
  const deadline = Date.now() + (Number(seconds) + 25) * 1000;
  let typed = 0;
  while (Date.now() < deadline && !(await js('window.__result'))) {
    const spot = await field();
    if (spot) {
      page.sendInputEvent({ type: 'mouseDown', ...spot, button: 'left', clickCount: 1 });
      page.sendInputEvent({ type: 'mouseUp', ...spot, button: 'left', clickCount: 1 });
      page.sendInputEvent({ type: 'keyDown', keyCode: 'a' });
      page.sendInputEvent({ type: 'char', keyCode: 'a' });
      page.sendInputEvent({ type: 'keyUp', keyCode: 'a' });
      typed += 1;
    }
    if (reopened === false && Date.now() - startedAt > Number(seconds) * 200) {
      // Close and reopen supervision while text is still arriving.
      await js(`document.querySelector('[aria-label="Minimize supervision"]').click()`);
      await until(`!document.querySelector('[aria-label="Agent activity"]')`, 'supervision closed');
      const before = await js('window.__burst.text');
      await openSupervision();
      await until(`(document.querySelector('[aria-label="Agent activity"] p.whitespace-pre-wrap')?.textContent || '').startsWith(${JSON.stringify(before)})`, 'earlier text after reopening');
      reopened = true;
    }
    if (!answered) answered = await js(`(() => { const item = [...document.querySelectorAll('button')].find(entry => entry.textContent.trim() === 'Allow'); if (item) item.click(); return Boolean(item); })()`);
    await pause(150);
  }
  const elapsed = (Date.now() - startedAt) / 1000;
  await pause(600);
  counting = false;
  delay.disable();
  const seen = await js('({ ...window.__burst, result: window.__result || "no result", field: document.querySelector(\'[aria-label="Agent activity"]\')?.parentElement.querySelector("textarea")?.value.length ?? null })');
  const diagnostics = (await js('window.electron.agentRuntime.sessions.getDeliveryDiagnostics?.() ?? null').catch(() => null))?.value;
  const expected = Array.from({ length: total }, (_, index) => `w${index}`).join(' ');
  const shown = seen.text.trim();
  // Only the newest 20,000 characters are kept, so a long run shows the end of the text.
  const complete = shown.length > 0 && expected.endsWith(shown) && (shown.length === expected.length || shown.length > 19000);
  const report = {
    mode, messages: total, seconds: Math.round(elapsed * 10) / 10, sessionResult: seen.result, storageFailures: failures,
    output: { complete, shownCharacters: shown.length, expectedCharacters: expected.length },
    storage: { messages: counts.storageMessages, eventWrites: counts.eventWrites, eventRows: counts.eventRows },
    ipc: { ...counts.ipc, outputsPerSecond: Math.round(counts.deliveryOutputs / elapsed * 10) / 10 },
    screenUpdates: { total: seen.renders, perSecond: Math.round(seen.renders / elapsed * 10) / 10 },
    inputDelayMs: { samples: seen.input.length, median: percentile(seen.input, 0.5), p95: percentile(seen.input, 0.95), slowest: percentile(seen.input, 1), typed, received: seen.field },
    longTasksMs: { count: seen.long.length, longest: percentile(seen.long, 1) },
    mainDelayMs: { p95: Math.round(delay.percentile(95) / 1e5) / 10, slowest: Math.round(delay.max / 1e5) / 10 },
    permissionMs: mode === 'steady' ? { receivedToShown: permissionSentAt && seen.permissionAt ? seen.permissionAt - permissionSentAt : null, answered } : undefined,
    reopenedWithText: reopened,
    delivery: diagnostics ? { highWater: diagnostics.highWater, timers: diagnostics.timers } : undefined,
  };
  console.log('RESULT', JSON.stringify(report, null, 2));
  const missed = [
    [seen.result === 'ok' && !failures.length, 'the session finished without a storage failure'],
    [complete, 'all output arrived in order'],
    [reopened !== false && answered, 'the request was answered and supervision reopened with its text'],
    [report.inputDelayMs.samples > 0 && report.inputDelayMs.p95 < 100, 'input p95 under 100 ms'],
    [report.screenUpdates.perSecond <= 20, 'at most 20 screen updates per second'],
    [(report.longTasksMs.longest || 0) <= 200, 'no long task over 200 ms'],
    [counts.eventWrites <= total / 4, 'at least four times fewer history writes than messages'],
  ].filter(([ok]) => !ok).map(([, label]) => label);
  if (missed.length) console.log('RESULT', 'MISSED', missed);
  process.exitCode = missed.length && !measureOnly ? 1 : 0;
  app.exit(process.exitCode);
})().catch(error => { console.error(error); app.exit(1); });
