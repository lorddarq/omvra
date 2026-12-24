const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { WORKSPACE_KEYS } = require('./workspace-keys.cjs');
const { attachmentError, createWorkspaceAttachments, fileInfo, localWorkspaceFolder } = require('./workspace-attachments.cjs');
const { isWorkspaceAttachment } = require('../domain/attachment-reference.cjs');

const FORMAT_VERSION = 1;
const DESCRIPTION = 'workspace.json';
const SUBFOLDERS = ['copies', 'attachments'];
const MAX_DESCRIPTION_BYTES = 1024 * 1024;
const SPACE_MARGIN_BYTES = 50 * 1024 * 1024;
const IGNORED_ENTRIES = new Set(['.DS_Store', '.localized', 'Icon\r', 'Thumbs.db', 'desktop.ini']);

const MESSAGES = {
  empty: 'This folder is empty. Omvra will set up a workspace in it.',
  workspace: 'This folder already holds an Omvra workspace.',
  newer: 'This workspace was saved by a newer version of Omvra. Omvra can read it here, but not change it.',
  'not-found': 'Omvra can’t find this folder. It may have been moved, renamed or disconnected.',
  'not-a-folder': 'Choose a folder, not a file.',
  'not-empty': 'This folder has other files in it. Choose an empty folder or an Omvra workspace.',
  'read-only': 'Omvra can’t save to this folder. Change its permissions or choose another one.',
  'not-enough-space': 'There isn’t enough free space here for your workspace.',
  'inside-workspace': 'This folder is inside another Omvra workspace. Choose one outside it.',
  'app-data': 'Omvra keeps its own files here. Choose another folder, so the live database is never synced.',
  damaged: 'Omvra can’t read this workspace. Its description file is damaged.',
  downloading: 'This folder is still downloading. Try again when it has finished.',
  'different-workspace': 'This folder now holds a different workspace. Unlink it, then link the right one.',
  unreadable: 'Omvra can’t open this folder. Check its permissions.',
};

function withTimeout(promise, timeoutMs, onTimeout) {
  let timer;
  return Promise.race([
    promise,
    new Promise((resolve, reject) => { timer = setTimeout(() => { try { resolve(onTimeout()); } catch (error) { reject(error); } }, timeoutMs); }),
  ]).finally(() => clearTimeout(timer));
}

function contains(parent, child) {
  const relative = path.relative(parent, child);
  return relative === '' || (!relative.startsWith(`..${path.sep}`) && relative !== '..' && !path.isAbsolute(relative));
}

/**
 * The folder a person links to share a workspace. It holds finished files only:
 * the live database stays with the app, and everything here works without the folder.
 */
function createWorkspaceFolderService({ store, dataFolder, enabled = true, timeoutMs = 15_000, now = () => new Date(), logger = console }) {
  const localFolder = localWorkspaceFolder(store.path);
  // Kept out of the saved settings, which backups copy and "clear local data" empties.
  const linkFile = path.join(localFolder, 'linked-folder.json');
  const attachments = createWorkspaceAttachments({ workspaceFolder: localFolder });
  const fetching = new Map();
  let queue = Promise.resolve();

  /** Linking, unlinking and copying run one at a time. */
  function inOrder(action) {
    const result = queue.then(action);
    queue = result.catch(() => {});
    return result;
  }

  async function readLink() {
    let text;
    try {
      text = await fs.promises.readFile(linkFile, 'utf8');
    } catch (error) {
      if (error.code === 'ENOENT') return null;
      throw error;
    }
    try {
      const link = JSON.parse(text);
      if (typeof link.path === 'string' && typeof link.workspaceId === 'string') return link;
    } catch {
      // Handled below. The folder itself is untouched, so linking again repairs this.
    }
    logger.warn?.('[workspace-folder] The saved folder link is damaged, so no folder is linked.');
    return null;
  }

  async function writeLink(link) {
    await fs.promises.mkdir(localFolder, { recursive: true, mode: 0o700 });
    const pending = `${linkFile}.pending`;
    await fs.promises.writeFile(pending, `${JSON.stringify(link, null, 2)}\n`, { mode: 0o600, flush: true });
    await fs.promises.rename(pending, linkFile);
  }

  /** Reads workspace.json. Returns a state when it cannot be used. */
  async function readDescription(folder, names) {
    // Older macOS versions hide a file that is not downloaded behind this name.
    if (names.includes(`.${DESCRIPTION}.icloud`)) return { state: 'downloading' };
    if (!names.includes(DESCRIPTION)) return null;
    const file = path.join(folder, DESCRIPTION);
    const info = await fileInfo(file);
    if (!info || info.size > MAX_DESCRIPTION_BYTES) return { state: 'damaged' };
    try {
      const description = JSON.parse(await fs.promises.readFile(file, 'utf8'));
      if (description?.kind !== 'omvra-workspace' || typeof description.id !== 'string' || !description.id || !Number.isInteger(description.formatVersion)) return { state: 'damaged' };
      return { state: description.formatVersion > FORMAT_VERSION ? 'newer' : 'workspace', workspaceId: description.id };
    } catch (error) {
      if (error instanceof SyntaxError) return { state: 'damaged' };
      throw error;
    }
  }

  async function isInsideWorkspace(folder) {
    for (let parent = path.dirname(folder); ; parent = path.dirname(parent)) {
      if ((await readDescription(parent, [DESCRIPTION]).catch(() => null))?.workspaceId) return true;
      if (parent === path.dirname(parent)) return false;
    }
  }

  async function canWrite(folder) {
    const probe = path.join(folder, `.omvra-${randomUUID()}.tmp`);
    try {
      await fs.promises.writeFile(probe, '', { flag: 'wx' });
      return true;
    } catch {
      return false;
    } finally {
      await fs.promises.rm(probe, { force: true }).catch(() => {});
    }
  }

  function referencedAttachments() {
    const tasks = store.get('omvra.tasks.v1');
    return [...new Set((Array.isArray(tasks) ? tasks : [])
      .flatMap(task => (Array.isArray(task?.attachments) ? task.attachments : []))
      .map(attachment => attachment?.path)
      .filter(isWorkspaceAttachment))];
  }

  async function neededBytes() {
    const infos = await Promise.all(referencedAttachments().map(attachments.localInfo));
    return store.getUsage().workspaceBytes + infos.reduce((sum, info) => sum + (info?.size || 0), 0) + SPACE_MARGIN_BYTES;
  }

  async function inspect(folder, { forLinking }) {
    if (typeof folder !== 'string' || !path.isAbsolute(folder)) return { state: 'not-found' };
    let real;
    try {
      real = await fs.promises.realpath(folder);
      if (!(await fs.promises.stat(real)).isDirectory()) return { state: 'not-a-folder' };
    } catch (error) {
      return { state: ['ENOENT', 'ENOTDIR'].includes(error.code) ? 'not-found' : 'unreadable' };
    }
    // Checked for an existing link too: a folder can be moved around the app's data later.
    const data = await fs.promises.realpath(dataFolder);
    if (contains(data, real) || contains(real, data)) return { state: 'app-data' };

    let names;
    let description;
    try {
      names = await fs.promises.readdir(real);
      description = await readDescription(real, names);
    } catch (error) {
      return { state: error.code === 'ENOENT' ? 'not-found' : 'unreadable' };
    }
    if (description && !description.workspaceId) return description;
    if (!forLinking) return description || { state: 'damaged' };

    if (!description) {
      for (const name of names) {
        if (IGNORED_ENTRIES.has(name)) continue;
        // Set-up that was interrupted leaves our own empty folders behind.
        if (SUBFOLDERS.includes(name) && (await fs.promises.readdir(path.join(real, name)).catch(() => [name])).length === 0) continue;
        return { state: 'not-empty' };
      }
    }
    if (await isInsideWorkspace(real)) return { state: 'inside-workspace' };
    if (description?.state === 'newer') return description;
    if (!await canWrite(real)) return { state: 'read-only' };
    const disk = await fs.promises.statfs(real).catch(() => null); // Some network drives do not report free space.
    if (disk && disk.bavail * disk.bsize < await neededBytes()) return { state: 'not-enough-space' };
    return description || { state: 'empty' };
  }

  const inspecting = new Map();
  /** The linked folder is checked often. One that does not answer is asked once, not again and again. */
  function inspectOnce(folder, options) {
    if (options.forLinking) return inspect(folder, options);
    if (!inspecting.has(folder)) inspecting.set(folder, inspect(folder, options).finally(() => inspecting.delete(folder)));
    return inspecting.get(folder);
  }

  async function check(folder, options = { forLinking: true }) {
    const result = await withTimeout(inspectOnce(folder, options), timeoutMs, () => ({ state: 'downloading' }));
    return { ...result, path: folder, name: path.basename(folder || ''), message: MESSAGES[result.state], usable: ['empty', 'workspace', 'newer'].includes(result.state) };
  }

  async function createWorkspace(folder) {
    const workspaceId = randomUUID();
    for (const name of SUBFOLDERS) await fs.promises.mkdir(path.join(folder, name), { recursive: true });
    const description = { kind: 'omvra-workspace', formatVersion: FORMAT_VERSION, id: workspaceId, createdAt: now().toISOString(), encryption: null };
    // Fails if another computer set the folder up a moment earlier.
    await fs.promises.writeFile(path.join(folder, DESCRIPTION), `${JSON.stringify(description, null, 2)}\n`, { flag: 'wx', flush: true });
    return workspaceId;
  }

  /** Written in the format that Settings > Import backup reads. It stays on this computer. */
  async function backUpLocalWorkspace() {
    const values = Object.fromEntries(WORKSPACE_KEYS.map(key => [key, store.get(key)]).filter(([, value]) => value !== undefined));
    const exportedAt = now().toISOString();
    const backup = {
      version: 2,
      exportedAt,
      tasks: values['omvra.tasks.v1'] || [],
      milestones: values['omvra.milestones.v1'] || [],
      projects: values['omvra.swimlanes.v1'] || [],
      people: values['omvra.people.v1'] || [],
      statusColumns: values['omvra.statusColumns.v1'] || [],
      preferences: store.get('omvra.preferences.v1') || {},
      goalPolicy: values['omvra.goalPolicy.v1'],
      electronStore: values,
    };
    const file = path.join(localFolder, `before-link-${exportedAt.replace(/[:.]/g, '-')}.json`);
    const text = JSON.stringify(backup, null, 2);
    await fs.promises.mkdir(localFolder, { recursive: true, mode: 0o700 });
    await fs.promises.writeFile(file, text, { flag: 'wx', mode: 0o600, flush: true });
    if (await fs.promises.readFile(file, 'utf8') !== text) throw attachmentError('BACKUP_FAILED', 'The backup was not written correctly, so nothing was linked.');
    return file;
  }

  /** Copies attachments the folder lacks. What cannot be copied now is counted and tried again later. */
  async function sendAttachments(link) {
    const target = path.join(link.path, 'attachments');
    const present = new Set(await fs.promises.readdir(target).catch(() => []));
    let waiting = 0;
    for (const reference of referencedAttachments()) {
      const name = path.basename(reference);
      if (present.has(name) || present.has(`.${name}.icloud`)) continue;
      try {
        if (await attachments.localInfo(reference)) await attachments.copyReference(reference, localFolder, link.path);
      } catch (error) {
        waiting += 1;
        logger.warn?.('[workspace-folder] An attachment could not be copied to the linked folder:', error.code || 'COPY_FAILED');
      }
    }
    return waiting;
  }

  async function currentLink() {
    const link = await readLink();
    if (!link) return { link: null, state: 'not-linked' };
    const found = await check(link.path, { forLinking: false });
    if (found.workspaceId && found.workspaceId !== link.workspaceId) return { link, state: 'different-workspace' };
    return { link, state: found.state === 'workspace' ? 'linked' : found.state };
  }

  async function readStatus() {
    const { link, state } = await currentLink();
    if (!link) return { enabled, state, message: 'Your workspace is on this computer only.' };
    // Work on this computer will be replaced by the folder's, so it is not sent there.
    const waitingAttachments = state === 'linked' && !link.loadPending ? await sendAttachments(link) : 0;
    const messages = {
      linked: link.loadPending ? 'Attachments in this folder open on this computer.' : waitingAttachments
        ? `${waitingAttachments} ${waitingAttachments === 1 ? 'attachment is' : 'attachments are'} waiting to be copied. Check the free space in the folder.`
        : 'Attachments are copied to this folder.',
      newer: MESSAGES.newer,
    };
    return {
      enabled, state, workspaceId: link.workspaceId, path: link.path, name: path.basename(link.path), linkedAt: link.linkedAt, loadPending: Boolean(link.loadPending), waitingAttachments,
      message: messages[state] || `${MESSAGES[state]} Your work is still saved on this computer.`,
    };
  }

  const status = () => inOrder(readStatus);

  /**
   * An existing workspace needs `replaceWorkspaceId`, the id the person was asked
   * about, so an answer never applies to a folder that changed in the meantime.
   */
  const link = ({ path: folder, replaceWorkspaceId } = {}) => inOrder(async () => {
    if (!enabled) return { ok: false, code: 'NOT_AVAILABLE', message: 'Linking a folder is not available in this version.' };
    const existing = await readLink();
    const found = await check(folder);
    if (!found.usable) return { ok: false, code: found.state, message: found.message };
    if (existing) {
      if (existing.workspaceId !== found.workspaceId) return { ok: false, code: 'ALREADY_LINKED', message: 'Unlink the current folder first.' };
      // The same workspace in another place: the folder was moved or renamed.
      await writeLink({ ...existing, path: folder });
      return { ok: true, moved: true, backupPath: null, status: await readStatus() };
    }
    const joins = Boolean(found.workspaceId);
    if (joins && replaceWorkspaceId !== found.workspaceId) return { ok: false, code: 'CONFIRM_REPLACE', message: found.message, workspaceId: found.workspaceId };
    try {
      const backupPath = joins ? await backUpLocalWorkspace() : null;
      const workspaceId = joins ? found.workspaceId : await createWorkspace(folder);
      await writeLink({ path: folder, workspaceId, linkedAt: now().toISOString(), loadPending: joins });
      return { ok: true, backupPath, status: await readStatus() };
    } catch (error) {
      logger.error?.('[workspace-folder] Linking failed:', error.code || 'LINK_FAILED');
      return { ok: false, code: error.code || 'LINK_FAILED', message: error.code === 'BACKUP_FAILED' ? error.message : 'Omvra couldn’t link this folder. Your work on this computer was not changed.' };
    }
  });

  /** Forgets the folder. Files that exist only there are copied here first, so no task loses one. */
  const unlink = ({ leaveAttachments = false } = {}) => inOrder(async () => {
    const { link: current } = await currentLink();
    if (!current) return { ok: true, status: await readStatus() };
    let missing = 0;
    for (const reference of referencedAttachments()) {
      try {
        await bringHere(reference, current);
      } catch {
        missing += 1;
      }
    }
    if (missing && !leaveAttachments) {
      return { ok: false, code: 'ATTACHMENTS_LEFT', count: missing, message: `${missing} ${missing === 1 ? 'attachment is' : 'attachments are'} only in the folder and can’t be copied now.` };
    }
    await fs.promises.rm(linkFile, { force: true });
    return { ok: true, status: await readStatus() };
  });

  /** Makes sure this computer has the file. Opening the same one twice copies it once. */
  function bringHere(reference, current) {
    if (!fetching.has(reference)) {
      fetching.set(reference, (async () => {
        if (await attachments.localInfo(reference)) return;
        if (!current) throw attachmentError('ATTACHMENT_MISSING', 'This file is not on this computer.');
        await fs.promises.mkdir(localFolder, { recursive: true, mode: 0o700 });
        await attachments.copyReference(reference, current.path, localFolder);
      })().finally(() => fetching.delete(reference)));
    }
    return withTimeout(fetching.get(reference), timeoutMs, () => { throw attachmentError('ATTACHMENT_DOWNLOADING', 'This file is still downloading. Try again in a moment.'); });
  }

  /** Says where a file is without downloading it. */
  async function findAttachment(reference) {
    const local = await attachments.localInfo(reference);
    if (local) return { exists: true, size: local.size, mtime: local.mtimeMs, readable: true };
    const current = await readLink();
    if (!current) return { exists: false, error: 'This file is not on this computer.' };
    const remote = await withTimeout(fileInfo(path.join(current.path, reference)).catch(() => null), timeoutMs, () => null);
    if (remote) return { exists: true, size: remote.size, mtime: remote.mtimeMs, readable: true };
    return { exists: false, error: 'This file is not in the linked folder. It may still be downloading.' };
  }

  async function addAttachment(sourcePath) {
    const added = await attachments.add(sourcePath);
    const current = await readLink();
    // Saved here first. A folder that is away gets the file at the next check.
    if (current && !current.loadPending) {
      void inOrder(async () => {
        const { state } = await currentLink();
        if (state === 'linked') await attachments.copyReference(added.reference, localFolder, current.path);
      }).catch(error => logger.warn?.('[workspace-folder] An attachment will be copied later:', error.code || 'COPY_FAILED'));
    }
    return added;
  }

  async function openableAttachment(reference) {
    await bringHere(reference, await readLink());
    return attachments.localPath(reference);
  }

  /** The computer-to-computer part (`workspace-sync.cjs`) works on the same link. */
  const carrier = {
    localFolder,
    linkFile,
    currentLink,
    withTimeout: (promise, onTimeout, limitMs = timeoutMs) => withTimeout(promise, limitMs, onTimeout),
    sendAttachments: current => inOrder(() => sendAttachments(current)),
    attachmentPaths: current => referencedAttachments().map(reference => path.join(current.path, reference)),
    /** This computer's work now comes from the folder, so new work can go there. */
    markLoaded: current => inOrder(async () => {
      const saved = await readLink();
      if (saved?.workspaceId === current.workspaceId && saved.loadPending) await writeLink({ ...saved, loadPending: false });
    }),
  };

  return { addAttachment, carrier, check, findAttachment, link, openableAttachment, status, unlink };
}

module.exports = { FORMAT_VERSION, createWorkspaceFolderService };
