const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { randomBytes } = require('node:crypto');
const { isDeepStrictEqual } = require('node:util');
const { Worker } = require('node:worker_threads');
const { COPY_FORMAT, copiesToRemove, lastShared, lineage, newestOf, parseCopyName, trimHistory } = require('../domain/workspace-copies.cjs');
const { CHOICES_KEY, digestOf, mergeWorkspaces } = require('../domain/workspace-merge.cjs');
const { isPlainObject } = require('../domain/store-diff.cjs');
const { fromPortable, toPortable } = require('../domain/workspace-portable.cjs');
const { PREFERENCES_KEY, SETTINGS_KEY, fromWorkspaceSettings, toWorkspaceSettings } = require('../domain/workspace-settings.cjs');
const { copyChecked, fileInfo } = require('./workspace-attachments.cjs');
const { LOADED_COPY_KEY, WORKSPACE_KEYS } = require('./workspace-keys.cjs');

const SCHEDULE_OWNER_KEY = 'omvra.goalScheduleOwner.v1';
const SCHEDULE_RUNTIME_KEY = 'omvra.goalScheduleRuntime.v1';
/** Everything else in the workspace is a list. */
const DOCUMENT_KEYS = new Set(['omvra.goalPolicy.v1', SCHEDULE_OWNER_KEY, SETTINGS_KEY]);
const REVISIONED_KEYS = new Set(['omvra.tasks.v1', 'omvra.milestones.v1']);
const COPIES = 'copies';
const OWN_TEMP_FILE = /^\.omvra-[0-9a-f-]{36}\.tmp$/;
const COMBINED_FILE = /^combined_[0-9a-f]{24}\.json$/;
const DAY_MS = 24 * 60 * 60 * 1000;
const KEPT_LOCALLY = 5;
const HISTORY_LIMIT = 200;
const ANSWERED_CHOICE_DAYS = 90;
const PROBLEMS = { ENOSPC: 'full', EDQUOT: 'full', EACCES: 'read-only', EPERM: 'read-only', EROFS: 'read-only' };

const COPY_ID = /^[0-9a-f]{12}$/;

const listOf = value => (Array.isArray(value) ? value : []);
const emptyState = workspaceId => ({ workspaceId, parents: [], graph: {}, extra: {}, computers: {}, unsent: [], lastSaved: null, lastLoaded: null, newerFormat: false, loads: 0, linkedAt: null });

function runWorker(workerData) {
  let worker;
  const result = new Promise((resolve, reject) => {
    worker = new Worker(path.join(__dirname, 'workspace-copy-worker.cjs'), { workerData });
    worker.once('message', resolve);
    worker.once('error', reject);
    worker.once('exit', code => reject(Object.assign(new Error('The copy was not finished.'), { code: 'COPY_FAILED', exit: code })));
  });
  return result;
}

async function writeJson(file, value) {
  const pending = `${file}.pending`;
  await fs.promises.mkdir(path.dirname(file), { recursive: true, mode: 0o700 });
  await fs.promises.writeFile(pending, `${JSON.stringify(value)}\n`, { mode: 0o600, flush: true });
  await fs.promises.rename(pending, file);
}

function hasKnownShape(values) {
  return WORKSPACE_KEYS.every(key => values[key] === undefined || (DOCUMENT_KEYS.has(key) ? isPlainObject(values[key]) : Array.isArray(values[key])));
}

const fieldName = field => ({ notes: 'description', text: 'comment', content: 'comment' })[field] || field.replace(/([A-Z])/g, ' $1').toLowerCase();

/** Follows a choice's path to the object that holds the text. */
function holderOf(record, steps) {
  return steps.slice(0, -1).reduce((node, step) => (
    typeof step === 'string' ? node?.[step] : listOf(node).find(item => item?.id === step.id)
  ), record);
}

/**
 * Carries the workspace between computers through the linked folder. The live
 * database stays here; the folder only ever gets finished copies under new names.
 * One pass takes in what is new in the folder, then publishes what is new here.
 */
function createWorkspaceSyncService({
  store,
  carrier,
  computerName = os.hostname().replace(/\.local$/i, ''),
  home = os.homedir(),
  isAgentRunning = async () => false,
  isEditing = async () => false,
  uploadStatus = async () => 'unknown',
  onChange = () => {},
  now = () => new Date(),
  quietMs = 3_000,
  longestWaitMs = 30_000,
  /** Every copy holds the whole workspace, so a busy agent must not send one after each save. */
  betweenCopiesMs = 30_000,
  checkEveryMs = 30_000,
  uploadCheckMs = 2_000,
  logger = console,
}) {
  const localCopies = path.join(carrier.localFolder, COPIES);
  const stateFile = path.join(carrier.localFolder, 'folder-copies.json');
  const computerFile = path.join(carrier.localFolder, 'computer.json');
  const view = { link: null, folderState: 'not-linked', saving: false, waitingFor: 0, hold: null, problem: null, upload: 'unknown', damaged: 0, unknownFiles: 0, checkedAt: null };
  let computer = null;
  let state = null;
  let applying = false;
  let changeCount = 1; // What this computer has saved since the app opened is unknown, so check once.
  let sentCount = 0;
  let firstChangeAt = 0;
  let lastCopyAt = 0;
  let quietTimer = null;
  let checkTimer = null;
  let uploadTimer = null;
  let uploadChecks = 0;
  let stopped = false;
  let queue = Promise.resolve();
  let lastReport = '';

  const countsOf = values => Object.fromEntries([['tasks', 'omvra.tasks.v1'], ['projects', 'omvra.swimlanes.v1'], ['milestones', 'omvra.milestones.v1']].map(([name, key]) => [name, listOf(values[key]).length]));

  const inOrder = action => {
    const result = queue.then(action);
    queue = result.catch(() => {});
    return result;
  };

  function readComputer() {
    if (computer) return computer;
    try {
      const saved = JSON.parse(fs.readFileSync(computerFile, 'utf8'));
      if (/^[0-9a-f]{12}$/.test(saved.id)) computer = { id: saved.id, name: computerName };
    } catch {
      // First use, or unreadable: a new id only means this looks like another computer.
    }
    if (!computer) {
      computer = { id: randomBytes(6).toString('hex'), name: computerName };
      fs.mkdirSync(carrier.localFolder, { recursive: true, mode: 0o700 });
      fs.writeFileSync(computerFile, `${JSON.stringify({ id: computer.id })}\n`, { mode: 0o600 });
    }
    return computer;
  }

  async function loadState(link) {
    if (state?.workspaceId === link.workspaceId) return;
    let saved = null;
    try {
      saved = JSON.parse(await fs.promises.readFile(stateFile, 'utf8'));
    } catch (error) {
      if (error.code !== 'ENOENT') logger.warn?.('[workspace-sync] The record of loaded copies is unreadable. Both versions will be compared again.');
    }
    // Written together with the loaded work. It is ahead of the file only when the app stopped between the two.
    const loaded = store.get(LOADED_COPY_KEY);
    const loads = Math.max(saved?.loads || 0, loaded?.loads || 0);
    if (loaded?.workspaceId === link.workspaceId && (link.loadPending ? loaded.linkedAt === link.linkedAt : loaded.loads > (saved?.loads || 0))) saved = loaded;
    // Joining again starts over: the folder's work replaces what is here.
    else if (saved?.workspaceId !== link.workspaceId || link.loadPending) saved = null;
    state = { ...emptyState(link.workspaceId), ...saved, loads };
    if (saved === loaded && saved) {
      // Preferences are in another file, so the app may have stopped before they were saved too.
      save(withPreferences({}, store.get(SETTINGS_KEY)));
      await finishLoading(link);
    }
    await adoptSettings();
  }

  /** Saves without taking it for the person's own change. */
  function save(entries) {
    if (Object.keys(entries).length === 0) return;
    applying = true;
    try { store.setMany(entries); } finally { applying = false; }
  }

  function withPreferences(entries, settings) {
    if (!isPlainObject(settings)) return entries;
    const preferences = store.get(PREFERENCES_KEY);
    const next = fromWorkspaceSettings(settings, preferences);
    return next === preferences ? entries : { ...entries, [PREFERENCES_KEY]: next };
  }

  /** An older Omvra passed these on without using them. The folder's choices win, as when joining. */
  async function adoptSettings() {
    const { [SETTINGS_KEY]: theirs, ...extra } = state.extra;
    if (theirs === undefined) return;
    if (isPlainObject(theirs) && !store.get(SETTINGS_KEY)) {
      const settings = { ...toWorkspaceSettings(store.get(PREFERENCES_KEY)), ...theirs };
      save(withPreferences({ [SETTINGS_KEY]: settings }, settings));
    }
    state.extra = extra;
    await saveState();
  }

  /** Brings the shared record up to date with the preferences. Says whether it changed. */
  function refreshSettings() {
    // Until the last load is known to be complete, the preferences may be behind the record.
    if (!state) return false;
    const previous = store.get(SETTINGS_KEY);
    const next = toWorkspaceSettings(store.get(PREFERENCES_KEY), previous, now().toISOString());
    if (next === previous) return false;
    save({ [SETTINGS_KEY]: next });
    return true;
  }

  async function finishLoading(link) {
    await saveState();
    if (link.loadPending) { await carrier.markLoaded(link); link.loadPending = false; }
  }

  const saveState = () => writeJson(stateFile, state);

  /** One slow call to a folder that does not answer must not become many: each blocks a file thread of the whole app. */
  const running = new Map();
  function shared(name, action) {
    if (!running.has(name)) running.set(name, action().finally(() => running.delete(name)));
    return running.get(name);
  }

  function remember(copies) {
    for (const { id, parents, computerId, createdAt } of copies) state.graph[id] ||= { parents, computerId, createdAt };
    state.graph = trimHistory(state.graph, [...copies.map(copy => copy.id), ...state.parents.map(parent => parent.id), ...state.unsent.map(copy => copy.id)], HISTORY_LIMIT);
  }

  function report() {
    const next = JSON.stringify({ ...describe(), checkedAt: null });
    if (next === lastReport) return;
    lastReport = next;
    try { onChange(); } catch (error) { logger.warn?.('[workspace-sync] A status listener failed:', error?.message); }
  }

  function readLocal() {
    const read = key => (store.read ? store.read(key) : store.get(key));
    return Object.fromEntries(WORKSPACE_KEYS.map(key => [key, read(key)]).filter(([, value]) => value !== undefined));
  }

  async function listCopies(link) {
    const reading = shared('list', () => fs.promises.readdir(path.join(link.path, COPIES)).catch(error => { if (error.code === 'ENOENT') return []; throw error; }));
    const names = await carrier.withTimeout(reading, () => { throw Object.assign(new Error('The folder did not answer in time.'), { code: 'FOLDER_SLOW' }); });
    const copies = new Map();
    let unknownFiles = 0;
    for (const name of names) {
      const copy = parseCopyName(name);
      if (copy) { if (!copies.has(copy.id) || !copy.placeholder) copies.set(copy.id, copy); }
      // Sync services put a second version beside the first, such as "… 2.omvra". Never opened, never deleted.
      else if (!name.startsWith('.') && !/^(Icon\r|Thumbs\.db|desktop\.ini)$/.test(name)) unknownFiles += 1;
    }
    return { copies: [...copies.values()], unknownFiles, names };
  }

  /** Brings one copy to this computer and checks it against the checksum in its name. */
  async function fetchCopy(link, copy) {
    const local = path.join(localCopies, copy.name);
    if (await fileInfo(local)) return 'ready';
    if (copy.placeholder) return 'waiting';
    await fs.promises.mkdir(localCopies, { recursive: true, mode: 0o700 });
    const fetching = shared(copy.name, () => copyChecked(path.join(link.path, COPIES, copy.name), localCopies, hash => {
      if (hash !== copy.hash) throw Object.assign(new Error('The copy is damaged.'), { code: 'COPY_DAMAGED' });
      return copy.name;
    })).then(() => 'ready', error => (error.code === 'COPY_DAMAGED' ? 'damaged' : 'waiting'));
    return carrier.withTimeout(fetching, () => 'waiting');
  }

  /** Copies in the folder with work that is not here yet, best first, skipping damaged ones. */
  async function findNew(link, copies) {
    const byId = new Map(copies.map(copy => [copy.id, copy]));
    const loaded = lineage(state.graph, state.parents.map(parent => parent.id));
    const isNew = id => byId.has(id) && !loaded.has(id);
    const bad = new Set();
    for (;;) {
      const open = newestOf(state.graph, copies.map(copy => copy.id).filter(id => isNew(id) && !bad.has(id)));
      const results = await Promise.all(open.map(async id => [byId.get(id), await fetchCopy(link, byId.get(id))]));
      const damaged = results.filter(([, result]) => result === 'damaged');
      if (damaged.length === 0) {
        return { ready: results.filter(([, result]) => result === 'ready').map(([copy]) => copy), waiting: results.filter(([, result]) => result === 'waiting').length, damaged: bad.size };
      }
      damaged.forEach(([copy]) => bad.add(copy.id));
    }
  }

  /** Saves the work and which copy it came from in one write. Loading a copy twice would count its changes twice. */
  function applyValues(portable, replacesAll, nextState) {
    const local = readLocal();
    const next = fromPortable(portable, local, { home });
    const entries = { [LOADED_COPY_KEY]: nextState };
    const removed = [];
    for (const key of WORKSPACE_KEYS) {
      if (next[key] === undefined) {
        if (!replacesAll || local[key] === undefined) continue;
        if (DOCUMENT_KEYS.has(key)) removed.push(key); else entries[key] = [];
      } else if (!isDeepStrictEqual(next[key], local[key])) entries[key] = next[key];
    }
    applying = true;
    try {
      // Only when the folder replaces everything. Stopping after this just replaces it again.
      removed.forEach(key => store.delete(key));
      store.setMany(withPreferences(entries, next[SETTINGS_KEY]));
    } finally {
      applying = false;
    }
  }

  const unknownValues = values => Object.fromEntries(Object.entries(values).filter(([key]) => !WORKSPACE_KEYS.includes(key)));

  async function receive(link) {
    const { copies, unknownFiles } = await listCopies(link);
    view.unknownFiles = unknownFiles;
    remember(copies);
    // The app closed between moving a copy into the folder and writing that down.
    const landed = state.unsent.filter(item => copies.some(copy => copy.id === item.id));
    if (landed.length) {
      landed.forEach(commitSent);
      await saveState();
    }
    state.newerFormat = copies.some(copy => copy.format > COPY_FORMAT);
    const found = await findNew(link, copies);
    view.damaged = found.damaged;
    view.waitingFor = found.waiting;
    // A folder that was set up but holds no work yet: the first copy is still on its way.
    if (link.loadPending && copies.length === 0) view.waitingFor = 1;
    view.hold = null;
    if (found.ready.length === 0) return;

    // Oldest first, so every computer combines them in the same order.
    const heads = found.ready.sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
    const byId = new Map(copies.map(copy => [copy.id, copy]));
    for (const head of heads) {
      const [content] = await readFiles([path.join(localCopies, head.name)], link);
      if (!content || content.id !== head.id || !hasKnownShape(content.values)) {
        view.damaged += 1;
        continue;
      }
      // Copies in between may be gone from the folder, so each one brings its own history.
      for (const [id, entry] of Object.entries(isPlainObject(content.history) ? content.history : {})) {
        if (COPY_ID.test(id) && Array.isArray(entry?.parents) && entry.parents.every(parent => COPY_ID.test(parent)) && typeof entry.createdAt === 'string') state.graph[id] ||= { parents: entry.parents, computerId: String(entry.computerId), createdAt: entry.createdAt };
      }
      const parentIds = state.parents.map(parent => parent.id);
      const kept = newestOf(state.graph, [...parentIds, head.id]);
      if (kept.length > 1) await keepTogether(kept, content, byId, link);
      const base = await readTogether(lastShared(state.graph, parentIds, [head.id]), byId, link);
      const hold = store.getLastSaveError?.() ? 'unsaved' : await isAgentRunning() ? 'agent' : await isEditing() ? 'editing' : null;
      if (hold) { view.hold = hold; return; }

      // Nothing waits from here to the save, so no edit can slip in between.
      refreshSettings();
      const from = { id: content.computer?.id || head.computerId, name: typeof content.computer?.name === 'string' ? content.computer.name.slice(0, 80) : '' };
      const replaces = Boolean(link.loadPending && state.parents.length === 0);
      let next = content.values;
      if (!replaces) {
        const local = { ...state.extra, ...toPortable(readLocal(), WORKSPACE_KEYS, { home }) };
        next = mergeWorkspaces({ base: base.values, exactBase: base.exact, local, remote: content.values, names: { local: readComputer().name, remote: from.name } }).values;
      }
      const nextState = {
        ...state,
        extra: unknownValues(next),
        computers: from.name ? { ...state.computers, [from.id]: from.name } : state.computers,
        parents: [...state.parents, { id: head.id, digest: content.digest }].filter(parent => kept.includes(parent.id)),
        lastLoaded: { createdAt: head.createdAt, computer: from.name, at: now().toISOString() },
        loads: state.loads + 1,
        linkedAt: link.linkedAt,
      };
      applyValues(next, replaces, nextState);
      state = nextState;
      await finishLoading(link);
      changeCount += 1; // Combining may have made something new. If not, nothing is published.
    }
  }

  const readFiles = (files, link) => carrier.withTimeout(runWorker({ job: 'read', files, workspaceId: link.workspaceId }), () => []);

  /** The copy both sides started from, kept here or still in the folder. */
  async function readStart(id, listed, link) {
    const name = (await fs.promises.readdir(localCopies)).find(item => parseCopyName(item)?.id === id)
      || (listed && await fetchCopy(link, listed) === 'ready' ? listed.name : null);
    return name ? (await readFiles([path.join(localCopies, name)], link))[0] : null;
  }

  const combinedFile = ids => path.join(localCopies, `combined_${digestOf([...ids].sort()).slice(0, 24)}.json`);

  /**
   * The work in several copies together, without later edits. Both computers may
   * combine at the same moment, and then start from more than one copy: with only
   * one of them, changes both sides already have would look new again. `exact` is
   * false when a copy that is needed is gone.
   */
  async function readTogether(ids, byId, link) {
    if (ids.length > 1) {
      const saved = await fs.promises.readFile(combinedFile(ids), 'utf8').then(JSON.parse).catch(() => null);
      if (saved?.workspaceId === link.workspaceId && isPlainObject(saved.values) && hasKnownShape(saved.values)) return { values: saved.values, exact: saved.exact === true };
    }
    let together = { values: {}, exact: false };
    const used = [];
    for (const id of ids) {
      const content = await readStart(id, byId.get(id), link);
      if (!content || !hasKnownShape(content.values)) continue;
      const next = { values: content.values, exact: true, digest: content.digest, name: content.computer?.name };
      together = used.length ? await combine(together, next, used, id, byId, link) : next;
      used.push(id);
    }
    return { ...together, exact: together.exact && used.length === ids.length };
  }

  async function combine(one, two, ids, id, byId, link) {
    if (one.digest && one.digest === two.digest) return one;
    const base = await readTogether(lastShared(state.graph, ids, [id]), byId, link);
    const { values } = mergeWorkspaces({ base: base.values, exactBase: base.exact, local: one.values, remote: two.values, names: { local: one.name, remote: two.name } });
    return { values, exact: one.exact && two.exact && base.exact, name: one.name };
  }

  /** Kept from the moment of combining, because the copies it was made from are cleaned up. */
  async function keepTogether(ids, content, byId, link) {
    const file = combinedFile(ids);
    if (await fileInfo(file).catch(() => null)) return;
    const parents = state.parents.map(parent => parent.id);
    const { values, exact } = await combine(await readTogether(parents, byId, link), { values: content.values, exact: true, digest: content.digest, name: content.computer?.name }, parents, content.id, byId, link);
    await writeJson(file, { workspaceId: link.workspaceId, exact, values });
  }

  /** This computer's work already contains its own copies, also one that arrived late. */
  function commitSent({ id, digest, name, createdAt }) {
    const kept = newestOf(state.graph, [...state.parents.map(parent => parent.id), id]);
    state.parents = [...state.parents, { id, digest }].filter(parent => kept.includes(parent.id));
    state.unsent = state.unsent.filter(item => item.id !== id);
    state.lastSaved = { id, name, createdAt };
    view.upload = 'unknown';
    uploadChecks = 0;
  }

  async function send(copy, link, limitMs) {
    const slow = () => { throw Object.assign(new Error('The folder did not answer in time.'), { code: 'FOLDER_SLOW' }); };
    if (running.has('send')) slow();
    const { hash } = parseCopyName(copy.name);
    const local = path.join(localCopies, copy.name);
    const sending = shared('send', () => copyChecked(local, path.join(link.path, COPIES), sentHash => {
      if (sentHash !== hash) throw Object.assign(new Error('The copy was not written correctly.'), { code: 'COPY_FAILED' });
      return copy.name;
    }));
    try {
      await carrier.withTimeout(sending, slow, limitMs);
    } catch (error) {
      // A slow copy may still arrive. A failed one never will, and the next try makes a new one.
      if (error.code !== 'FOLDER_SLOW') {
        state.unsent = state.unsent.filter(item => item.id !== copy.id);
        await fs.promises.rm(local, { force: true });
      }
      throw error;
    }
  }

  async function publish(link, limitMs) {
    if (changeCount === sentCount) return;
    const count = changeCount;
    view.saving = true;
    view.problem = null;
    report();
    try {
      // Files first, so a copy never names an attachment the folder lacks.
      await carrier.withTimeout(carrier.sendAttachments(link), () => 0, limitMs);
      const values = { ...state.extra, ...toPortable(readLocal(), WORKSPACE_KEYS, { home }) };
      const createdAt = now().toISOString();
      const made = await runWorker({
        job: 'make', values, workspaceId: link.workspaceId, computer: readComputer(), createdAt, history: state.graph, directory: localCopies,
        parents: state.parents.map(parent => parent.id), knownDigests: state.parents.map(parent => parent.digest).filter(Boolean),
      });
      if (!made.unchanged) {
        lastCopyAt = now().getTime();
        const copy = { id: made.id, digest: made.digest, name: made.name, createdAt };
        state.unsent = [copy, ...state.unsent].slice(0, 10);
        remember([parseCopyName(made.name)]);
        await saveState();
        await send(copy, link, limitMs);
        commitSent(copy);
        await saveState();
      }
      sentCount = count;
      firstChangeAt = 0;
    } catch (error) {
      lastCopyAt = now().getTime();
      view.problem = PROBLEMS[error.code] || 'failed';
      logger.warn?.('[workspace-sync] The copy was not saved to the folder:', error.code || 'COPY_FAILED');
    } finally {
      view.saving = false;
    }
  }

  async function cleanUp(link) {
    const { copies, names } = await listCopies(link);
    const remove = async file => fs.promises.rm(file, { force: true }).catch(error => logger.warn?.('[workspace-sync] An old copy could not be removed:', error.code));
    const loaded = state.parents.map(parent => parent.id);
    for (const copy of copiesToRemove({ copies, graph: state.graph, loaded, now: now() })) await remove(path.join(link.path, COPIES, copy.name));
    for (const name of names.filter(item => OWN_TEMP_FILE.test(item))) {
      const file = path.join(link.path, COPIES, name);
      const info = await fileInfo(file).catch(() => null);
      if (info && now().getTime() - info.mtimeMs > DAY_MS) await remove(file);
    }
    const local = (await fs.promises.readdir(localCopies).catch(() => [])).map(parseCopyName).filter(Boolean).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    for (const copy of local.slice(KEPT_LOCALLY)) if (!loaded.includes(copy.id)) await remove(path.join(localCopies, copy.name));
    const combined = await Promise.all((await fs.promises.readdir(localCopies).catch(() => [])).filter(name => COMBINED_FILE.test(name)).map(async name => {
      const file = path.join(localCopies, name);
      return { file, savedAt: (await fileInfo(file).catch(() => null))?.mtimeMs || 0 };
    }));
    for (const { file } of combined.sort((a, b) => b.savedAt - a.savedAt).slice(KEPT_LOCALLY)) if (file !== combinedFile(loaded)) await remove(file);
  }

  async function askUpload(link) {
    if (!state.lastSaved || changeCount !== sentCount) { view.upload = 'unknown'; return; }
    if (view.upload === 'uploaded') return;
    const files = [path.join(link.path, COPIES, state.lastSaved.name)];
    for (const file of carrier.attachmentPaths(link)) if (await fileInfo(file).catch(() => null)) files.push(file);
    view.upload = await uploadStatus(files).catch(() => 'unknown');
    checkUploadSoon();
  }

  /** An upload takes seconds. Asks often at first, then leaves it to the regular check. */
  function checkUploadSoon() {
    clearTimeout(uploadTimer);
    // A new file can look like it is outside iCloud for a moment. In other folders that is the final answer.
    const most = view.upload === 'uploading' ? 30 : view.upload === 'not-synced' ? 3 : 0;
    if (stopped || uploadChecks >= most) return;
    uploadChecks += 1;
    uploadTimer = setTimeout(() => {
      void inOrder(async () => {
        if (stopped || !state || !view.link || view.folderState !== 'linked') return;
        await askUpload(view.link);
        report();
      });
    }, uploadCheckMs);
    uploadTimer.unref?.();
  }

  async function pass({ receives = true, publishes = true, limitMs } = {}) {
    try {
      const { link, state: folderState } = await carrier.currentLink();
      if (!link || link.workspaceId !== view.link?.workspaceId) { view.problem = null; view.damaged = 0; view.waitingFor = 0; view.hold = null; view.upload = 'unknown'; }
      view.link = link;
      view.folderState = folderState;
      view.checkedAt = now().toISOString();
      if (!link) { state = null; return; }
      if (folderState !== 'linked' && folderState !== 'newer') { view.waitingFor = 0; view.hold = null; return; }
      await loadState(link);
      if (refreshSettings()) changeCount += 1;
      const loadedBefore = state.lastLoaded?.at;
      if (receives) await receive(link);
      // A newer version's folder is only read. Writing the old format there could lose its fields.
      if (isNewer() || link.loadPending) return;
      if (publishes || state.lastLoaded?.at !== loadedBefore) {
        const before = state.lastSaved?.id;
        await publish(link, limitMs);
        if (state.lastSaved?.id !== before && receives) await cleanUp(link);
      }
      await askUpload(link);
    } catch (error) {
      view.problem = PROBLEMS[error.code] || 'failed';
      logger.warn?.('[workspace-sync] The linked folder could not be used:', error.code || error.message);
    } finally {
      report();
    }
  }

  const sync = options => inOrder(() => pass(options));

  function noteChange() {
    changeCount += 1;
    firstChangeAt ||= now().getTime();
    if (stopped || !view.link) return;
    // A busy agent never leaves a quiet moment, so waiting has an end.
    publishIn(Math.max(0, Math.min(quietMs, firstChangeAt + longestWaitMs - now().getTime())));
    report();
  }

  /** Time left until the next copy may go. Capped, so a clock that was set back cannot stop copies. */
  const untilNextCopy = () => (lastCopyAt ? Math.min(betweenCopiesMs, Math.max(0, lastCopyAt + betweenCopiesMs - now().getTime())) : 0);

  function publishIn(wait) {
    clearTimeout(quietTimer);
    quietTimer = setTimeout(() => {
      // A copy may have gone out since this was planned.
      const left = untilNextCopy();
      if (left > 0) publishIn(left); else void sync();
    }, Math.max(wait, untilNextCopy()));
    quietTimer.unref?.();
  }

  const stopListening = store.onDidChangeKeys(change => {
    if (applying) return;
    const settingsChanged = change.changedKeys.has(PREFERENCES_KEY) && refreshSettings();
    if (settingsChanged || WORKSPACE_KEYS.some(key => change.changedKeys.has(key))) noteChange();
  });

  const isNewer = () => view.folderState === 'newer' || Boolean(state?.newerFormat);

  function openChoices() {
    return listOf(store.get(CHOICES_KEY)).filter(choice => !choice.chosenAt && Array.isArray(choice.versions) && Array.isArray(choice.path));
  }

  function describe() {
    const { link } = view;
    if (!link) return { state: 'not-linked', choices: openChoices().length, schedules: describeSchedules() };
    const pendingWork = changeCount !== sentCount;
    const attention = view.folderState !== 'linked' && view.folderState !== 'newer' ? view.folderState : view.problem;
    const uploaded = view.upload === 'uploaded' && !pendingWork && !view.saving;
    return {
      state: attention || (isNewer() ? 'newer' : view.waitingFor ? 'waiting' : view.hold ? 'ready' : view.saving || pendingWork ? 'saving' : uploaded ? 'uploaded' : 'saved'),
      hold: view.hold,
      upload: view.upload,
      computer: readComputer().name,
      /** Only ever true when the system itself said the last copy and its files are uploaded. */
      safeToSwitch: Boolean(uploaded && !attention && !view.waitingFor && !isNewer() && !link.loadPending),
      loadPending: Boolean(link.loadPending),
      lastSavedAt: state?.lastSaved?.createdAt || null,
      lastLoaded: state?.lastLoaded || null,
      choices: openChoices().length,
      damagedCopies: view.damaged,
      unknownFiles: view.unknownFiles,
      schedules: describeSchedules(),
      checkedAt: view.checkedAt,
    };
  }

  function describeSchedules() {
    const owner = store.get(SCHEDULE_OWNER_KEY);
    return { here: mayRunSchedules(), computer: typeof owner?.name === 'string' ? owner.name : null };
  }

  /** Goal schedules run on the one computer the person chose, so none starts twice. */
  function mayRunSchedules() {
    const owner = store.get(SCHEDULE_OWNER_KEY);
    if (owner?.computerId) return owner.computerId === readComputer().id;
    return !fs.existsSync(carrier.linkFile);
  }

  function runSchedulesHere() {
    // Times that passed on the other computer are its own; this one starts from now.
    store.set(SCHEDULE_RUNTIME_KEY, { lastCheckedAt: now().toISOString() });
    store.set(SCHEDULE_OWNER_KEY, { computerId: readComputer().id, name: readComputer().name, chosenAt: now().toISOString() });
    report();
  }

  /** The person's open questions, with the text that is in use now. */
  function choices() {
    return openChoices().map(choice => {
      const record = listOf(store.get(choice.key)).find(item => item?.id === choice.recordId);
      const field = choice.path.at(-1);
      return { id: choice.id, kind: choice.key.split('.')[1], recordId: choice.recordId, title: record?.title || record?.name || '', field, versions: choice.versions, current: holderOf(record, choice.path)?.[field] ?? null, createdAt: choice.createdAt };
    });
  }

  /** Uses one version, or keeps the current text when `version` is null. Both stay in the record of the choice. */
  function choose({ id, version }) {
    const all = listOf(store.get(CHOICES_KEY));
    const choice = all.find(item => item?.id === id && !item.chosenAt);
    if (!choice || !(version === null || choice.versions?.[version])) return { ok: false, code: 'CHOICE_NOT_FOUND', message: 'This question was already answered.' };
    const entries = {};
    const time = now().toISOString();
    if (version !== null && WORKSPACE_KEYS.includes(choice.key) && choice.key !== CHOICES_KEY) {
      const records = store.get(choice.key);
      const record = listOf(records).find(item => item?.id === choice.recordId);
      const holder = record ? holderOf(record, choice.path) : null;
      const field = choice.path.at(-1);
      if (isPlainObject(holder) && typeof field === 'string' && field !== '__proto__' && holder[field] !== choice.versions[version].text) {
        holder[field] = choice.versions[version].text;
        if (REVISIONED_KEYS.has(choice.key) || record.__mcpRevision !== undefined) record.__mcpRevision = (record.__mcpRevision || 0) + 1;
        if (record.revision !== undefined && Number.isFinite(record.revision)) record.revision += 1;
        if (record.updatedAt) record.updatedAt = time;
        entries[choice.key] = records;
      }
      // A task shows its own history, so the other text goes where a person will find it.
      const other = choice.versions[1 - version];
      if (record && choice.key === 'omvra.tasks.v1') {
        record.comments = [...listOf(record.comments), { id: `${choice.id}_kept`, author: 'Omvra', createdAt: time, content: `Text not used for the ${fieldName(field)}${other.computer ? `, from ${other.computer}` : ''}:\n\n${other.text}` }];
        entries[choice.key] = records;
      }
    }
    Object.assign(choice, { chosen: version, chosenAt: time });
    const oldest = now().getTime() - ANSWERED_CHOICE_DAYS * DAY_MS;
    entries[CHOICES_KEY] = all.filter(item => !item.chosenAt || Date.parse(item.chosenAt) > oldest);
    store.setMany(entries);
    report();
    return { ok: true, remaining: openChoices().length };
  }

  /** What linking a folder that already holds a workspace would bring, before anything changes. */
  async function preview({ path: folder, workspaceId }) {
    const here = countsOf(readLocal());
    try {
      const { copies } = await listCopies({ path: folder });
      const graph = Object.fromEntries(copies.map(copy => [copy.id, copy]));
      const newest = newestOf(graph, Object.keys(graph)).map(id => graph[id]).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
      if (!newest) return { here, folder: null };
      const ready = await fetchCopy({ path: folder }, newest) === 'ready';
      const [content] = ready ? await readFiles([path.join(localCopies, newest.name)], { workspaceId }) : [];
      return { here, folder: { savedAt: newest.createdAt, computer: typeof content?.computer?.name === 'string' ? content.computer.name : null, counts: content && hasKnownShape(content.values) ? countsOf(content.values) : null } };
    } catch {
      return { here, folder: null };
    }
  }

  return {
    choices,
    choose,
    describe,
    preview,
    isApplying: () => applying,
    mayRunSchedules,
    runSchedulesHere,
    /** After linking or unlinking: `created` means this computer set the folder up. */
    async linkChanged({ created = false, moved = false } = {}) {
      if (!moved) state = null;
      if (created) runSchedulesHere();
      noteChange();
      return sync();
    },
    start() {
      void sync();
      checkTimer = setInterval(() => { void sync({ publishes: view.problem !== null }); }, checkEveryMs);
      checkTimer.unref?.();
    },
    sync,
    /** Before quitting or sleeping: no loading, and no waiting for a folder that does not answer. */
    async publishNow(limitMs = 8000) {
      clearTimeout(quietTimer);
      await carrier.withTimeout(sync({ receives: false, limitMs }), () => {}, limitMs);
    },
    stop() {
      stopped = true;
      clearTimeout(quietTimer);
      clearTimeout(uploadTimer);
      clearInterval(checkTimer);
      stopListening?.();
    },
  };
}

module.exports = { SCHEDULE_OWNER_KEY, createWorkspaceSyncService };
