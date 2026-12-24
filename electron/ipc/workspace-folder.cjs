function registerWorkspaceFolderIpcHandlers({ ipcMain, dialog, folder }) {
  ipcMain.handle('workspace-folder/status', () => folder.status());
  /** Opens the system folder picker, then checks the choice. Changes nothing. */
  ipcMain.handle('workspace-folder/choose', async () => {
    const result = await dialog.showOpenDialog({ properties: ['openDirectory', 'createDirectory'], buttonLabel: 'Choose' });
    return result.canceled || !result.filePaths[0] ? null : folder.check(result.filePaths[0]);
  });
  ipcMain.handle('workspace-folder/link', (_, payload) => folder.link({
    path: typeof payload?.path === 'string' ? payload.path : '',
    replaceWorkspaceId: typeof payload?.replaceWorkspaceId === 'string' ? payload.replaceWorkspaceId : undefined,
  }));
  ipcMain.handle('workspace-folder/unlink', (_, payload) => folder.unlink({ leaveAttachments: payload?.leaveAttachments === true }));
}

module.exports = { registerWorkspaceFolderIpcHandlers };
