const { isWorkspaceAttachment } = require('../domain/attachment-reference.cjs');

// Decision S-4 is still open; this is the value the design proposes.
const ASK_ABOVE_BYTES = 25 * 1024 * 1024;

function registerAttachmentIpcHandlers({ ipcMain, dialog, fs, shell, attachments }) {
  const pickDirectory = async () => {
    const result = await dialog.showOpenDialog({ properties: ['openDirectory', 'createDirectory'] });
    return result.canceled ? null : result.filePaths[0] || null;
  };

  ipcMain.handle('goal-audit/pick-directory', pickDirectory);
  ipcMain.handle('skills/pick-directory', pickDirectory);
  ipcMain.handle('attachments/pick', async () => {
    const result = await dialog.showOpenDialog({ properties: ['openFile', 'multiSelections'] });
    return result.canceled ? [] : result.filePaths;
  });
  ipcMain.handle('attachments/verify', async (_, filePath) => {
    try {
      if (isWorkspaceAttachment(filePath)) return await attachments.findAttachment(filePath);
      const stats = await fs.promises.stat(filePath);
      return { exists: true, size: stats.size, mtime: stats.mtimeMs, readable: true };
    } catch (error) {
      return { exists: false, error: error.message };
    }
  });
  ipcMain.handle('attachments/embed', async (_, filePath) => {
    try {
      const stats = await fs.promises.stat(filePath);
      if (!stats.isFile()) return { success: false, linked: true };
      if (stats.size > ASK_ABOVE_BYTES) {
        const { response } = await dialog.showMessageBox({
          type: 'question',
          message: 'Copy this large file into your workspace?',
          detail: `It is ${Math.round(stats.size / 1024 / 1024)} MB. A copy takes that much space and opens on your other computers. A link only works on this computer.`,
          buttons: ['Link to file', 'Copy file', 'Cancel'],
          defaultId: 0,
          cancelId: 2,
        });
        if (response === 2) return { success: false, canceled: true };
        if (response === 0) return { success: false, linked: true };
      }
      const added = await attachments.addAttachment(filePath);
      return { success: true, path: added.reference, size: added.size };
    } catch (error) {
      return { success: false, error: error.message };
    }
  });
  ipcMain.handle('attachments/reveal', async (_, filePath) => {
    try {
      if (typeof filePath !== 'string' || !filePath.trim()) throw new Error('Attachment path is required');
      const file = isWorkspaceAttachment(filePath) ? await attachments.openableAttachment(filePath) : filePath;
      await fs.promises.stat(file);
      shell.showItemInFolder(file);
      return { success: true };
    } catch (error) {
      return { success: false, error: error.message };
    }
  });
}

module.exports = { registerAttachmentIpcHandlers };
