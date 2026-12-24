#!/usr/bin/env node
// Shows where a workspace is stored, moves it into the database, or moves it back.
//
//   node electron/scripts/workspace-storage.cjs status|move|undo --folder <folder> [--name omvra-store]
//
// Quit Omvra first for move and undo. There is no default folder, so this can
// never change a workspace nobody named.
const path = require('node:path');
const Store = require('electron-store');
const { claimWorkspace } = require('../services/workspace-owner.cjs');
const { moveWorkspace, readMove, readText, returnToJson, workspacePaths } = require('../services/workspace-move.cjs');

function option(name, fallback) {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : fallback;
}

function main() {
  const command = process.argv[2];
  const folder = option('--folder');
  if (!['status', 'move', 'undo'].includes(command) || !folder) {
    throw new Error('Usage: workspace-storage.cjs status|move|undo --folder <folder> [--name omvra-store]');
  }
  const paths = workspacePaths({ directory: path.resolve(folder), name: option('--name', 'omvra-store') });
  const legacy = readText(paths.legacy);
  if (legacy === null) throw new Error(`No workspace at ${paths.legacy}`);
  if (command === 'status') return { storage: readMove(legacy) ? 'database' : 'json', file: readMove(legacy) ? paths.database : paths.legacy };
  const claim = claimWorkspace(paths.folder);
  if (!claim) throw new Error('Omvra is using this workspace. Quit it and try again.');
  try {
    return command === 'move' ? moveWorkspace(paths) : returnToJson(paths, { Store });
  } finally {
    claim.release();
  }
}

try {
  console.log(JSON.stringify(main(), null, 2));
} catch (error) {
  console.error(error?.message || error);
  process.exitCode = 1;
}
