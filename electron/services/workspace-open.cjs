const path = require('node:path');
const { createWorkspaceStorageService } = require('./workspace-storage-service.cjs');
const { claimWorkspace } = require('./workspace-owner.cjs');
const { moveWorkspace, openMovedWorkspace, workspacePaths } = require('./workspace-move.cjs');
const { databaseError } = require('./workspace-database.cjs');

/**
 * Moving an existing workspace waits for Sorin's approval (plan task 5). Until
 * then only this switch starts it. A workspace that has moved always opens from
 * its database, with or without the switch.
 */
function isMoveAllowed(env = process.env) {
  return env.OMVRA_WORKSPACE_DATABASE === '1';
}

/** Claims and opens the workspace, for the app and for scripts alike. */
function openWorkspace({ Store, directory, name, allowMove = false, claimTimeoutMs = 0, logger = console }) {
  const paths = workspacePaths({ directory, name });
  const claim = claimWorkspace(paths.folder, { timeoutMs: claimTimeoutMs });
  if (!claim) throw databaseError('WORKSPACE_IN_USE', 'Another Omvra process is using this workspace.');
  try {
    let backend = openMovedWorkspace(paths, { Store, logger });
    if (!backend && !allowMove) {
      const json = createWorkspaceStorageService(new Store({ name, cwd: path.dirname(paths.legacy) }), { logger });
      return { store: json, storage: 'json', close: claim.release };
    }
    if (!backend) {
      const move = moveWorkspace(paths);
      logger.log?.(`[workspace-storage] Moved the workspace to its database. Backup: ${move.backupPath || 'not needed'}`);
      backend = openMovedWorkspace(paths, { Store, logger });
    }
    const store = createWorkspaceStorageService(backend, { logger });
    return { store, storage: 'database', close() { backend.close(); claim.release(); } };
  } catch (error) {
    claim.release();
    throw error;
  }
}

/** For diagnostics: reads beside a running app, without claiming or changing anything. */
function openWorkspaceForReading({ Store, directory, name }) {
  const paths = workspacePaths({ directory, name });
  const moved = openMovedWorkspace(paths, { Store, readOnly: true });
  if (moved) return { store: moved, storage: 'database' };
  return { store: new Store({ name, cwd: directory }), storage: 'json' };
}

module.exports = { isMoveAllowed, openWorkspace, openWorkspaceForReading };
