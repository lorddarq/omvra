const fs = require('fs');
const os = require('os');
const path = require('path');

/** Where Electron keeps app data, for scripts that run without it. */
function appDataPath() {
  if (process.platform === 'darwin') return path.join(os.homedir(), 'Library', 'Application Support');
  if (process.platform === 'win32') return process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');
  return process.env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config');
}

function resolveWorkspaceUserDataPath({ appDataPath, appName = 'Omvra', isDev, fileSystem = fs } = {}) {
  if (!isDev || typeof appDataPath !== 'string' || !appDataPath.trim()) return null;
  const legacyPath = path.join(appDataPath, '@figma', 'my-make-file');
  return fileSystem.existsSync(legacyPath) ? legacyPath : path.join(appDataPath, appName);
}

module.exports = { appDataPath, resolveWorkspaceUserDataPath };
