function registerWorkspaceFolderIpcHandlers({ ipcMain, dialog, folder, sync, shell }) {
  const withSync = status => (status ? { ...status, sync: sync.describe() } : status);
  ipcMain.handle('workspace-folder/status', async () => withSync(await folder.status()));
  /** Opens the linked folder only: the interface never names a path. */
  ipcMain.handle('workspace-folder/open', async () => {
    const { path } = await folder.status();
    return { ok: Boolean(path) && !await shell.openPath(path) };
  });
  ipcMain.handle('workspace-folder/check-now', async () => {
    await sync.sync();
    return withSync(await folder.status());
  });
  ipcMain.handle('workspace-folder/choices', () => sync.choices());
  ipcMain.handle('workspace-folder/choose-version', (_, payload) => sync.choose({
    id: typeof payload?.id === 'string' ? payload.id : '',
    version: payload?.version === 0 || payload?.version === 1 ? payload.version : null,
  }));
  ipcMain.handle('workspace-folder/run-schedules-here', () => { sync.runSchedulesHere(); return sync.describe(); });
  /** Opens the system folder picker, then checks the choice. Changes nothing. */
  ipcMain.handle('workspace-folder/choose', async () => {
    const result = await dialog.showOpenDialog({ properties: ['openDirectory', 'createDirectory'], buttonLabel: 'Choose' });
    if (result.canceled || !result.filePaths[0]) return null;
    const found = await folder.check(result.filePaths[0]);
    return found.workspaceId ? { ...found, preview: await sync.preview(found) } : found;
  });
  ipcMain.handle('workspace-folder/link', async (_, payload) => {
    const result = await folder.link({
      path: typeof payload?.path === 'string' ? payload.path : '',
      replaceWorkspaceId: typeof payload?.replaceWorkspaceId === 'string' ? payload.replaceWorkspaceId : undefined,
    });
    // Only joining an existing workspace makes a backup, so without one this computer set the folder up.
    if (result.ok) void sync.linkChanged({ created: !result.backupPath && !result.moved, moved: result.moved });
    return { ...result, status: withSync(result.status) };
  });
  ipcMain.handle('workspace-folder/unlink', async (_, payload) => {
    const result = await folder.unlink({ leaveAttachments: payload?.leaveAttachments === true });
    if (result.ok) await sync.linkChanged();
    return { ...result, status: withSync(result.status) };
  });
}

module.exports = { registerWorkspaceFolderIpcHandlers };
