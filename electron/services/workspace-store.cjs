const { isDeepStrictEqual } = require('node:util');
const { diffStoreSnapshots, getAtPath, isPlainObject } = require('../domain/store-diff.cjs');
const { DATABASE_KEYS } = require('./workspace-keys.cjs');

/** Strings are shared, so this is several times faster than structuredClone for task lists. */
function copyJson(value) {
  if (Array.isArray(value)) return value.map(copyJson);
  if (!value || typeof value !== 'object') return value;
  const copy = {};
  for (const key of Object.keys(value)) {
    if (key === '__proto__') Object.defineProperty(copy, key, { value: copyJson(value[key]), enumerable: true, configurable: true, writable: true });
    else copy[key] = copyJson(value[key]);
  }
  return copy;
}

function setAtPath(root, dottedKey, value) {
  const segments = dottedKey.split('.');
  const last = segments.pop();
  let cursor = root;
  for (const segment of segments) {
    if (!isPlainObject(cursor[segment])) cursor[segment] = {};
    cursor = cursor[segment];
  }
  cursor[last] = value;
}

function deleteAtPath(root, dottedKey) {
  const segments = dottedKey.split('.');
  const last = segments.pop();
  const parents = [root];
  for (const segment of segments) {
    const next = parents.at(-1)?.[segment];
    if (!isPlainObject(next)) return;
    parents.push(next);
  }
  if (!Object.hasOwn(parents.at(-1), last)) return;
  delete parents.at(-1)[last];
  // Remove only the containers this emptied. An empty object the person had stays.
  for (let index = parents.length - 1; index > 0 && Object.keys(parents[index]).length === 0; index -= 1) {
    delete parents[index - 1][segments[index - 1]];
  }
}

/** Separates a complete saved workspace into database entries and this computer's settings. */
function splitSnapshot(snapshot) {
  const settings = copyJson(snapshot);
  const entries = new Map();
  for (const key of DATABASE_KEYS) {
    const value = getAtPath(snapshot, key);
    if (value === undefined) continue;
    entries.set(key, value);
    deleteAtPath(settings, key);
  }
  return { entries, settings };
}

/**
 * Database and settings file behind the electron-store methods the main process
 * already uses. Reads and writes are synchronous: more than a hundred callers
 * read right after they write.
 */
function createWorkspaceStore({ database, settings, legacyPath, logger = console }) {
  const listeners = new Set();
  const databaseKeyFor = key => DATABASE_KEYS.find(item => key === item || key.startsWith(`${item}.`));
  const databaseKeysUnder = key => DATABASE_KEYS.filter(item => item.startsWith(`${key}.`));

  function emit(changes) {
    if (changes.length === 0) return;
    const byKey = new Map(changes.map(change => [change.key, change]));
    const event = {
      changedKeys: new Set(byKey.keys()),
      read: key => (byKey.has(key) ? byKey.get(key).next : read(key)),
      readPrevious: key => (byKey.has(key) ? byKey.get(key).previous : read(key)),
    };
    for (const listener of [...listeners]) {
      // The save already happened, so a listener's error must not look like a failed save.
      try { listener(event); } catch (error) { logger.error?.('[workspace-storage] A change listener failed:', error?.message || error); }
    }
  }
  settings.onDidAnyChange((next, previous) => {
    const keys = [...diffStoreSnapshots(previous, next, isDeepStrictEqual)];
    emit(keys.map(key => ({ key, next: getAtPath(next, key), previous: getAtPath(previous, key) })));
  });

  function read(key) {
    const owner = databaseKeyFor(key);
    if (owner) {
      const value = database.read(owner);
      return owner === key ? value : getAtPath(value, key.slice(owner.length + 1));
    }
    const under = databaseKeysUnder(key).map(item => [item, database.read(item)]).filter(([, value]) => value !== undefined);
    const own = settings.get(key);
    if (under.length === 0) return own;
    const composed = isPlainObject(own) ? own : {};
    under.forEach(([item, value]) => setAtPath(composed, item.slice(key.length + 1), value));
    return composed;
  }

  function snapshot() {
    const composed = settings.store;
    for (const key of DATABASE_KEYS) {
      const value = database.read(key);
      if (value !== undefined) setAtPath(composed, key, copyJson(value));
    }
    return composed;
  }

  function setMany(values) {
    const entries = new Map();
    const settingValues = {};
    for (const [key, value] of Object.entries(values)) {
      if (value === undefined) throw new TypeError('Use `delete()` to clear values');
      const owner = databaseKeyFor(key);
      if (owner === key) entries.set(key, value);
      else if (owner) {
        const draft = copyJson(entries.get(owner) ?? database.read(owner)) ?? {};
        setAtPath(draft, key.slice(owner.length + 1), value);
        entries.set(owner, draft);
      } else {
        const under = databaseKeysUnder(key);
        if (under.length === 0) { settingValues[key] = value; continue; }
        const rest = copyJson(value);
        for (const item of under) {
          const nested = key.length + 1;
          entries.set(item, getAtPath(value, item.slice(nested)));
          deleteAtPath(rest, item.slice(nested));
        }
        settingValues[key] = rest;
      }
    }
    // Workspace data first. If the settings file then fails, the caller sees the
    // error and repeating the same save is harmless.
    const changes = database.commit(entries);
    try {
      if (Object.keys(settingValues).length > 0) settings.set(settingValues);
    } finally {
      emit(changes);
    }
  }

  function replaceAll(value) {
    const { entries, settings: nextSettings } = splitSnapshot(value);
    const changes = database.commit(DATABASE_KEYS.map(key => [key, entries.get(key)]));
    try {
      if (!isDeepStrictEqual({ ...settings.store }, nextSettings)) settings.store = nextSettings;
    } finally {
      emit(changes);
    }
  }

  return {
    get(key, fallback) {
      const value = read(key);
      return value === undefined ? fallback : copyJson(value);
    },
    read,
    set: (key, value) => setMany(typeof key === 'string' ? { [key]: value } : key),
    setMany,
    has: key => read(key) !== undefined,
    delete(key) {
      const owner = databaseKeyFor(key);
      if (owner && owner !== key) {
        const draft = copyJson(database.read(owner));
        if (draft === undefined) return;
        deleteAtPath(draft, key.slice(owner.length + 1));
        setMany({ [owner]: draft });
        return;
      }
      const changes = database.commit((owner ? [owner] : databaseKeysUnder(key)).map(item => [item, undefined]));
      try { if (!owner) settings.delete(key); } finally { emit(changes); }
    },
    get store() { return snapshot(); },
    set store(value) { replaceAll(value); },
    onDidChangeKeys(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    onDidChange(key, listener) {
      const relevant = changed => changed === key || changed.startsWith(`${key}.`);
      const wrapped = event => { if ([...event.changedKeys].some(relevant)) listener(event.read(key), event.readPrevious(key)); };
      listeners.add(wrapped);
      return () => listeners.delete(wrapped);
    },
    /** The old store's location. Agent-work storage derives its folder from it. */
    path: legacyPath,
    settingsPath: settings.path,
    databasePath: database.path,
    close() {
      listeners.clear();
      database.close();
    },
  };
}

module.exports = { copyJson, createWorkspaceStore, splitSnapshot };
