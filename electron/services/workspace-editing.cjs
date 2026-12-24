const { randomUUID } = require('node:crypto');

/** Asks every window whether something is half typed. No answer counts as yes: waiting is safe. */
function createEditingQuestion({ ipcMain, listWindows, timeoutMs = 1000 }) {
  const waiting = new Map();
  ipcMain.on('workspace-folder/editing', (_event, answer) => waiting.get(answer?.requestId)?.(answer.editing === true));

  const ask = window => new Promise(resolve => {
    const requestId = randomUUID();
    const finish = editing => { clearTimeout(timer); waiting.delete(requestId); resolve(editing); };
    const timer = setTimeout(() => finish(true), timeoutMs);
    waiting.set(requestId, finish);
    window.webContents.send('workspace-folder/ask-editing', requestId);
  });

  return async () => (await Promise.all(listWindows().filter(window => !window.isDestroyed()).map(ask))).some(Boolean);
}

module.exports = { createEditingQuestion };
