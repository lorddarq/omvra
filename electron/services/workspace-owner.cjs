const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

const SQLITE_BUSY = 5;

/**
 * Lets one process at a time use the workspace. The claim is a lock held by the
 * operating system, so a crash releases it. Returns null when another process has it.
 */
function claimWorkspace(directory, { timeoutMs = 0 } = {}) {
  fs.mkdirSync(directory, { recursive: true, mode: 0o700 });
  const lock = new DatabaseSync(path.join(directory, 'owner.lock'), { timeout: timeoutMs });
  try {
    lock.exec('BEGIN EXCLUSIVE');
  } catch (error) {
    lock.close();
    if ((error.errcode & 0xff) === SQLITE_BUSY) return null;
    throw error;
  }
  return { release: () => { if (lock.isOpen) lock.close(); } };
}

module.exports = { claimWorkspace };
