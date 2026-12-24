const { execFile } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const PATHS_PER_CALL = 200;

/** The helper is built by `npm run build:sync-status` and shipped beside the app. */
function findHelper({ isPackaged, resourcesPath, appPath, platform = process.platform }) {
  if (platform !== 'darwin') return null;
  const file = isPackaged ? path.join(resourcesPath, 'sync-status') : path.join(appPath, 'native', 'build', 'sync-status');
  return fs.existsSync(file) ? file : null;
}

/**
 * Asks macOS whether files reached iCloud. Answers `uploaded` only when the system
 * says so for every file; `unknown` whenever it cannot tell.
 */
function createUploadStatus({ helper, timeoutMs = 5000, run = execFile }) {
  const ask = paths => new Promise(resolve => {
    run(helper, paths, { timeout: timeoutMs, maxBuffer: 8 * 1024 * 1024 }, (error, stdout) => {
      if (error) return resolve(null);
      try { return resolve(String(stdout).trim().split('\n').map(line => JSON.parse(line))); } catch { return resolve(null); }
    });
  });

  return async function uploadStatus(paths) {
    if (!helper || paths.length === 0) return 'unknown';
    const answers = [];
    for (let index = 0; index < paths.length; index += PATHS_PER_CALL) {
      const part = await ask(paths.slice(index, index + PATHS_PER_CALL));
      if (!part) return 'unknown';
      answers.push(...part);
    }
    if (answers.length !== paths.length || answers.some(answer => answer.error)) return 'unknown';
    if (answers.some(answer => answer.synced !== true)) return 'not-synced';
    // An error can be reported while an upload is still going on, so it only means "not yet".
    return answers.every(answer => answer.uploaded === true && answer.uploading !== true) ? 'uploaded' : 'uploading';
  };
}

module.exports = { createUploadStatus, findHelper };
