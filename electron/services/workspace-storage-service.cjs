const fs = require('node:fs');
const path = require('node:path');
const { isDeepStrictEqual } = require('node:util');
const { getAtPath } = require('../domain/store-diff.cjs');

// Collections hold records with an id. Documents are one object per key.
const RECORD_KEYS = new Set([
  'omvra.tasks.v1',
  'omvra.swimlanes.v1',
  'omvra.people.v1',
  'omvra.milestones.v1',
  'omvra.statusColumns.v1',
]);
const DOCUMENT_KEYS = new Set(['omvra.preferences.v1', 'omvra.goalPolicy.v1']);
// Only these records carry the revision agents must quote before writing.
const REVISIONED_KEYS = new Set(['omvra.tasks.v1', 'omvra.milestones.v1']);
// Written by the main process only. The interface never sets or clears them.
const OWNED_FIELDS = new Set(['id', '__mcpRevision', 'mcpUpdatedAt', 'mcpLastActor']);
const UNSAFE_FIELDS = new Set(['__proto__', 'constructor', 'prototype']);
const ABANDONED_TEMP_FILE_AGE_MS = 60 * 60 * 1000;

function invalid(message) {
  return Object.assign(new Error(`WORKSPACE_CHANGE_INVALID: ${message}`), { code: 'WORKSPACE_CHANGE_INVALID' });
}

function isObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function setAtPath(root, dottedKey, value) {
  const segments = dottedKey.split('.');
  const last = segments.pop();
  let cursor = root;
  for (const segment of segments) {
    if (!isObject(cursor[segment])) cursor[segment] = {};
    cursor = cursor[segment];
  }
  cursor[last] = value;
}

function revisionOf(record) {
  return Number(record?.__mcpRevision) || 0;
}

function validateChange(change) {
  if (!isObject(change) || typeof change.key !== 'string') throw invalid('A change needs a key.');
  const isRecord = RECORD_KEYS.has(change.key);
  if (!isRecord && !DOCUMENT_KEYS.has(change.key)) throw invalid(`Unknown workspace key ${change.key}.`);
  const allowed = isRecord ? ['create', 'update', 'delete', 'move', 'replace'] : ['patch'];
  if (!allowed.includes(change.type)) throw invalid(`Unsupported change ${change.type} for ${change.key}.`);
  if (['update', 'delete', 'move'].includes(change.type) && typeof change.id !== 'string') throw invalid('A record change needs an id.');
  if (change.type === 'create' && typeof change.record?.id !== 'string') throw invalid('A new record needs an id.');
  if (change.type === 'replace' && !(Array.isArray(change.value) && change.value.every(record => typeof record?.id === 'string'))) {
    throw invalid(`Replacement for ${change.key} has the wrong shape.`);
  }
  if (change.type === 'update' || change.type === 'patch') {
    if (!isObject(change.set) || !Array.isArray(change.unset)) throw invalid('An edit needs set and unset.');
    if ([...Object.keys(change.set), ...change.unset].some(field => typeof field !== 'string' || UNSAFE_FIELDS.has(field))) throw invalid('Unsafe field name.');
  }
}

function insertAfter(records, record, afterId) {
  const index = typeof afterId === 'string' ? records.findIndex(item => item.id === afterId) : -1;
  // A neighbour that another writer removed leaves no position, so keep new work visible at the end.
  if (typeof afterId === 'string' && index === -1) records.push(record);
  else records.splice(index + 1, 0, record);
}

function editFields(current, { set, unset, base }) {
  const next = { ...current };
  const conflictFields = [];
  let changed = false;
  for (const field of new Set([...Object.keys(set), ...unset])) {
    if (OWNED_FIELDS.has(field)) continue;
    const wanted = Object.hasOwn(set, field) ? set[field] : undefined;
    if (isDeepStrictEqual(current[field], wanted)) continue;
    if (base && !isDeepStrictEqual(current[field], base[field])) {
      conflictFields.push(field);
      continue;
    }
    if (wanted === undefined) delete next[field];
    else next[field] = wanted;
    changed = true;
  }
  return { next, changed, conflictFields };
}

function applyRecordChange(records, change, conflicts) {
  const { key, type } = change;
  const id = type === 'create' ? change.record.id : change.id;
  const index = records.findIndex(record => record?.id === id);
  const current = records[index];
  const conflict = (reason, fields = []) => conflicts.push({ key, id, reason, fields, current: current ?? null });

  if (type === 'create' && !current) {
    insertAfter(records, change.record, change.afterId);
    return true;
  }
  if (type === 'create' || type === 'update') {
    if (!current) {
      conflict('deleted', [...Object.keys(change.set), ...change.unset]);
      return false;
    }
    // A repeated create is the same save arriving twice. It may complete, never overwrite.
    const edit = type === 'create' ? { set: change.record, unset: [], base: {} } : { ...change, base: change.base || {} };
    const { next, changed, conflictFields } = editFields(current, edit);
    if (conflictFields.length) conflict('changed', conflictFields);
    if (!changed) return false;
    records[index] = REVISIONED_KEYS.has(key) ? { ...next, __mcpRevision: revisionOf(current) + 1 } : next;
    return true;
  }
  if (!current) return false;
  if (type === 'delete') {
    if (REVISIONED_KEYS.has(key) && revisionOf(current) !== revisionOf({ __mcpRevision: change.expectedRevision })) {
      conflict('changed-before-delete');
      return false;
    }
    records.splice(index, 1);
    return true;
  }
  if (change.afterId === id || (typeof change.afterId === 'string' && !records.some(record => record.id === change.afterId))) return false;
  records.splice(index, 1);
  insertAfter(records, current, change.afterId);
  return records[index] !== current;
}

/**
 * The one place the desktop app reads and writes the workspace. It keeps the
 * electron-store methods existing services use, and adds record-level changes,
 * so the JSON file can be replaced by a database without touching callers.
 */
function createWorkspaceStorageService(backend, { now = Date.now, logger = console } = {}) {
  let lastSaveError = null;

  function applyChanges(changes, { onBeforeWrite } = {}) {
    if (!Array.isArray(changes)) throw invalid('Changes must be a list.');
    changes.forEach(validateChange);
    if (changes.length === 0) return { ok: true, changedKeys: [], conflicts: [], revisions: {}, documents: {} };
    try {
      // One read and one write per batch: electron-store parses the file on every read.
      const snapshot = backend.store;
      const drafts = new Map();
      const changedKeys = new Set();
      const conflicts = [];
      const revisions = {};
      for (const change of changes) {
        const { key, type } = change;
        if (!drafts.has(key)) {
          const stored = getAtPath(snapshot, key);
          drafts.set(key, RECORD_KEYS.has(key) ? (Array.isArray(stored) ? [...stored] : []) : (isObject(stored) ? stored : {}));
        }
        if (type === 'replace') {
          drafts.set(key, change.value);
          changedKeys.add(key);
        } else if (type === 'patch') {
          const { next, changed } = editFields(drafts.get(key), change);
          drafts.set(key, next);
          if (changed) changedKeys.add(key);
        } else if (applyRecordChange(drafts.get(key), change, conflicts)) {
          changedKeys.add(key);
          const updated = REVISIONED_KEYS.has(key) && drafts.get(key).find(record => record?.id === change.id);
          if (updated) (revisions[key] ||= {})[change.id] = revisionOf(updated);
        }
      }
      if (changedKeys.size > 0) {
        for (const key of changedKeys) setAtPath(snapshot, key, drafts.get(key));
        onBeforeWrite?.([...changedKeys]);
        backend.store = snapshot;
      }
      lastSaveError = null;
      return {
        ok: true,
        changedKeys: [...changedKeys],
        conflicts,
        revisions,
        documents: Object.fromEntries([...changedKeys].filter(key => DOCUMENT_KEYS.has(key)).map(key => [key, drafts.get(key)])),
      };
    } catch (error) {
      lastSaveError = error;
      throw error;
    }
  }

  function getUsage() {
    let workspaceBytes = 0;
    try {
      workspaceBytes = fs.statSync(backend.path).size;
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
    let availableBytes = null;
    try {
      const disk = fs.statfsSync(path.dirname(backend.path));
      availableBytes = disk.bavail * disk.bsize;
    } catch {
      // Some network drives do not report free space. The workspace size is still correct.
    }
    return { workspaceBytes, availableBytes };
  }

  /**
   * Removes half-written copies left behind by a crash. Saves in this process are
   * synchronous, so none can be running here; the age limit protects a save by
   * another process, such as the stdio MCP script.
   */
  function removeAbandonedTempFiles() {
    const directory = path.dirname(backend.path);
    const fileName = path.basename(backend.path);
    try {
      if (!isObject(JSON.parse(fs.readFileSync(backend.path, 'utf8')))) return [];
    } catch {
      return []; // The copies may be the only readable data left.
    }
    const removed = [];
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      if (!entry.isFile() || !entry.name.startsWith(`${fileName}.tmp-`)) continue;
      if (!/^[0-9a-f]{16}$/.test(entry.name.slice(`${fileName}.tmp-`.length))) continue;
      const filePath = path.join(directory, entry.name);
      try {
        if (now() - fs.statSync(filePath).mtimeMs < ABANDONED_TEMP_FILE_AGE_MS) continue;
        fs.unlinkSync(filePath);
        removed.push(entry.name);
      } catch (error) {
        logger.warn?.('[workspace-storage] Could not remove an abandoned temporary file:', error.code || error.message);
      }
    }
    return removed;
  }

  return {
    get: (...args) => backend.get(...args),
    set: (...args) => backend.set(...args),
    delete: key => backend.delete(key),
    onDidChange: (key, listener) => backend.onDidChange(key, listener),
    onDidAnyChange: listener => backend.onDidAnyChange(listener),
    get store() { return backend.store; },
    set store(value) { backend.store = value; },
    get path() { return backend.path; },
    applyChanges,
    getUsage,
    removeAbandonedTempFiles,
    getLastSaveError: () => lastSaveError,
  };
}

module.exports = { ABANDONED_TEMP_FILE_AGE_MS, createWorkspaceStorageService };
