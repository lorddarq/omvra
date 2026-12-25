// Two made-up computers trade work through folders that behave like iCloud Drive,
// while their processes are killed at random moments. Every save is noted in a
// separate log, so lost or doubled work is counted exactly. Uses temporary folders only.
//
//   node scripts/workspace-storage/crash-soak.cjs [rounds] [seed] [database|json]
//
// Each computer runs the real storage, move, folder and sync services in its own
// process, with its own copy of the folder. Files reach the other folder late, out of
// order, cut short first, or twice.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { isDeepStrictEqual } = require('node:util');

const TASKS = 'omvra.tasks.v1';
const STORAGE = process.env.OMVRA_SOAK_STORAGE || process.argv[4] || 'database';
const quiet = { log() {}, warn() {}, error() {} };
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));

function randomFrom(seed) {
  let state = seed >>> 0;
  return () => { state = (state + 0x6d2b79f5) >>> 0; let t = Math.imul(state ^ (state >>> 15), state | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const readLog = file => (fs.existsSync(file) ? fs.readFileSync(file, 'utf8').split('\n').filter(Boolean).flatMap(line => { try { return [JSON.parse(line)]; } catch { return []; } }) : []);

/** Which logged saves are missing or doubled. The added-up minutes are compared separately. */
function check(tasks, log) {
  const problems = [];
  const byId = new Map(tasks.map(task => [task.id, task]));
  if (byId.size !== tasks.length) problems.push('a task is there twice');
  const intents = log.filter(entry => entry.step === 'start');
  const saved = new Set(log.filter(entry => entry.step === 'saved').map(entry => entry.op));
  for (const { op, kind } of intents.filter(entry => saved.has(entry.op))) {
    if (kind === 'add' && !byId.has(op)) problems.push(`lost task ${op}`);
    if (kind === 'log' && !byId.get('shared')?.tags.includes(op)) problems.push(`lost logged time ${op}`);
  }
  return problems;
}

/** How far the total is from the logged time that is there. */
function minutesOff(tasks, log) {
  const shared = tasks.find(task => task.id === 'shared');
  const expected = log.filter(entry => entry.step === 'start' && entry.kind === 'log' && shared.tags.includes(entry.op)).reduce((sum, entry) => sum + entry.minutes, 0);
  return shared.timeSpentMinutes - expected;
}

async function runComputer({ name, directory, folderPath, logFile, mode, seed }) {
  const Store = require('electron-store');
  const { openWorkspace } = require('../../electron/services/workspace-open.cjs');
  const { createWorkspaceFolderService } = require('../../electron/services/workspace-folder.cjs');
  const { createWorkspaceSyncService } = require('../../electron/services/workspace-sync.cjs');
  const random = randomFrom(seed);
  const { store, storage, close } = openWorkspace({ Store, directory, name: 'omvra-store', allowMove: STORAGE === 'database', logger: quiet });
  if (storage !== STORAGE) throw new Error(`expected ${STORAGE}`);
  const problems = check(store.get(TASKS), readLog(logFile));
  if (problems.length) { console.log(JSON.stringify({ problems })); process.exit(3); }
  const folder = createWorkspaceFolderService({ store, dataFolder: directory, logger: quiet, timeoutMs: 2000 });
  const sync = createWorkspaceSyncService({ store, carrier: folder.carrier, computerName: name, home: `/Users/${name}`, quietMs: 40, betweenCopiesMs: 80, checkEveryMs: 60, uploadCheckMs: 1000, logger: quiet });
  if (mode.link) {
    const first = await folder.link({ path: folderPath });
    if (first.code === 'CONFIRM_REPLACE') await folder.link({ path: folderPath, replaceWorkspaceId: first.workspaceId });
    await sync.linkChanged({ created: first.code !== 'CONFIRM_REPLACE' });
  }
  if (mode.settle || mode.link) {
    await sync.sync();
    await sync.publishNow();
    sync.stop();
    console.log(JSON.stringify({ tasks: store.get(TASKS), status: sync.describe() }));
    close();
    return;
  }
  const note = entry => fs.appendFileSync(logFile, `${JSON.stringify(entry)}\n`);
  const passes = (async () => { for (;;) { await sync.sync(); await pause(random() * 40); } })();
  passes.catch(error => { console.error(error); process.exit(4); });
  for (let index = 0; ; index += 1) {
    const op = `${name}-${process.pid}-${index}`;
    const tasks = store.get(TASKS);
    if (random() < 0.6) {
      note({ op, kind: 'add', step: 'start' });
      store.set(TASKS, [...tasks, { id: op, title: op, status: 'open', swimlaneId: 'p', __mcpRevision: 1, notes: 'made-up '.repeat(40) }]);
    } else {
      const minutes = 1 + Math.floor(random() * 30);
      note({ op, kind: 'log', step: 'start', minutes });
      store.set(TASKS, tasks.map(task => (task.id === 'shared' ? { ...task, tags: [...task.tags, op], timeSpentMinutes: task.timeSpentMinutes + minutes, __mcpRevision: task.__mcpRevision + 1 } : task)));
    }
    note({ op, step: 'saved' });
    await pause(random() * 60);
  }
}

/** Stands in for iCloud: brings new files to the other folder, badly on purpose, and removes what was removed. */
function createCloud(folders, random) {
  const known = new Map(); // file -> which folders have had it
  const files = folder => fs.readdirSync(folder, { recursive: true, withFileTypes: true }).filter(item => item.isFile() && !item.name.endsWith('.tmp') && !item.name.startsWith('.')).map(item => path.relative(folder, path.join(item.parentPath, item.name)));
  const seen = { late: 0, cutShort: 0, twice: 0 };
  function deliver({ all = false } = {}) {
    for (const from of folders) for (const to of folders) {
      if (from === to) continue;
      let present = [];
      try { present = files(from); } catch { continue; }
      if (random() < 0.5) present.reverse();
      for (const file of present) {
        const had = known.get(file) || new Set([from]);
        known.set(file, had);
        had.add(from);
        const target = path.join(to, file);
        if (had.has(to) && !fs.existsSync(target)) { fs.rmSync(path.join(from, file), { force: true }); continue; } // removed there
        if (fs.existsSync(target) && !(all && fs.statSync(target).size !== fs.statSync(path.join(from, file)).size)) continue;
        if (!all && random() < 0.55) { seen.late += 1; continue; }
        try {
          const content = fs.readFileSync(path.join(from, file));
          fs.mkdirSync(path.dirname(target), { recursive: true });
          if (!all && file.startsWith('copies') && random() < 0.15) {
            seen.cutShort += 1;
            fs.writeFileSync(target, content.subarray(0, content.length >> 1));
            setTimeout(() => { try { if (fs.existsSync(target)) fs.writeFileSync(target, content); } catch { /* folder gone */ } }, 60);
          } else fs.writeFileSync(target, content);
          if (!all && file.startsWith('copies') && random() < 0.03) { seen.twice += 1; fs.writeFileSync(target.replace(/\.omvra$/, ' 2.omvra'), content); }
          had.add(to);
        } catch (error) { if (error.code !== 'ENOENT') throw error; }
      }
    }
  }
  return { deliver, seen };
}

function start(options) {
  const child = spawn(process.execPath, [__filename, '--computer', JSON.stringify(options)], { stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, OMVRA_SOAK_STORAGE: STORAGE } });
  let output = '';
  let errors = '';
  child.stdout.on('data', data => { output += data; });
  child.stderr.on('data', data => { errors += data; });
  const done = new Promise(resolve => child.once('exit', (code, signal) => resolve({ code, signal, output, errors })));
  return { child, done };
}

async function soak(rounds, seed) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'omvra-crash-soak-'));
  const random = randomFrom(seed);
  const computers = ['anna', 'ben'].map(name => ({ name, directory: path.join(root, name), folderPath: path.join(root, `${name}-cloud`), logFile: path.join(root, `${name}.log`) }));
  const logs = computers.map(item => item.logFile);
  const cloud = createCloud(computers.map(item => item.folderPath), random);
  const run = async (computer, mode) => {
    const result = await start({ ...computer, mode, seed: Math.floor(random() * 2 ** 31) }).done;
    if (result.code !== 0) throw new Error(`${computer.name}: ${result.output}${result.errors}`);
    return JSON.parse(result.output.trim().split('\n').at(-1));
  };
  let delivering;
  try {
    for (const { directory, folderPath } of computers) {
      fs.mkdirSync(directory, { recursive: true });
      fs.mkdirSync(folderPath);
      fs.writeFileSync(path.join(directory, 'omvra-store.json'), JSON.stringify({ omvra: { tasks: { v1: [{ id: 'shared', title: 'Shared', status: 'open', swimlaneId: 'p', tags: [], timeSpentMinutes: 0, __mcpRevision: 1 }] }, swimlanes: { v1: [{ id: 'p', name: 'Made up' }] } } }));
    }
    await run(computers[0], { link: true });
    cloud.deliver({ all: true });
    await run(computers[1], { link: true });
    delivering = setInterval(() => cloud.deliver(), 25);
    let kills = 0;
    for (let round = 0; round < rounds; round += 1) {
      const active = random() < 0.4 ? computers : [computers[Math.floor(random() * 2)]];
      await Promise.all(active.map(async computer => {
        const { child, done } = start({ ...computer, mode: {}, seed: Math.floor(random() * 2 ** 31) });
        await pause(150 + random() * 900);
        child.kill('SIGKILL');
        const result = await done;
        if (result.signal !== 'SIGKILL') throw new Error(`${computer.name}, round ${round}: ${result.output}${result.errors}`);
        kills += 1;
      }));
    }
    clearInterval(delivering);
    await pause(100);
    let last;
    let turns = 0;
    for (; turns < 8; turns += 1) {
      last = [];
      for (const computer of computers) { cloud.deliver({ all: true }); last.push(await run(computer, { settle: true })); }
      cloud.deliver({ all: true });
      if (isDeepStrictEqual(last[0].tasks, last[1].tasks) && turns > 0) break;
    }
    const log = logs.flatMap(readLog);
    const problems = last.flatMap((side, index) => check(side.tasks, log).map(problem => `${computers[index].name}: ${problem}`));
    if (!isDeepStrictEqual(last[0].tasks, last[1].tasks)) problems.push('the two computers ended up different');
    const questions = last.map(side => side.status.choices);
    return { storage: STORAGE, seed, kills, savedChanges: log.filter(entry => entry.step === 'saved').length, tasks: last[0].tasks.length, minutesOff: last.map(side => minutesOff(side.tasks, log)), folder: cloud.seen, passesToAgree: turns + 1, questions, problems };
  } finally {
    clearInterval(delivering);
    await pause(100);
    if (process.env.KEEP) console.error('kept', root); else fs.rmSync(root, { recursive: true, force: true });
  }
}

if (process.argv[2] === '--computer') {
  runComputer(JSON.parse(process.argv[3])).catch(error => { console.error(error); process.exit(5); });
} else {
  soak(Number(process.argv[2]) || 40, Number(process.argv[3]) || 1).then(result => { console.log(JSON.stringify(result)); if (result.problems.length || result.minutesOff.some(Boolean)) process.exitCode = 1; }, error => { console.error(error); process.exitCode = 1; });
}
