function registerRuntimeIpcHandlers({
  ipcMain,
  getAppRuntimeInfo,
  restartMcpServer,
  waitForMcpServer,
  isMcpServerRunning,
  getMcpListenerStatus,
  findFreeMcpPort,
}) {
  ipcMain.handle('app/get-runtime-info', () => getAppRuntimeInfo());
  ipcMain.handle('mcp/restart-server', async () => {
    try {
      restartMcpServer();
      if (!isMcpServerRunning()) {
        return {
          success: false,
          error: 'MCP server is disabled. Enable mcpAgentAccessEnabled or set OMVRA_ENABLE_MCP_SERVER=1.',
        };
      }
      await waitForMcpServer?.();
      const listenerStatus = getMcpListenerStatus();
      if (listenerStatus?.status === 'error') {
        const portTaken = listenerStatus.errorCode === 'EADDRINUSE';
        return {
          success: false,
          error: portTaken ? `Another app is using port ${listenerStatus.port}.` : listenerStatus.error,
          listenerStatus,
          ...(portTaken ? { freePort: await findFreeMcpPort?.() } : {}),
        };
      }
      return { success: true, listenerStatus };
    } catch (error) {
      return { success: false, error: error?.message || String(error) };
    }
  });
}

module.exports = { registerRuntimeIpcHandlers };
