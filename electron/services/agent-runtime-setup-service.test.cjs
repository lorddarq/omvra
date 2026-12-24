const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { readDefaults, readProfiles, saveDefaults, saveProfile } = require('../domain/agent-runtime-profile-service.cjs');
const { checkAgentSetup, findAgentApps, saveAgentSetup } = require('./agent-runtime-setup-service.cjs');

const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'omvra-agent-setup-'));
test.after(() => fs.rmSync(folder, { recursive: true, force: true }));
const makeApp = (name, mode = 0o755) => { const file = path.join(folder, name); fs.writeFileSync(file, '', { mode }); return file; };
const createStore = () => { const values = new Map(); return { values, get: key => values.get(key), set: (key, value) => values.set(key, value) }; };

/** Answers every command with made-up text, and records what was run. */
function fakeSpawn(answer) {
  const runs = [];
  const spawnProcess = (command, args) => {
    runs.push([path.basename(command), ...args]);
    const child = new EventEmitter();
    child.stdout = new EventEmitter(); child.stderr = new EventEmitter(); child.kill = () => { child.killed = true; };
    const { output = '', code = 0 } = answer(command, args) || {};
    setImmediate(() => { child.stdout.emit('data', output); child.emit('exit', code); });
    return child;
  };
  return { runs, spawnProcess };
}
const claudeHelp = '--print --input-format --output-format stream-json';
const claude = (signIn) => fakeSpawn((_, args) => {
  if (args.includes('--version')) return { output: '2.1.0 (Claude Code)' };
  if (args.includes('--help')) return { output: claudeHelp };
  return signIn;
});
const profile = (extra = {}) => ({ id: 'new', name: 'Claude Code', integrationMode: 'claude-stream-json-stdio', executablePath: makeApp('claude'), fixedArgs: [], enabled: true, ...extra });
const byId = result => Object.fromEntries(result.checks.map(item => [item.id, item]));

test('finding apps returns name, version and path, and only runs a version check', async () => {
  const codex = makeApp('codex');
  makeApp('opencode', 0o644);
  fs.rmSync(path.join(folder, 'claude'), { force: true });
  const { runs, spawnProcess } = fakeSpawn(() => ({ output: 'codex-cli 0.172.0\n' }));
  const apps = await findAgentApps({ environment: { PATH: ['relative/bin', folder].join(path.delimiter) }, platform: 'darwin', spawnProcess });
  assert.deepEqual(apps, [
    { id: 'codex', name: 'Codex', found: true, path: codex, version: '0.172.0' },
    { id: 'claude', name: 'Claude Code', found: false },
    { id: 'opencode', name: 'OpenCode', found: false },
  ]);
  assert.deepEqual(runs, [['codex', '--version']]);
});

test('an app whose version check fails is still found, with an unknown version', async () => {
  makeApp('codex');
  const { spawnProcess } = fakeSpawn(() => ({ code: 1 }));
  const [codex] = await findAgentApps({ environment: { PATH: folder }, platform: 'darwin', spawnProcess });
  assert.equal(codex.found, true);
  assert.equal(codex.version, null);
});

test('a wrong app location stops the other checks and points at the field to fix', async () => {
  const { runs, spawnProcess } = claude();
  const result = await checkAgentSetup({ profile: profile({ executablePath: path.join(folder, 'nothing-here') }), workspacePath: folder }, { spawnProcess });
  assert.equal(result.ok, false);
  assert.equal(byId(result).app.fix, 'location');
  assert.deepEqual(result.checks.slice(1).map(item => item.status), ['not-checked', 'not-checked', 'not-checked']);
  assert.equal(runs.length, 0);
});

test('a missing working folder is reported as the folder, not as a broken app', async () => {
  const { runs, spawnProcess } = claude();
  const result = await checkAgentSetup({ profile: profile(), workspacePath: path.join(folder, 'gone') }, { spawnProcess });
  assert.equal(byId(result).app.status, 'passed');
  assert.equal(byId(result).folder.fix, 'folder');
  assert.equal(result.ok, false);
  assert.equal(runs.length, 0);
});

test('the location stage starts nothing', async () => {
  const { runs, spawnProcess } = claude();
  const result = await checkAgentSetup({ profile: profile(), workspacePath: folder, stage: 'location' }, { spawnProcess });
  assert.equal(byId(result).answer.status, 'waiting');
  assert.equal(runs.length, 0);
});

test('Claude sign-in is passed or stopped only when Claude says so, and otherwise unknown', async () => {
  const run = async signIn => { const { spawnProcess } = claude(signIn); return checkAgentSetup({ profile: profile(), workspacePath: folder }, { spawnProcess }); };
  const signedIn = await run({ output: '{"loggedIn": true, "email": "someone@example.com"}' });
  assert.equal(byId(signedIn)['sign-in'].status, 'passed');
  assert.equal(JSON.stringify(signedIn).includes('someone@example.com'), false);
  const signedOut = await run({ output: '{"loggedIn": false}' });
  assert.equal(signedOut.ok, false);
  assert.equal(byId(signedOut)['sign-in'].status, 'attention');
  const old = await run({ code: 1 });
  assert.equal(old.ok, true);
  assert.equal(byId(old)['sign-in'].status, 'unknown');
});

test('a chosen model that cannot be listed is unknown, never passed', async () => {
  const { spawnProcess } = claude({ output: '{"loggedIn": true}' });
  const result = await checkAgentSetup({ profile: profile({ modelPreference: 'made-up-model' }), workspacePath: folder }, { spawnProcess });
  assert.equal(byId(result).model.status, 'unknown');
});

test('an app that does not answer fails with a next step', async () => {
  const { spawnProcess } = fakeSpawn(() => ({ code: 1 }));
  const result = await checkAgentSetup({ profile: profile(), workspacePath: folder }, { spawnProcess });
  assert.equal(result.ok, false);
  assert.equal(byId(result).app.status, 'failed');
  assert.equal(byId(result)['sign-in'].status, 'not-checked');
});

test('saving writes the connection and the empty default, and a failed check writes nothing', async () => {
  const store = createStore();
  const failing = fakeSpawn(() => ({ code: 1 }));
  assert.equal((await saveAgentSetup(store, { profile: profile(), workspacePath: folder }, failing)).saved, false);
  assert.equal(store.values.size, 0);

  const working = claude({ output: '{"loggedIn": true}' });
  const saved = await saveAgentSetup(store, { profile: profile(), workspacePath: folder }, working);
  assert.equal(saved.saved, true);
  assert.equal(readDefaults(store).globalProfileId, 'new');
  assert.equal(readDefaults(store).globalWorkspacePath, null);
  await saveAgentSetup(store, { profile: profile(), workspacePath: folder, saveFolder: true }, working);
  assert.equal(readDefaults(store).globalWorkspacePath, folder);
});

test('setting up an app that is already connected updates it and keeps the other defaults', async () => {
  const store = createStore();
  saveProfile(store, profile({ id: 'old', permissionMode: 'plan' }));
  saveProfile(store, { id: 'other', name: 'Other', integrationMode: 'acp-local-stdio', executablePath: '/usr/bin/other', enabled: true });
  saveDefaults(store, { globalProfileId: 'other', projectProfileIds: { 1: 'old' } });
  await saveAgentSetup(store, { profile: profile(), workspacePath: folder }, claude({ output: '{"loggedIn": true}' }));
  assert.deepEqual(readProfiles(store).map(item => item.id), ['old', 'other']);
  assert.equal(readProfiles(store)[0].permissionMode, 'plan');
  assert.equal(readDefaults(store).globalProfileId, 'other');
  assert.deepEqual(readDefaults(store).projectProfileIds, { 1: 'old' });
});
