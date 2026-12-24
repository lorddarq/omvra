// What leaves this computer when a copy goes into the linked folder, and how a
// copy from another computer is read. Project folders are different on every
// computer, so a copy only says that one is needed.
const RECORDS_WITH_FOLDER = ['omvra.tasks.v1', 'omvra.swimlanes.v1'];

function mapRecords(values, change) {
  const next = { ...values };
  for (const key of RECORDS_WITH_FOLDER) {
    if (Array.isArray(next[key])) next[key] = next[key].map(record => change(record, key));
  }
  return next;
}

/** Keeps only the given workspace lists and replaces folder paths with `needsFolder`. */
function toPortable(values, workspaceKeys) {
  const shared = Object.fromEntries(workspaceKeys.filter(key => values[key] !== undefined).map(key => [key, values[key]]));
  return mapRecords(shared, record => {
    if (!record?.repositoryFolder) return record;
    const { repositoryFolder: _local, ...rest } = record;
    return { ...rest, needsFolder: true };
  });
}

/** Puts back the folders chosen on this computer. The others keep `needsFolder`. */
function fromPortable(values, localValues) {
  const foldersByKey = new Map(RECORDS_WITH_FOLDER.map(key => [key, new Map(
    (Array.isArray(localValues?.[key]) ? localValues[key] : [])
      .filter(record => record?.repositoryFolder)
      .map(record => [record.id, record.repositoryFolder]),
  )]));
  return mapRecords(values, (record, key) => {
    const repositoryFolder = foldersByKey.get(key).get(record?.id);
    if (!repositoryFolder) return record;
    const { needsFolder: _needed, ...rest } = record;
    return { ...rest, repositoryFolder };
  });
}

module.exports = { fromPortable, toPortable };
