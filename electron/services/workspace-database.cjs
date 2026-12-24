const fs = require('node:fs');
const { createHash } = require('node:crypto');
const { isDeepStrictEqual } = require('node:util');
const { DatabaseSync } = require('node:sqlite');

const SCHEMA_VERSION = 1;
const POSITION_STEP = 1024;

// Each entry upgrades from the version before it, inside one transaction.
const UPGRADES = [
  `CREATE TABLE meta (name TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL) STRICT, WITHOUT ROWID;
   CREATE TABLE collections (
     key TEXT PRIMARY KEY NOT NULL,
     shape TEXT NOT NULL CHECK(shape IN ('rows','document')),
     document TEXT CHECK((shape='document')=(document IS NOT NULL))
   ) STRICT, WITHOUT ROWID;
   CREATE TABLE records (
     collection TEXT NOT NULL REFERENCES collections(key) ON DELETE CASCADE,
     id TEXT NOT NULL,
     position INTEGER NOT NULL,
     json TEXT NOT NULL,
     UNIQUE(collection, id)
   ) STRICT;`,
];

function databaseError(code, message) {
  return Object.assign(new Error(`${code}: ${message}`), { code });
}

function isObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

/** A list of records keeps its own ids. Any other list is keyed by content, so appending to a log writes one row. */
function rowIds(values) {
  const ids = values.map(value => (isObject(value) && typeof value.id === 'string' ? value.id : null));
  if (!ids.includes(null) && new Set(ids).size === ids.length) return ids.map(id => `=${id}`);
  const seen = new Map();
  return values.map(value => {
    const hash = createHash('sha256').update(JSON.stringify(value) ?? 'null').digest('base64url');
    const count = seen.get(hash) || 0;
    seen.set(hash, count + 1);
    return `#${hash}:${count}`;
  });
}

/** Indexes of the longest increasing run, so moving one record rewrites one position, not all of them. */
function longestIncreasing(numbers) {
  const tails = [];
  const before = new Array(numbers.length);
  numbers.forEach((number, index) => {
    if (number === undefined) return;
    let low = 0;
    let high = tails.length;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (numbers[tails[middle]] < number) low = middle + 1;
      else high = middle;
    }
    before[index] = tails[low - 1];
    tails[low] = index;
  });
  const kept = new Set();
  for (let index = tails.at(-1); index !== undefined; index = before[index]) kept.add(index);
  return kept;
}

function assignPositions(current) {
  const kept = longestIncreasing(current);
  const positions = [...current];
  let start = 0;
  while (start < positions.length) {
    if (kept.has(start)) { start += 1; continue; }
    let end = start;
    while (end < positions.length && !kept.has(end)) end += 1;
    const count = end - start;
    const left = positions[start - 1];
    const right = positions[end];
    if (left !== undefined && right !== undefined && right - left <= count) {
      return positions.map((_, index) => (index + 1) * POSITION_STEP);
    }
    for (let offset = 0; offset < count; offset += 1) {
      if (left === undefined && right === undefined) positions[start + offset] = (offset + 1) * POSITION_STEP;
      else if (right === undefined) positions[start + offset] = left + (offset + 1) * POSITION_STEP;
      else if (left === undefined) positions[start + offset] = right - (count - offset) * POSITION_STEP;
      else positions[start + offset] = left + Math.floor(((offset + 1) * (right - left)) / (count + 1));
    }
    start = end;
  }
  return positions;
}

function serialize(key, value) {
  const json = JSON.stringify(value);
  if (json === undefined) throw databaseError('WORKSPACE_VALUE_INVALID', `${key} cannot be saved.`);
  return json;
}

/** The workspace database. One process owns it; reads come from memory, writes touch only changed rows. */
function openWorkspaceDatabase(databasePath, { create = false, readOnly = false } = {}) {
  if (!create && !fs.existsSync(databasePath)) throw databaseError('WORKSPACE_DATABASE_MISSING', 'The workspace database file was not found.');
  const db = new DatabaseSync(databasePath, { readOnly, timeout: 2000 });
  try {
    const version = db.prepare('PRAGMA user_version').get().user_version;
    if (version > SCHEMA_VERSION) throw databaseError('WORKSPACE_DATABASE_TOO_NEW', 'This workspace was saved by a newer version of Omvra.');
    if (db.prepare('PRAGMA quick_check').get().quick_check !== 'ok') throw databaseError('WORKSPACE_DATABASE_DAMAGED', 'The workspace database is damaged.');
    if (!create && version === 0) throw databaseError('WORKSPACE_DATABASE_UNKNOWN', 'This is not an Omvra workspace database.');
    if (!readOnly) {
      // FULL: a save the person saw succeed survives a power cut.
      db.exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA foreign_keys=ON;');
      for (let next = version; next < SCHEMA_VERSION; next += 1) {
        db.exec(`BEGIN IMMEDIATE; ${UPGRADES[next]} PRAGMA user_version=${next + 1}; COMMIT;`);
      }
    }
  } catch (error) {
    if (db.isTransaction) db.exec('ROLLBACK');
    db.close();
    throw error;
  }

  const sql = {
    collection: db.prepare('SELECT shape, document FROM collections WHERE key=?'),
    rows: db.prepare('SELECT id, position, json FROM records WHERE collection=?'),
    keys: db.prepare('SELECT key FROM collections ORDER BY key'),
    meta: db.prepare('SELECT value FROM meta WHERE name=?'),
  };
  if (!readOnly) Object.assign(sql, {
    saveCollection: db.prepare('INSERT INTO collections(key,shape,document) VALUES(?,?,?) ON CONFLICT(key) DO UPDATE SET shape=excluded.shape, document=excluded.document'),
    deleteCollection: db.prepare('DELETE FROM collections WHERE key=?'),
    saveRow: db.prepare('INSERT INTO records(collection,id,position,json) VALUES(?,?,?,?) ON CONFLICT(collection,id) DO UPDATE SET position=excluded.position, json=excluded.json'),
    moveRow: db.prepare('UPDATE records SET position=? WHERE collection=? AND id=?'),
    deleteRow: db.prepare('DELETE FROM records WHERE collection=? AND id=?'),
    saveMeta: db.prepare('INSERT INTO meta(name,value) VALUES(?,?) ON CONFLICT(name) DO UPDATE SET value=excluded.value'),
  });

  const loaded = new Map();
  function load(key) {
    if (loaded.has(key)) return loaded.get(key);
    const stored = sql.collection.get(key);
    let entry;
    if (stored?.shape === 'document') entry = { value: JSON.parse(stored.document) };
    else if (stored) {
      // Sorting here is much faster than SQLite carrying every record's text through its sorter.
      const rows = sql.rows.all(key).sort((left, right) => left.position - right.position).map(({ id, position, json }) => ({ id, position, value: JSON.parse(json) }));
      entry = { rows, value: rows.map(row => row.value) };
    }
    loaded.set(key, entry);
    return entry;
  }

  function planDocument(key, value, current) {
    const json = serialize(key, value);
    const saved = JSON.parse(json);
    if (current && !current.rows && isDeepStrictEqual(current.value, saved)) return null;
    return { entry: { value: saved }, write() {
      sql.deleteCollection.run(key);
      sql.saveCollection.run(key, 'document', json);
    } };
  }

  function planRows(key, values, current) {
    const previous = new Map((current?.rows || []).map(row => [row.id, row]));
    const ids = rowIds(values);
    const positions = assignPositions(ids.map(id => previous.get(id)?.position));
    const writes = [];
    const rows = ids.map((id, index) => {
      const stored = previous.get(id);
      const position = positions[index];
      let value = stored?.value;
      let json;
      if (!stored || (stored.value !== values[index] && !isDeepStrictEqual(stored.value, values[index]))) {
        // Parsing back detaches memory from the caller and drops what JSON cannot hold.
        const candidate = serialize(key, values[index] ?? null);
        const parsed = JSON.parse(candidate);
        if (!stored || !isDeepStrictEqual(stored.value, parsed)) {
          json = candidate;
          value = parsed;
        }
      }
      if (json !== undefined) writes.push(() => sql.saveRow.run(key, id, position, json));
      else if (stored.position !== position) writes.push(() => sql.moveRow.run(position, key, id));
      previous.delete(id);
      return { id, position, value };
    });
    for (const id of previous.keys()) writes.push(() => sql.deleteRow.run(key, id));
    if (current?.rows && writes.length === 0) return null;
    return { entry: { rows, value: rows.map(row => row.value) }, write() {
      if (!current?.rows) {
        sql.deleteCollection.run(key);
        sql.saveCollection.run(key, 'rows', null);
      }
      writes.forEach(write => write());
    } };
  }

  /** Saves all entries or none. A value of undefined removes the key. */
  function commit(entries, meta = {}) {
    const plans = new Map();
    for (const [key, value] of entries) {
      const current = load(key);
      if (value === undefined) {
        if (current) plans.set(key, { entry: undefined, write: () => sql.deleteCollection.run(key) });
        continue;
      }
      const plan = Array.isArray(value) ? planRows(key, value, current) : planDocument(key, value, current);
      if (plan) plans.set(key, plan);
    }
    const metaEntries = Object.entries(meta);
    if (plans.size === 0 && metaEntries.length === 0) return [];
    db.exec('BEGIN IMMEDIATE');
    try {
      plans.forEach(plan => plan.write());
      metaEntries.forEach(([name, value]) => sql.saveMeta.run(name, String(value)));
      db.exec('COMMIT');
    } catch (error) {
      if (db.isTransaction) db.exec('ROLLBACK');
      throw error;
    }
    return [...plans].map(([key, plan]) => {
      const previous = loaded.get(key)?.value;
      loaded.set(key, plan.entry);
      return { key, previous, next: plan.entry?.value };
    });
  }

  return {
    path: databasePath,
    /** Shared memory: callers must not change what they get. */
    read: key => load(key)?.value,
    commit,
    keys: () => sql.keys.all().map(row => row.key),
    getMeta: name => sql.meta.get(name)?.value,
    checkpoint: () => db.exec('PRAGMA wal_checkpoint(TRUNCATE)'),
    close: () => { if (db.isOpen) db.close(); },
  };
}

module.exports = { SCHEMA_VERSION, assignPositions, databaseError, openWorkspaceDatabase };
