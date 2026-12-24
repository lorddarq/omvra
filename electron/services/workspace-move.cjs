const fs = require('node:fs');
const path = require('node:path');
const { createHash, randomUUID } = require('node:crypto');
const { isDeepStrictEqual } = require('node:util');
const { databaseError, openWorkspaceDatabase } = require('./workspace-database.cjs');
const { createWorkspaceStore, splitSnapshot } = require('./workspace-store.cjs');
const { DATABASE_KEYS } = require('./workspace-keys.cjs');

// Takes the place of the old JSON file. It is deliberately not JSON: every older
// Omvra fails to start on it, so none can show an empty workspace or write to it.
const MOVED_NOTE = 'Omvra 2 moved this workspace into a database. Open it with Omvra 2 or later.';

function workspacePaths({ directory, name }) {
  const folder = path.join(directory, name);
  return {
    legacy: path.join(directory, `${name}.json`),
    settingsName: `${name}-settings`,
    settings: path.join(directory, `${name}-settings.json`),
    folder,
    database: path.join(folder, 'workspace-v1.sqlite'),
  };
}

function readText(file) {
  try {
    return fs.readFileSync(file, 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
}

function syncFolder(folder) {
  if (process.platform === 'win32') return; // Windows cannot flush a folder.
  const handle = fs.openSync(folder, 'r');
  try { fs.fsyncSync(handle); } finally { fs.closeSync(handle); }
}

function replaceFile(file, text) {
  const pending = `${file}.pending`;
  const handle = fs.openSync(pending, 'w', 0o600);
  try {
    fs.writeFileSync(handle, text);
    fs.fsyncSync(handle);
  } finally {
    fs.closeSync(handle);
  }
  if (fs.readFileSync(pending, 'utf8') !== text) throw databaseError('WORKSPACE_MOVE_FAILED', `${path.basename(file)} was not written correctly.`);
  fs.renameSync(pending, file);
  syncFolder(path.dirname(file));
}

/** Returns the move id when the database is in charge, otherwise null. */
function readMove(legacyText) {
  if (!legacyText?.startsWith(MOVED_NOTE)) return null;
  const id = legacyText.slice(MOVED_NOTE.length).trim();
  if (!id) throw databaseError('WORKSPACE_MOVE_UNREADABLE', 'The note that replaced the old workspace file is damaged.');
  return id;
}

/**
 * The JSON file is in charge, so a database found here is an unfinished import or
 * one that was in use before someone went back. The first is remade; the second
 * may hold newer work, so it is set aside and never deleted.
 */
function clearDatabase(file) {
  if (!fs.existsSync(file)) return;
  let wasUsed = true;
  try {
    const database = openWorkspaceDatabase(file);
    wasUsed = Boolean(database.getMeta('firstOpenedAt'));
    database.checkpoint();
    database.close();
  } catch {
    // Unreadable, so assume it matters.
  }
  const aside = file.replace(/\.sqlite$/, `-set-aside-${Date.now()}.sqlite`);
  for (const suffix of ['', '-wal', '-shm']) {
    if (!fs.existsSync(`${file}${suffix}`)) continue;
    if (wasUsed) fs.renameSync(`${file}${suffix}`, `${aside}${suffix}`);
    else fs.rmSync(`${file}${suffix}`);
  }
}

/**
 * Moves the JSON workspace into the database. The old file stays in charge until
 * the last step replaces it, so stopping anywhere before that changes nothing and
 * the next start begins again. The caller must own the workspace.
 */
function moveWorkspace(paths, { onStep = () => {} } = {}) {
  const sourceText = readText(paths.legacy);
  if (readMove(sourceText)) return { moved: false };
  const source = sourceText === null ? {} : JSON.parse(sourceText);
  const id = randomUUID();
  fs.mkdirSync(paths.folder, { recursive: true, mode: 0o700 });

  let backupPath = null;
  if (sourceText !== null) {
    const fingerprint = createHash('sha256').update(sourceText).digest('hex').slice(0, 16);
    backupPath = path.join(paths.folder, `before-move-${fingerprint}.json`);
    if (readText(backupPath) !== sourceText) replaceFile(backupPath, sourceText);
  }
  onStep('backup');

  clearDatabase(paths.database);
  const { entries, settings } = splitSnapshot(source);
  const target = openWorkspaceDatabase(paths.database, { create: true });
  try {
    fs.chmodSync(paths.database, 0o600);
    target.commit(entries, { moveId: id });
    target.checkpoint();
  } finally {
    target.close();
  }
  onStep('import');

  const check = openWorkspaceDatabase(paths.database, { readOnly: true });
  try {
    if (check.keys().length !== entries.size) throw databaseError('WORKSPACE_MOVE_FAILED', 'The database does not hold every list.');
    for (const [key, value] of entries) {
      if (!isDeepStrictEqual(check.read(key), value)) throw databaseError('WORKSPACE_MOVE_FAILED', `${key} differs after the move.`);
    }
  } finally {
    check.close();
  }
  onStep('verify');

  replaceFile(paths.settings, JSON.stringify(settings, null, '\t'));
  onStep('settings');

  // Something else may have saved to the old file while this ran.
  if (readText(paths.legacy) !== sourceText) throw databaseError('WORKSPACE_MOVE_SOURCE_CHANGED', 'The old workspace file changed during the move.');
  replaceFile(paths.legacy, `${MOVED_NOTE}\n${id}\n`);
  onStep('switch');
  return { moved: true, id, backupPath, counts: Object.fromEntries([...entries].map(([key, value]) => [key, Array.isArray(value) ? value.length : 1])) };
}

/** Opens the database store, or returns null while the JSON file is in charge. */
function openMovedWorkspace(paths, { Store, readOnly = false, logger } = {}) {
  const id = readMove(readText(paths.legacy));
  if (!id) return null;
  const database = openWorkspaceDatabase(paths.database, { readOnly });
  try {
    if (database.getMeta('moveId') !== id) throw databaseError('WORKSPACE_DATABASE_MISMATCH', 'The database belongs to another workspace.');
    if (!readOnly && !database.getMeta('firstOpenedAt')) database.commit([], { firstOpenedAt: new Date().toISOString() });
    const settings = new Store({ name: paths.settingsName, cwd: path.dirname(paths.settings) });
    return createWorkspaceStore({ database, settings, legacyPath: paths.legacy, logger });
  } catch (error) {
    database.close();
    throw error;
  }
}

/** Writes the current workspace back to the old JSON format and puts that file in charge again. */
function returnToJson(paths, { Store }) {
  const store = openMovedWorkspace(paths, { Store });
  if (!store) return { returned: false };
  try {
    const snapshot = store.store;
    const text = JSON.stringify(snapshot, null, '\t');
    if (!isDeepStrictEqual(JSON.parse(text), { ...snapshot })) throw databaseError('WORKSPACE_MOVE_FAILED', 'The export does not match the database.');
    replaceFile(paths.legacy, text);
    return { returned: true, keys: DATABASE_KEYS.filter(key => store.has(key)).length };
  } finally {
    store.close();
  }
}

module.exports = { MOVED_NOTE, moveWorkspace, openMovedWorkspace, readMove, readText, returnToJson, workspacePaths };
