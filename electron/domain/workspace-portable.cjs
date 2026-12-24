// What leaves this computer when a copy goes into the linked folder, and how a
// copy from another computer is read. Project folders are different on every
// computer, so a copy only says that one is needed.
const { isPlainObject } = require('./store-diff.cjs');

const RECORDS_WITH_FOLDER = ['omvra.tasks.v1', 'omvra.swimlanes.v1'];

function mapRecords(values, change) {
  const next = { ...values };
  for (const key of RECORDS_WITH_FOLDER) {
    if (Array.isArray(next[key])) next[key] = next[key].map(record => change(record, key));
  }
  return next;
}

/** Stands for the home folder, whose path holds a person's name and differs per computer. */
const HOME_MARK = 'omvra-home:';

/** Changes whole-path strings only. Text that mentions a path is the person's own. Unchanged parts are shared, not copied. */
function mapStrings(value, change) {
  if (typeof value === 'string') return change(value);
  const list = Array.isArray(value);
  if (!list && !isPlainObject(value)) return value;
  let next = value;
  for (const key of Object.keys(value)) {
    const item = mapStrings(value[key], change);
    if (item === value[key]) continue;
    if (next === value) next = list ? [...value] : { ...value };
    next[key] = item;
  }
  return next;
}

function homeRules(home) {
  if (!home || home.length < 3) return null;
  const isInside = text => text.startsWith(home) && /^[\\/]/.test(text.slice(home.length)) && !text.includes('\n');
  return {
    hide: text => (isInside(text) ? HOME_MARK + text.slice(home.length) : text),
    show: text => (text.startsWith(HOME_MARK) ? home + text.slice(HOME_MARK.length) : text),
  };
}

/** Keeps only the given workspace lists and replaces folder paths with `needsFolder`. */
function toPortable(values, workspaceKeys, { home } = {}) {
  const shared = Object.fromEntries(workspaceKeys.filter(key => values[key] !== undefined).map(key => [key, values[key]]));
  const portable = mapRecords(shared, record => {
    if (!record?.repositoryFolder) return record;
    const { repositoryFolder: _local, ...rest } = record;
    return { ...rest, needsFolder: true };
  });
  const rules = homeRules(home);
  return rules ? mapStrings(portable, rules.hide) : portable;
}

/** Puts back the folders chosen on this computer. The others keep `needsFolder`. */
function fromPortable(values, localValues, { home } = {}) {
  const rules = homeRules(home);
  const foldersByKey = new Map(RECORDS_WITH_FOLDER.map(key => [key, new Map(
    (Array.isArray(localValues?.[key]) ? localValues[key] : [])
      .filter(record => record?.repositoryFolder)
      .map(record => [record.id, record.repositoryFolder]),
  )]));
  return mapRecords(rules ? mapStrings(values, rules.show) : values, (record, key) => {
    const repositoryFolder = foldersByKey.get(key).get(record?.id);
    if (!repositoryFolder) return record;
    const { needsFolder: _needed, ...rest } = record;
    return { ...rest, repositoryFolder };
  });
}

module.exports = { fromPortable, toPortable };
