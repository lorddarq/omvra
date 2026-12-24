// Walks the "Connect an agent" wizard in the real app, on a temporary workspace of made-up data.
// It saves a picture of every screen, and checks that closing early saves nothing, that finishing
// from Start task starts exactly one session, and that connections made earlier are kept.
// It never opens a real workspace.
//
//   npm run build && npx electron scripts/agent-setup/verify-wizard.cjs <output folder>
//   Add --real to also connect the Codex and Claude Code apps installed on this computer. That only
//   asks them for their version, sign-in and models: no session starts and nothing is sent to a model.
const { app, BrowserWindow, dialog, ipcMain } = require('electron');
const { execFileSync, spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const args = process.argv.slice(process.argv.findIndex(item => item.endsWith('verify-wizard.cjs')) + 1);
const out = args.find(item => !item.startsWith('--'));
if (!out) { console.error('Give an output folder.'); process.exit(1); }
fs.mkdirSync(out, { recursive: true });
const appData = fs.mkdtempSync(path.join(os.tmpdir(), 'omvra-agent-setup-'));
const userData = path.join(appData, 'Omvra');
const repository = path.join(appData, 'launch');
fs.mkdirSync(userData, { recursive: true });
fs.mkdirSync(repository);
const node = execFileSync('/usr/bin/which', ['node'], { encoding: 'utf8' }).trim();
const fakeAgent = path.join(__dirname, '..', 'agent-output-burst', 'fake-agent.cjs');
fs.writeFileSync(path.join(userData, 'omvra-store-dev.json'), JSON.stringify({ omvra: {
  tasks: { v1: [{ id: 'task-1', title: 'Prepare launch brief', status: 'open', notes: 'Made up.', priority: 'normal', size: 's', projectIds: ['1'], swimlaneId: '1', project: 'Launch', assigneeId: 'a1', dependencyIds: [], timeEntries: [], attachments: [], comments: [], __mcpRevision: 1 }] },
  swimlanes: { v1: [{ id: '1', name: 'Launch', color: '#3b82f6', repositoryFolder: repository }] },
  people: { v1: [{ id: 'a1', name: 'Helper', role: 'Agent', kind: 'agentic', agentInstructions: 'Made up.', agentOperationalInstructions: 'Made up.' }] },
  preferences: { v1: { mcpAgentAccessEnabled: true, mcpPort: 40000 + Math.floor(Math.random() * 9000), mcpCapabilityProfile: 'read_only' } },
  onboarding: { v1: { version: 2, status: 'dismissed' } },
} }));
app.setPath('appData', appData);
dialog.showErrorBox = (title, message) => console.error('[error box]', title, message);
dialog.showMessageBoxSync = () => 1;
process.on('exit', () => spawn('/bin/sh', ['-c', 'sleep 2; rm -rf "$1"', 'cleanup', appData], { detached: true, stdio: 'ignore' }).unref());

// Made-up answers stand in for the apps where a state cannot be produced on demand.
const pretend = {};
const calls = {};
const handle = ipcMain.handle.bind(ipcMain);
ipcMain.handle = (channel, listener) => handle(channel, (event, ...rest) => {
  calls[channel] = (calls[channel] || 0) + 1;
  return pretend[channel] ? pretend[channel](...rest) : listener(event, ...rest);
});
const log = console.log;
for (const name of ['log', 'info', 'debug', 'warn']) console[name] = (...items) => { if (process.env.VERBOSE) log(...items); };
require('../../electron/main.cjs');

const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
const problems = [];
const expect = (condition, text) => { if (!condition) problems.push(text); };

(async () => {
  await app.whenReady();
  while (!BrowserWindow.getAllWindows()[0]) await pause(50);
  const window = BrowserWindow.getAllWindows()[0];
  const page = window.webContents;
  page.on('console-message', event => { if (event.level === 'error') problems.push(`console: ${event.message.slice(0, 200)}`); });
  window.unmaximize();
  window.setContentSize(1440, 900);
  const js = code => page.executeJavaScript(code, true);
  const until = async (code, label, limit = 12000) => {
    for (const started = Date.now(); Date.now() - started < limit;) { if (await js(code).catch(() => false)) return true; await pause(60); }
    throw new Error(`Timed out: ${label}`);
  };
  const shoot = async name => { await pause(350); fs.writeFileSync(path.join(out, `${name}.png`), (await page.capturePage()).toPNG()); };
  const button = text => `[...(document.querySelector('.omvra-wizard') || document).querySelectorAll('button,[role=menuitem]')].find(item => item.checkVisibility() && !item.disabled && item.textContent.trim() === ${JSON.stringify(text)})`;
  const press = async text => { await until(`Boolean(${button(text)})`, `button "${text}"`); await js(`(() => { const item = ${button(text)}; item.focus(); item.click(); })()`); await pause(150); };
  const title = text => until(`document.querySelector('.omvra-wizard h2')?.textContent === ${JSON.stringify(text)}`, `screen "${text}"`);
  const fill = (id, value) => js(`(() => { const field = document.getElementById(${JSON.stringify(id)}); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(field, ${JSON.stringify(value)}); field.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  const choose = value => js(`document.querySelector('.omvra-wizard input[value=${value}]').click()`);
  const saved = () => js(`window.electron.agentRuntime.getState().then(answer => answer.value)`);
  const escape = async () => { page.sendInputEvent({ type: 'keyDown', keyCode: 'Escape' }); page.sendInputEvent({ type: 'keyUp', keyCode: 'Escape' }); await pause(400); };
  const startTask = async () => {
    await js(`document.querySelector('.kanban-task-card-ui').click()`);
    await until(`Boolean(document.querySelector('[role=dialog] [aria-label="Task actions"]'))`, 'task menu');
    await js(`document.querySelector('[role=dialog] [aria-label="Task actions"]').click()`);
    await press('Start work');
  };
  const openSettings = async () => {
    await js(`document.querySelector('.app-sidebar [aria-label="Settings"]').click()`);
    await pause(700);
    await js(`[...document.querySelectorAll('button')].find(item => item.checkVisibility() && item.textContent.trim().endsWith('ACP')).click()`);
    await pause(400);
  };

  await until(`Boolean(document.querySelector('.app-sidebar [aria-label="Settings"]'))`, 'interface');
  await js(`document.querySelector('.app-sidebar-group [aria-label="Kanban"]')?.click()`);
  await until(`Boolean(document.querySelector('.kanban-task-card-ui'))`, 'the board');

  const codexPath = '/usr/local/bin/codex';
  const none = () => ({ ok: true, value: [{ id: 'codex', name: 'Codex', found: false }, { id: 'claude', name: 'Claude Code', found: false }, { id: 'opencode', name: 'OpenCode', found: false }] });
  const both = () => ({ ok: true, value: [{ id: 'codex', name: 'Codex', found: true, path: codexPath, version: '1.0.0' }, { id: 'claude', name: 'Claude Code', found: true, path: '/usr/local/bin/claude', version: '2.0.0' }, { id: 'opencode', name: 'OpenCode', found: true, path: '/opt/homebrew/bin/opencode', version: null }] });
  const row = (id, status, text, detail, fix) => ({ id, status, title: text, detail, fix });
  const folderRow = row('folder', 'passed', 'Working folder found', repository);
  const modelRow = row('model', 'passed', 'Codex chooses the model', 'Its default is made-up-model.');
  const answer = value => ({ ok: true, value });

  // From Start task, with nothing installed.
  pretend['agent-runtime/setup/find-apps'] = none;
  await startTask();
  await title('Choose an agent');
  await until(`document.body.innerText.includes('No agent app was found')`, 'nothing found');
  await shoot('07-nothing-found');
  expect(await js(`${button('Continue')} === undefined`), 'Continue works before anything is chosen');
  expect(await js(`document.activeElement?.closest('.omvra-wizard') !== null`), 'Focus is not in the wizard');
  await escape();
  expect(!(await js(`Boolean(document.querySelector('[role=dialog]'))`)), 'Escape did not close the wizard, or left a panel behind');

  // From Start task, with both apps found.
  pretend['agent-runtime/setup/find-apps'] = both;
  await startTask();
  await title('Choose an agent');
  await until(`document.querySelector('.omvra-wizard input[value=codex]')?.checked`, 'Codex chosen');
  await shoot('01-choose');
  let finishCheck;
  pretend['agent-runtime/setup/check'] = () => answer({ ok: true, headline: 'Codex is ready', observation: { models: [{ id: 'made-up-model' }] }, checks: [row('app', 'passed', 'Codex answered', codexPath), row('sign-in', 'passed', 'Signed in', 'Omvra uses the sign-in you already have in Codex and never stores it.'), folderRow, modelRow] });
  await press('Continue');
  await title('Set up Codex');
  await shoot('02-set-up');
  const waiting = [row('app', 'passed', 'Codex found', codexPath), row('answer', 'waiting', 'Waiting for Codex to answer', 'This can take a few seconds.'), row('sign-in', 'not-checked', 'Sign-in', 'Not checked yet'), folderRow, row('model', 'not-checked', 'Model', 'Not checked yet')];
  const ready = pretend['agent-runtime/setup/check'];
  pretend['agent-runtime/setup/check'] = payload => payload.stage === 'location' ? answer({ ok: true, checks: waiting }) : new Promise(resolve => { finishCheck = () => resolve(ready()); });
  await press('Check connection');
  await title('Checking Codex');
  await shoot('09-checking');
  finishCheck();
  await title('Codex is ready');
  await shoot('03-ready');
  await press('Allow changes');
  await shoot('03-ready-changes-allowed');
  await press('Not now');
  expect((await saved()).profiles.length === 0, 'Closing at the last step saved a connection');
  expect(await js(`window.electron.mcp.getCapabilities().then(value => value.data.readOnly)`), 'Closing at the last step changed task access');
  expect(!calls['agent-runtime/sessions/start'], 'A session started without Start task');

  // The states that stop.
  const stopped = async (name, heading, result) => {
    pretend['agent-runtime/setup/check'] = () => answer({ ok: false, ...result });
    await startTask();
    await until(`document.querySelector('.omvra-wizard input[value=codex]')?.checked`, 'Codex chosen');
    await press('Continue');
    await press('Check connection');
    await title(heading);
    await shoot(name);
    expect(!(await js(`Boolean(${button('Start task')})`)), `${name}: Start task is offered`);
  };
  await stopped('10-sign-in', 'Sign in to Codex', { headline: 'Sign in to Codex', checks: [row('app', 'passed', 'Codex answered', codexPath), row('sign-in', 'attention', 'Codex isn’t signed in', 'Open Codex, sign in there, then check again. Omvra never sees your password.'), folderRow, modelRow] });
  await escape();
  delete pretend['agent-runtime/setup/check'];
  // The real check, on an app location where there is nothing.
  await startTask();
  await until(`document.querySelector('.omvra-wizard input[value=codex]')?.checked`, 'Codex chosen');
  await press('Continue');
  await fill('agent-setup-location', path.join(appData, 'no-codex-here'));
  await press('Check connection');
  await title('Codex didn’t start');
  await shoot('11-no-app-here');
  await press('Change location');
  await pause(200);
  expect(await js(`document.activeElement?.id === 'agent-setup-location'`), 'Change location does not go to the field');
  await escape();

  // A full start with the made-up agent, through the real checks and the real session runner.
  await startTask();
  await until(`document.querySelector('.omvra-wizard input[value=codex]')?.checked`, 'Codex chosen');
  await choose('other');
  await press('Continue');
  await title('Set up another ACP agent');
  await shoot('08-another-agent');
  await fill('agent-setup-name', 'Made-up agent');
  await fill('agent-setup-location', node);
  await fill('agent-setup-args', `${fakeAgent} spike 5 1`);
  await press('Check connection');
  await title('Made-up agent is ready');
  await shoot('03-ready-unknown-sign-in');
  expect(await js(`document.querySelector('.omvra-wizard-mark[data-status=unknown]') !== null`), 'An unknown sign-in is not shown as unknown');
  await press('Allow changes');
  await press('Start task');
  await until(`Boolean(document.querySelector('[aria-label="Agent activity"]'))`, 'supervision');
  for (let i = 0; i < 100 && !calls['agent-runtime/sessions/start']; i += 1) await pause(100);
  await pause(2500);
  await shoot('12-started');
  const sessions = await js(`window.electron.agentRuntime.sessions.list({ taskId: 'task-1', limit: 100 }).then(value => value.bindings.length)`);
  expect(calls['agent-runtime/sessions/start'] === 1 && sessions === 1, `Finishing made ${calls['agent-runtime/sessions/start'] || 0} start requests and ${sessions} sessions instead of 1`);
  expect((await js(`window.electron.mcp.getCapabilities().then(value => value.data.capabilityProfile)`)) === 'task_write', 'Allow changes was not saved');
  const first = (await saved()).profiles;
  expect(first.length === 1, `${first.length} connections were saved instead of 1`);
  await escape();

  // Settings.
  await openSettings();
  await shoot('06-settings-connected');
  await js(`document.querySelector('[aria-label="Made-up agent actions"]').focus()`);
  page.sendInputEvent({ type: 'keyDown', keyCode: 'Return' }); page.sendInputEvent({ type: 'char', keyCode: 'Return' }); page.sendInputEvent({ type: 'keyUp', keyCode: 'Return' });
  await until(`document.querySelectorAll('[role=menuitem]').length === 3`, 'the agent menu');
  await shoot('06-settings-menu');
  await press('Remove');
  await until(`Boolean(document.querySelector('[role=alertdialog]'))`, 'the remove question');
  await shoot('06-settings-remove');
  await js(`[...document.querySelectorAll('[role=alertdialog] button')].find(item => item.textContent.trim() === 'Cancel').click()`);
  await pause(400);
  if (args.includes('--real')) {
    delete pretend['agent-runtime/setup/find-apps'];
    for (const [value, name] of [['codex', 'Codex'], ['claude', 'Claude Code']]) {
      await press('Connect another agent');
      await until(`Boolean(document.querySelector('.omvra-wizard input[value=${value}]:not(:disabled)'))`, `${name} listed`, 20000);
      await until(`document.querySelector('.omvra-wizard input[value=${value}]').closest('label').innerText.includes('Found')`, `${name} found`, 20000);
      await choose(value);
      await press('Continue');
      await title(`Set up ${name}`);
      expect(await js(`document.getElementById('agent-setup-location').value !== ''`), `${name}: the location is not filled in`);
      if (value === 'codex') { await until(`document.querySelectorAll('#agent-setup-model option').length > 1`, 'Codex models', 20000).catch(error => problems.push(error.message)); await shoot('real-codex-set-up'); }
      await press('Check connection');
      await until(`Boolean(document.querySelector('.omvra-wizard h2')?.textContent.match(/is ready|Sign in to|didn/))`, `${name} checked`, 25000);
      await shoot(`real-${value}`);
      expect(await js(`document.querySelector('.omvra-wizard h2').textContent === ${JSON.stringify(`${name} is ready`)}`), `${name} is not ready`);
      await press('Done');
      await until(`!document.querySelector('.omvra-wizard')`, `${name} saved`);
    }
    await pause(500);
    await shoot('06-settings-real');
    const after = (await saved()).profiles;
    expect(after.length === 3 && JSON.stringify(after[0]) === JSON.stringify(first[0]), 'An earlier connection changed');
  }
  // Remove everything, to see the empty page.
  for (const { id } of (await saved()).profiles) await js(`window.electron.agentRuntime.deleteProfile(${JSON.stringify(id)})`);
  await escape(); await escape();
  await openSettings();
  await shoot('04-settings-empty');
  pretend['agent-runtime/setup/find-apps'] = both;
  await press('Connect an agent');
  await title('Choose an agent');
  await shoot('05-settings-choose');
  await escape();
  expect(await js(`document.activeElement?.textContent.trim() === 'Connect an agent'`), 'Focus did not return to Connect an agent');
  log(JSON.stringify({ pictures: fs.readdirSync(out).length, problems }, null, 1));
  app.exit(problems.length ? 1 : 0);
})().catch(error => { log('FAILED', error.message, JSON.stringify(problems)); app.exit(1); });
