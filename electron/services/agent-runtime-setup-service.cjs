const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { readDefaults, readProfiles, saveDefaults, saveProfile, validateProfile } = require('../domain/agent-runtime-profile-service.cjs');
const { checkClaudeModel } = require('../domain/claude-model-names.mjs');
const { buildRuntimeEnvironment } = require('./agent-runtime-environment.cjs');
const { persistObservation, probeConnection, runBoundedCliProbe } = require('./agent-runtime-service.cjs');

const VERSION_TIMEOUT_MS = 5_000;
const KNOWN_APPS = [
  { id: 'codex', name: 'Codex', command: 'codex' },
  { id: 'claude', name: 'Claude Code', command: 'claude' },
  { id: 'opencode', name: 'OpenCode', command: 'opencode' },
];

function describeFile(filePath, filesystem) {
  let stats;
  try { stats = filesystem.statSync(filePath); } catch { return 'missing'; }
  if (!stats.isFile()) return 'not-a-file';
  try { filesystem.accessSync(filePath, fs.constants.X_OK); } catch { return 'not-runnable'; }
  return 'ok';
}

/** Looks for the known agent apps in the usual folders. It runs nothing except each app's own version check. */
async function findAgentApps(options = {}) {
  const filesystem = options.filesystem || fs;
  const environment = options.environment || buildRuntimeEnvironment();
  const endings = (options.platform || process.platform) === 'win32' ? ['.exe'] : [''];
  const folders = (environment.PATH || '').split(path.delimiter).filter(folder => path.isAbsolute(folder));
  return Promise.all(KNOWN_APPS.map(async ({ id, name, command }) => {
    const appPath = folders.flatMap(folder => endings.map(ending => path.join(folder, `${command}${ending}`)))
      .find(candidate => describeFile(candidate, filesystem) === 'ok');
    if (!appPath) return { id, name, found: false };
    const version = await runBoundedCliProbe(options.spawnProcess || spawn, appPath, ['--version'], {
      workspacePath: os.homedir(), timeoutMs: options.timeoutMs || VERSION_TIMEOUT_MS, runtimeName: name,
    }).then(output => output.match(/\d+\.\d+[\w.-]*/)?.[0] || null, () => null);
    return { id, name, found: true, path: appPath, version };
  }));
}

/** True or false only when Claude Code itself says so. Older versions cannot tell, which gives null. */
async function readClaudeSignIn(profile, workspacePath, options) {
  try {
    const output = await runBoundedCliProbe(options.spawnProcess || spawn, profile.executablePath, [...profile.fixedArgs, 'auth', 'status'], {
      workspacePath, timeoutMs: options.timeoutMs || VERSION_TIMEOUT_MS, runtimeName: 'Claude Code',
    });
    const { loggedIn } = JSON.parse(output);
    return typeof loggedIn === 'boolean' ? loggedIn : null;
  } catch { return null; }
}

const check = (id, status, title, detail, fix) => ({ id, status, title, detail, ...(fix ? { fix } : {}) });
const notChecked = (id, title) => check(id, 'not-checked', title, 'Not checked yet');
const signInNotChecked = () => notChecked('sign-in', 'Sign-in');
const modelNotChecked = () => notChecked('model', 'Model');

function checkFolder(workspacePath, filesystem) {
  if (!workspacePath) return check('folder', 'unknown', 'No working folder chosen', 'Each task then needs a folder of its own, or one on its project.');
  if (!path.isAbsolute(workspacePath)) return check('folder', 'failed', 'The working folder needs its full path', workspacePath, 'folder');
  try {
    if (filesystem.statSync(workspacePath).isDirectory()) return check('folder', 'passed', 'Working folder found', workspacePath);
  } catch { /* Reported below. */ }
  return check('folder', 'failed', 'There is no folder at this location', workspacePath, 'folder');
}

function checkLocation(profile, filesystem) {
  const { name, executablePath } = profile;
  const state = describeFile(executablePath, filesystem);
  if (state === 'ok') return check('app', 'passed', `${name} found`, executablePath);
  if (state === 'missing') return check('app', 'failed', 'There is no app at this location', executablePath, 'location');
  return check('app', 'failed', state === 'not-a-file' ? 'This location is a folder, not an app' : 'This file cannot be run as an app', executablePath, 'location');
}

function checkSignIn(name, authentication, mode) {
  if (authentication === 'authenticated') return check('sign-in', 'passed', 'Signed in', `Omvra uses the sign-in you already have in ${name} and never stores it.`);
  if (authentication === 'not-required') return check('sign-in', 'passed', 'No sign-in needed', `${name} says it can work without one.`);
  if (authentication === 'required') return check('sign-in', 'attention', `${name} isn’t signed in`, `Open ${name}, sign in there, then check again. Omvra never sees your password.`);
  return check('sign-in', 'unknown', 'Sign-in can’t be checked', mode === 'claude-stream-json-stdio'
    ? `This version of ${name} doesn’t say if you are signed in. If you aren’t, the task will stop and tell you.`
    : `${name} doesn’t say if you are signed in. If you aren’t, the task will stop and tell you.`);
}

function checkModel({ name, modelPreference, integrationMode }, observation) {
  const models = observation.models || [];
  if (!modelPreference) {
    return check('model', 'passed', `${name} chooses the model`, observation.modelOrMode ? `Its default is ${observation.modelOrMode}.` : 'Nothing to check.');
  }
  if (observation.modelSelection === 'unsupported') return check('model', 'failed', `${name} doesn’t let Omvra choose a model`, 'Use its own default instead.', 'model');
  if (!models.length) return check('model', 'unknown', 'The model can’t be checked', `${name} doesn’t list its models. Work stops with a message if ${modelPreference} isn’t available.`);
  // Claude Code's list is short: it can accept a model that isn't on it.
  if (integrationMode === 'claude-stream-json-stdio' && checkClaudeModel(modelPreference, models)) {
    return check('model', 'unknown', `${name} doesn’t list this model`, `Work stops with a message if ${modelPreference} isn’t available.`);
  }
  return integrationMode === 'claude-stream-json-stdio' || models.some(model => model.id === modelPreference)
    ? check('model', 'passed', 'Model available', modelPreference)
    : check('model', 'failed', 'This model isn’t available', modelPreference, 'model');
}

/**
 * Checks a connection that is still being set up. Each check has its own result, and nothing is saved.
 * `stage: 'location'` only looks at the files, so the wizard can show that answer before the app has replied.
 */
async function checkAgentSetup({ profile: input, workspacePath: folder = '', stage = 'connection' } = {}, options = {}) {
  const profile = validateProfile({ ...input, id: input?.id || 'setup' });
  if (profile.integrationMode === 'external-handoff') throw new Error('Only apps that run on this computer can be checked.');
  const filesystem = options.filesystem || fs;
  const workspacePath = typeof folder === 'string' ? folder.trim() : '';
  const { name } = profile;

  const app = checkLocation(profile, filesystem);
  if (app.status !== 'passed') {
    return { ok: false, headline: `${name} didn’t start`, checks: [app, signInNotChecked(), notChecked('folder', 'Working folder'), modelNotChecked()] };
  }
  const location = checkFolder(workspacePath, filesystem);
  // The app starts in this folder, so a missing folder would look like a broken app.
  if (location.status === 'failed') {
    return { ok: false, headline: 'The working folder is missing', checks: [app, signInNotChecked(), location, modelNotChecked()] };
  }
  if (stage === 'location') {
    return { ok: true, checks: [app, check('answer', 'waiting', `Waiting for ${name} to answer`, 'This can take a few seconds.'), signInNotChecked(), location, modelNotChecked()] };
  }

  const startFolder = workspacePath || os.homedir();
  const result = await probeConnection(profile, startFolder, options);
  const { observation } = result;
  if (observation.availability !== 'available') {
    const old = result.state === 'incompatible';
    return {
      ok: false,
      headline: `${name} didn’t ${old ? 'connect' : 'start'}`,
      checks: [
        check('app', 'failed', old ? `${name} can’t work with Omvra` : `${name} didn’t answer`,
          old ? `Update ${name}, or check that this is the right app.` : `Open ${name} once yourself to see if it starts, then check again.`, 'location'),
        signInNotChecked(), location, modelNotChecked(),
      ],
      error: String(result.error || '').slice(0, 400),
      observation,
    };
  }
  let { authentication } = observation;
  if (profile.integrationMode === 'claude-stream-json-stdio') {
    const signedIn = await readClaudeSignIn(profile, startFolder, options);
    if (signedIn !== null) authentication = signedIn ? 'authenticated' : 'required';
  }
  const version = observation.adapterVersion?.match(/\d+\.\d+[\w.-]*/)?.[0];
  const checks = [
    check('app', 'passed', `${name} answered`, [profile.executablePath, version && `Version ${version}`].filter(Boolean).join(' · ')),
    checkSignIn(name, authentication, profile.integrationMode),
    location,
    checkModel(profile, observation),
  ];
  const stopped = checks.find(item => item.status === 'attention' || item.status === 'failed');
  return {
    ok: !stopped,
    headline: !stopped ? `${name} is ready` : stopped.id === 'sign-in' ? `Sign in to ${name}` : stopped.title,
    checks,
    observation: { ...observation, authentication, ...(authentication === 'required' ? { state: 'signed-out' } : {}) },
  };
}

/** Saves a finished setup in one go: the connection, and the defaults that are still empty. Without an earlier result in `options.checked` it checks first. */
async function saveAgentSetup(store, { profile: input, workspacePath = '', saveFolder = false } = {}, options = {}) {
  const result = options.checked || await checkAgentSetup({ profile: input, workspacePath }, options);
  if (!result.ok) return { saved: false, result };
  const known = readProfiles(store).find(item => item.integrationMode === input.integrationMode && item.executablePath === input.executablePath?.trim());
  const profile = saveProfile(store, { ...known, ...input, id: known?.id || input.id, enabled: true });
  persistObservation(store, profile.id, result.observation);
  const defaults = readDefaults(store);
  const defaultExists = readProfiles(store).some(item => item.id === defaults.globalProfileId);
  saveDefaults(store, {
    ...defaults,
    globalProfileId: defaultExists ? defaults.globalProfileId : profile.id,
    globalWorkspacePath: saveFolder ? workspacePath.trim() || null : defaults.globalWorkspacePath,
  });
  return { saved: true, profile, result };
}

module.exports = { checkAgentSetup, findAgentApps, saveAgentSetup };
