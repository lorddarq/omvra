const { app, BrowserWindow, ipcMain, dialog, nativeTheme, powerMonitor, shell } = require('electron');
const { spawnSync } = require('child_process');
const { randomUUID } = require('crypto');
const path = require('path');
const fs = require('fs');
const Store = require('electron-store');
let autoUpdater = null;
let autoUpdaterLoadError = null;
try {
  ({ autoUpdater } = require('electron-updater'));
} catch (error) {
  autoUpdaterLoadError = error?.message || String(error);
  console.warn('[updates] electron-updater is unavailable:', error?.message || error);
}
const { registerMcpIpcHandlers } = require('./ipc/mcp.cjs');
const {registerAgentWorkIpcHandlers}=require('./ipc/agent-work.cjs');
const { registerStoreIpcHandlers } = require('./ipc/store.cjs');
const { registerGoalIpcHandlers } = require('./ipc/goals.cjs');
const { registerDocumentIpcHandlers } = require('./ipc/documents.cjs');
const { registerAttachmentIpcHandlers } = require('./ipc/attachments.cjs');
const { registerWorkspaceFolderIpcHandlers } = require('./ipc/workspace-folder.cjs');
const { registerSkillIpcHandlers } = require('./ipc/skills.cjs');
const { registerExternalLinkIpcHandlers } = require('./ipc/external-links.cjs');
const { registerRuntimeIpcHandlers } = require('./ipc/runtime.cjs');
const { registerAgentRuntimeIpcHandlers } = require('./ipc/agent-runtime.cjs');
const { registerPerformanceIpcHandlers } = require('./ipc/performance.cjs');
const { applyAppearance, getWindowBackground } = require('./services/appearance.cjs');
const { createAgentRuntimeSessionRunner } = require('./services/agent-runtime-session-runner.cjs');
const { readDefaults: readAgentRuntimeDefaults, resolveProfile: resolveAgentRuntimeProfile } = require('./domain/agent-runtime-profile-service.cjs');
const { registerTaskContextIpcHandlers } = require('./ipc/task-context.cjs');
const { captureMeaningfulTaskCheckpoints } = require('./domain/task-context-checkpoint-service.cjs');
const { leafPathsOf } = require('./domain/store-diff.cjs');
const { startMcpHttpServer, waitForMcpHttpServerReady } = require('./services/mcp-http-server.cjs');
const { buildLocalCommand, createMcpConnections, findFreePort } = require('./services/mcp-connections.cjs');
const { getMcpServerConfig, getMcpCapabilityProfile } = require('./services/workspace-service.cjs');
const {
  createUpdateController,
  normalizeUpdateChannel,
  normalizeUnsupportedReason,
} = require('./services/update-service.cjs');
const { registerUpdateIpcHandlers } = require('./services/update-ipc.cjs');
const {
  isMcpAgentAccessEnabled,
  buildMcpListenerStatus,
  updateGoal,
  updateGoalArtifactReferences,
  archiveMcpAuditEntries,
  listTaskContextEntries,
  getTaskContextEntry,
  appendTaskContextEntry,
  appendAgentRuntimeEvent,
  updateAgentRuntimeTaskExecution,
  finalizeAgentRuntimeAttempt,
  appendAgentRuntimeOutcome,
  confirmAgentExecutionStart,
  resolveAgentSessionModel,
  createAgentRuntimeSessionBinding,
  evaluateAgentRuntimeGovernance,
  readAgentWorkHistory,
  listAgentRuntimeSessions,
  prepareAgentExecution,
  recoverOrphanedTaskExecution,
  resetAgentRuntimeTaskCache,
  prepareAgentRuntimeSessionArchive,
  initializeAgentWorkStorage,
  updateAgentRuntimeSessionBinding,
  transitionTaskContribution,
  moveTaskToStatus,
  getTaskById,
  resolveTaskExecutionContext,
} = require('./services/workspace-service.cjs');
const { recordGoalPolicyChangeImpact } = require('./services/goal-policy.cjs');
const { createGoalLifecycleService, resolveGoalSkills } = require('./services/goal-lifecycle-service.cjs');
const { readGoalRecords } = require('./services/goal-state-service.cjs');
const { runDueSchedules } = require('./services/goal-schedule-service.cjs');
const { createGoalRuntimeService } = require('./services/goal-runtime-service.cjs');
const { getBundledSkillsRoot } = require('./services/skill-service.cjs');
const { isMoveAllowed, openWorkspace } = require('./services/workspace-open.cjs');
const { createWorkspaceFolderService } = require('./services/workspace-folder.cjs');
const { createWorkspaceSyncService } = require('./services/workspace-sync.cjs');
const { createUploadStatus, findHelper } = require('./services/workspace-upload-status.cjs');
const { createEditingQuestion } = require('./services/workspace-editing.cjs');
const { resolveWorkspaceUserDataPath } = require('./services/workspace-paths.cjs');
const { createPerformanceLogService } = require('./services/performance-log.cjs');

const APP_NAME = 'Omvra';
const AGENT_RUNTIME_RECONCILIATION_INTERVAL_MS = 5_000;
// Consider the app to be in dev mode when it's not packaged. This avoids trying to load a dev server in packaged builds.
const isDev = !app.isPackaged;
const storeName = isDev ? 'omvra-store-dev' : 'omvra-store';
// Keep existing development workspaces on their original path after the package rename.
const appDataPath = app.getPath('appData');
const userDataPath = resolveWorkspaceUserDataPath({ appDataPath, appName: APP_NAME, isDev }) || app.getPath('userData');
app.setName(APP_NAME);
app.setPath('userData', userDataPath);
if(!claimSingleInstance()) {
  console.log(`[omvra] Omvra is already running${isDev ? ' in development' : ''}, so this copy closed.`);
  app.exit(0); process.exit(0);
}
// The lock and the browser cache follow the data folder, which development shares
// with the installed app. Its own folder for both lets the two run side by side.
// Each keeps its own workspace, which openWorkspace claims separately.
function claimSingleInstance() {
  if (!isDev) return app.requestSingleInstanceLock();
  const sessionPath = path.join(userDataPath, 'dev-session');
  fs.mkdirSync(sessionPath, { recursive: true });
  app.setPath('sessionData', sessionPath);
  app.setPath('userData', sessionPath);
  try { return app.requestSingleInstanceLock(); } finally { app.setPath('userData', userDataPath); }
}
app.on('second-instance',()=>{ const window=BrowserWindow.getAllWindows()[0]; if(window){if(window.isMinimized())window.restore();window.focus();} });
const workspace = openWorkspaceOrExit();
const { store } = workspace;
app.once('quit', () => workspace.close());
function openWorkspaceOrExit() {
  try {
    // A script may hold the workspace for one request, so wait for it briefly.
    return openWorkspace({ Store, directory: app.getPath('userData'), name: storeName, allowMove: isMoveAllowed(), claimTimeoutMs: 5000 });
  } catch (error) {
    console.error('[workspace-storage] Could not open the workspace:', error);
    dialog.showErrorBox('Omvra could not open your workspace', `${error?.message || error}\n\nNothing was changed. Your workspace is in:\n${app.getPath('userData')}`);
    app.exit(1);
    return process.exit(1);
  }
}
// Runs before anything can save, so no write of ours can be in progress.
try {
  const removed = store.removeAbandonedTempFiles();
  if (removed.length) console.log(`[workspace-storage] Removed ${removed.length} abandoned temporary file(s)`);
} catch (error) {
  console.warn('[workspace-storage] Temporary file clean-up skipped:', error?.code || error?.message);
}
const performanceLog = createPerformanceLogService({
  logsDirectory: path.join(app.getPath('userData'), 'performance-logs'),
  shell,
});
const agentWorkReady = initializeAgentWorkStorage(store);
agentWorkReady.catch(error => console.error('[agent-work] Storage unavailable:', error.code || 'AGENT_WORK_STORAGE_FAILED'));
const { publicResult } = require('./services/agent-work-session-service.cjs');
const { createRuntimeNotificationScheduler } = require('./services/agent-runtime-notifications.cjs');
const runtimeModalBySender = new Map();
const runtimeNotifications = createRuntimeNotificationScheduler({
  isTaskVisible: taskId => BrowserWindow.getAllWindows().some(window => !window.isDestroyed() && window.isVisible() && !window.isMinimized() && runtimeModalBySender.get(window.webContents.id) === taskId),
  send: notification => {
    const window = BrowserWindow.getFocusedWindow() || BrowserWindow.getAllWindows().find(candidate => !candidate.isDestroyed());
    if (!window || window.isDestroyed()) return false;
    window.webContents.send(AGENT_RUNTIME_EVENT_CHANNEL, {kind:'notification',notification});
    return true;
  },
});
const { createAgentRuntimeDelivery } = require('./services/agent-runtime-delivery.cjs');
const runtimeDelivery = createAgentRuntimeDelivery({
  listRequests: bindingId => agentRuntimeSessionRunner.listRequests(bindingId),
  loadBinding: async bindingId => publicResult(await listAgentRuntimeSessions(store, { bindingId, limit: 1, includeEvents: false }))?.bindings?.[0] || null,
  logger: console,
});
const runtimeDeliveryOwners = new Set();
function runtimeDeliveryOwner(sender) {
  const ownerId = sender.id;
  if (!runtimeDeliveryOwners.has(ownerId)) {
    runtimeDeliveryOwners.add(ownerId);
    sender.once('destroyed', () => { runtimeDeliveryOwners.delete(ownerId); runtimeDelivery.releaseOwner(ownerId); });
    // A reload keeps the same sender; its previous page's subscriptions must not leak.
    sender.on('did-navigate', () => runtimeDelivery.releaseOwner(ownerId));
  }
  return {
    ownerId,
    send: envelope => {
      if (sender.isDestroyed()) return false;
      sender.send(AGENT_RUNTIME_DELIVERY_CHANNEL, envelope);
      return true;
    },
    isWindowVisible: () => {
      const window = BrowserWindow.fromWebContents(sender);
      return Boolean(window && !window.isDestroyed() && window.isVisible() && !window.isMinimized());
    },
  };
}
// Only explicitly named fields cross from the renderer; ownership always comes from the sender.
const runtimeDeliveryIpc = {
  subscribe: (sender, { bindingId, visible, requestId }) => runtimeDelivery.subscribe({ bindingId, visible, requestId, ...runtimeDeliveryOwner(sender) }),
  setVisibility: (sender, { subscriptionId, visible, requestId }) => runtimeDelivery.setVisibility({ subscriptionId, visible, requestId, ownerId: sender.id }),
  snapshot: (sender, { subscriptionId, requestId }) => runtimeDelivery.snapshot({ subscriptionId, requestId, ownerId: sender.id }),
  acknowledge: (sender, { subscriptionId, version }) => runtimeDelivery.acknowledge({ subscriptionId, version, ownerId: sender.id }),
  unsubscribe: (sender, { subscriptionId }) => runtimeDelivery.unsubscribe({ subscriptionId, ownerId: sender.id }),
  diagnostics: () => ({ ok: true, value: runtimeDelivery.diagnostics() }),
};
app.on('browser-window-created', (_event, window) => {
  const ownerId = window.webContents.id;
  for (const name of ['minimize', 'hide']) window.on(name, () => runtimeDelivery.windowVisibilityChanged(ownerId, false));
  for (const name of ['restore', 'show']) window.on(name, () => runtimeDelivery.windowVisibilityChanged(ownerId, !window.isMinimized() && window.isVisible()));
});
const agentRuntimeSessionRunner = createAgentRuntimeSessionRunner({
  store,
  readFinalText: (bindingId, turnId) => runtimeDelivery.finalText(bindingId, turnId),
  resolveProfile: resolveAgentRuntimeProfile,
  confirmStart: (runtimeStore, payload) => confirmAgentExecutionStart(runtimeStore, payload),
  transitionContribution: (runtimeStore, payload) => transitionTaskContribution(runtimeStore, payload),
  moveTaskToStatus: (runtimeStore, payload) => moveTaskToStatus(runtimeStore, payload),
  finalizeTaskAttempt: (runtimeStore, payload) => finalizeAgentRuntimeAttempt(runtimeStore, payload),
  createBinding: (runtimeStore, payload) => createAgentRuntimeSessionBinding(runtimeStore, payload),
  updateBinding: (runtimeStore, payload) => updateAgentRuntimeSessionBinding(runtimeStore, payload),
  appendEvent: (runtimeStore, payload) => appendAgentRuntimeEvent(runtimeStore, payload),
  emitRuntimeEvent: (payload) => broadcastAgentRuntimeEvent(publicResult(payload)),
  updateTaskExecutionState: (runtimeStore, payload) => updateAgentRuntimeTaskExecution(runtimeStore, payload),
  listSessions: (runtimeStore, payload) => listAgentRuntimeSessions(runtimeStore, payload),
  getTaskById: (runtimeStore, taskId) => getTaskById(runtimeStore, taskId),
  resolveTaskContext: (runtimeStore, taskId) => resolveTaskExecutionContext(runtimeStore, taskId, {
    skillsRoot: getBundledSkillsRoot({
      isPackaged: app.isPackaged,
      appPath: app.getAppPath(),
      resourcesPath: process.resourcesPath,
    }),
    userDataPath: app.getPath('userData'),
  }),
  resolveSessionModel: (runtimeStore, payload) => resolveAgentSessionModel(runtimeStore, payload),
  listTaskContext: (runtimeStore, payload) => listTaskContextEntries(runtimeStore, payload),
  getTaskContextEntry: (runtimeStore, payload) => getTaskContextEntry(runtimeStore, payload),
  ensureMcpReady: () => ensureMcpServerReady(),
  logger: console,
});
const STORE_DID_CHANGE_CHANNEL = 'store/did-change';
const AGENT_RUNTIME_EVENT_CHANNEL = 'agent-runtime/event';
const AGENT_RUNTIME_DELIVERY_CHANNEL = 'agent-runtime/delivery';
const RENDERER_DIAGNOSTIC_CHANNEL = 'renderer/diagnostic';
const RENDERER_FAILURES_KEY = 'omvra.rendererFailures.v1';
const AGENT_RUNTIME_STORE_KEYS = new Set([
  'omvra.acpSessionBindings.v1',
  'omvra.acpSessionEvents.v1',
  'omvra.taskContributionAttempts.v1',
]);
const UPDATE_STATE_CHANNEL = 'updates/state-changed';
const GOAL_RUNTIME_CHANGED_CHANNEL = 'goals/runtime-changed';
const PREFERENCES_KEY = 'omvra.preferences.v1';
const TASKS_KEY = 'omvra.tasks.v1';
const pendingRendererStoreMutationKeys = new Set();
const goalRuntime = createGoalRuntimeService({ store });
let mcpHttpServer = null;
let mcpServerRun = 0;
const mcpConnections = createMcpConnections({
  store,
  onChange: () => {
    for (const window of BrowserWindow.getAllWindows()) {
      if (!window.isDestroyed()) window.webContents.send('mcp/connections-changed');
    }
  },
});
let updateController = null;
let goalScheduleTimer = null;
let agentRuntimeReconciliationTimer = null;
let mcpRuntimeState = {
  status: 'stopped',
  listening: false,
  error: null,
  boundAddress: null,
  boundUrl: null,
  lastStartedAt: null,
  lastStoppedAt: null,
  lastUpdatedAt: null,
  restartRequired: false,
};

function setMcpRuntimeState(nextState) {
  mcpRuntimeState = {
    ...mcpRuntimeState,
    ...nextState,
  };
}

function shouldStartMcpServer() {
  // Explicit runtime overrides for troubleshooting enterprise endpoint controls.
  if (process.env.OMVRA_DISABLE_MCP_SERVER === '1') return false;
  if (process.env.OMVRA_ENABLE_MCP_SERVER === '1') return true;
  return isMcpAgentAccessEnabled(store);
}

function restartMcpServer() {
  // A server that is closing reports late. Only the newest one may set the state.
  const run = ++mcpServerRun;
  if (mcpHttpServer) {
    mcpHttpServer.close();
    mcpHttpServer = null;
  }
  if (!shouldStartMcpServer()) {
    console.log('[mcp] Startup skipped (disabled by preferences or environment)');
    setMcpRuntimeState({
      status: 'disabled',
      listening: false,
      error: null,
      errorCode: null,
      boundAddress: null,
      boundUrl: null,
      restartRequired: false,
      lastStoppedAt: new Date().toISOString(),
      lastUpdatedAt: new Date().toISOString(),
    });
    return;
  }
  mcpHttpServer = startMcpHttpServer(store, {
    logger: console,
    connections: mcpConnections,
    onStatusChange: state => { if (run === mcpServerRun) setMcpRuntimeState(state); },
    skillsRoot: getBundledSkillsRoot({
      isPackaged: app.isPackaged,
      appPath: app.getAppPath(),
      resourcesPath: process.resourcesPath,
    }),
    userSkillsRoot: app.getPath('userData'),
    emitRuntimeChange: goalRuntime.emit,
  });
}

async function ensureMcpServerReady() {
  if (!shouldStartMcpServer()) {
    return { ok: false, error: 'ACP_MCP_UNAVAILABLE', message: 'Connected apps are turned off, so the agent can’t reach your tasks. Turn on “Let apps connect” in Settings → Connected apps.' };
  }
  if (mcpRuntimeState.status === 'error') {
    return { ok: false, error: 'ACP_MCP_UNAVAILABLE', message: mcpRuntimeState.error || 'Omvra’s connection service didn’t start. Check Settings → Connected apps.' };
  }
  if (!mcpHttpServer) restartMcpServer();
  const readiness = await waitForMcpHttpServerReady(mcpHttpServer);
  if (!readiness.ok) return { ...readiness, error: 'ACP_MCP_UNAVAILABLE' };
  return { ok: true, listenerStatus: buildMcpListenerStatus(store, mcpRuntimeState) };
}

function startGoalScheduleRuntime() {
  if (goalScheduleTimer) clearInterval(goalScheduleTimer);
  const lifecycle = createGoalLifecycleService({
    store,
    skillsRoot: getBundledSkillsRoot({
      isPackaged: app.isPackaged,
      appPath: app.getAppPath(),
      resourcesPath: process.resourcesPath,
    }),
    userDataPath: app.getPath('userData'),
    onRuntimeChange: goalRuntime.emit,
  });
  const tick = () => {
    try {
      if (!workspaceSync.mayRunSchedules()) return;
      const result = runDueSchedules({ store, lifecycle, onRuntimeChange: goalRuntime.emit });
      if (result.occurrences.length) console.log(`[goals] scheduled ${result.occurrences.length} occurrence(s)`);
    } catch (error) {
      console.error('[goals] schedule runtime failed:', error?.message || error);
    }
  };
  tick();
  goalScheduleTimer = setInterval(tick, 30_000);
}

function startAgentRuntimeReconciliation() {
  if (agentRuntimeReconciliationTimer) clearInterval(agentRuntimeReconciliationTimer);
  let reconciling = false;
  const tick = async () => {
    if(reconciling) return;
    reconciling = true;
    try {
      if (!readAgentRuntimeDefaults(store).acpRuntimeAccessEnabled && !agentRuntimeSessionRunner.hasLiveSessions()) return;
      await agentRuntimeSessionRunner.reconcile();
    } catch (error) {
      console.error('[agent-runtime] reconciliation failed:', error?.code || 'AGENT_WORK_STORAGE_FAILED');
    } finally { reconciling = false; }
  };
  tick();
  agentRuntimeReconciliationTimer = setInterval(tick, AGENT_RUNTIME_RECONCILIATION_INTERVAL_MS);
}

function broadcastStoreDidChange(keys = []) {
  const payload = {
    updatedAt: new Date().toISOString(),
    keys,
  };

  for (const window of BrowserWindow.getAllWindows()) {
    if (!window.isDestroyed()) {
      window.webContents.send(STORE_DID_CHANGE_CHANNEL, payload);
    }
  }
}

function broadcastAgentRuntimeEvent(payload) {
  // Delivery publishes the committed projection first, so completion notifications can
  // never overtake the final state/output they announce.
  const delivered = runtimeDelivery.accept(payload);
  // Terminal lines are for the open window only: no notification, no event, no storage.
  if (payload.kind === 'terminal') return;
  if (!delivered.stale) {
    runtimeNotifications.accept(delivered.accepted && payload.binding ? { ...payload, binding: { ...payload.binding, snapshotVersion: delivered.version } } : payload);
  }
  // Model output crosses IPC only as bounded delivery projections, never per token.
  if (delivered.ordinaryOutput) return;
  for (const window of BrowserWindow.getAllWindows()) {
    if (window.isDestroyed()) continue;
    // Hidden or minimized windows receive lifecycle and attention changes, not per-event detail.
    if (payload.kind === 'event' && (!window.isVisible() || window.isMinimized())) continue;
    window.webContents.send(AGENT_RUNTIME_EVENT_CHANNEL, payload);
  }
}

async function recordRendererFailure(details = {}) {
  const current = Array.isArray(store.get(RENDERER_FAILURES_KEY)) ? store.get(RENDERER_FAILURES_KEY) : [];
  const sessions = await listAgentRuntimeSessions(store, { limit: 20, activeOnly:true }).catch(()=>({bindings:[]}));
  const report = {
    id: randomUUID(),
    occurredAt: new Date().toISOString(),
    ...Object.fromEntries(Object.entries(details).filter(([, value]) => value !== undefined && value !== null)),
    activeRuntimeBindings: (sessions?.bindings || [])
      .filter(binding => ['queued', 'starting', 'active', 'waiting-input', 'cancelling'].includes(binding.turn?.state))
      .map(binding => ({ id: binding.id, state: binding.turn.state, turnId: binding.turn.id, taskId: binding.scope?.taskId || null, updatedAt: binding.turn.updatedAt || binding.updatedAt || null, lastObservedAt: binding.lastObservedAt || null })),
  };
  store.set(RENDERER_FAILURES_KEY, current.concat(report).slice(-20));
  console.error('[renderer-diagnostic]', report);
}

goalRuntime.onChanged((event) => {
  for (const window of BrowserWindow.getAllWindows()) {
    if (!window.isDestroyed()) window.webContents.send(GOAL_RUNTIME_CHANGED_CHANNEL, event);
  }
});

function broadcastUpdateState(updateState) {
  for (const window of BrowserWindow.getAllWindows()) {
    if (!window.isDestroyed()) {
      window.webContents.send(UPDATE_STATE_CHANNEL, updateState);
    }
  }
}

function getStoredUpdateChannel() {
  const storedPreferences = store.get(PREFERENCES_KEY);
  return normalizeUpdateChannel(storedPreferences?.updateChannel);
}

function setStoredUpdateChannel(channel) {
  const normalized = normalizeUpdateChannel(channel);
  const storedPreferences = store.get(PREFERENCES_KEY);
  store.set(PREFERENCES_KEY, {
    ...(storedPreferences && typeof storedPreferences === 'object' ? storedPreferences : {}),
    updateChannel: normalized,
  });
  return normalized;
}

function syncUpdateChannelFromStore() {
  if (!updateController) return null;
  return updateController.setChannel(getStoredUpdateChannel());
}

function getDebugUpdateFixtureFromEnv() {
  const status = typeof process.env.OMVRA_DEBUG_UPDATE_STATUS === 'string'
    ? process.env.OMVRA_DEBUG_UPDATE_STATUS.trim()
    : '';
  if (!status) return null;

  return {
    status,
    version: process.env.OMVRA_DEBUG_UPDATE_VERSION,
    releaseName: process.env.OMVRA_DEBUG_UPDATE_NAME,
    releaseNotes: process.env.OMVRA_DEBUG_UPDATE_NOTES,
    releaseDate: process.env.OMVRA_DEBUG_UPDATE_DATE,
    channel: process.env.OMVRA_DEBUG_UPDATE_CHANNEL,
    progressPercent: process.env.OMVRA_DEBUG_UPDATE_PROGRESS,
    requiresBackup: process.env.OMVRA_DEBUG_UPDATE_REQUIRES_BACKUP === '1',
    error: process.env.OMVRA_DEBUG_UPDATE_ERROR,
    lastCheckedAt: process.env.OMVRA_DEBUG_UPDATE_LAST_CHECKED_AT,
  };
}

function getAppBundlePath() {
  const marker = '.app/Contents/MacOS/';
  const executablePath = typeof process.execPath === 'string' ? process.execPath : '';
  const markerIndex = executablePath.indexOf(marker);
  return markerIndex === -1 ? null : executablePath.slice(0, markerIndex + 4);
}

function readCurrentMacCodeSignature() {
  if (process.platform !== 'darwin' || !app.isPackaged) {
    return {
      status: 'unchecked',
      signature: null,
      teamIdentifier: null,
      details: null,
    };
  }

  const appBundlePath = getAppBundlePath();
  if (!appBundlePath) {
    return {
      status: 'unknown',
      signature: null,
      teamIdentifier: null,
      details: 'Could not resolve the installed Omvra app bundle.',
    };
  }

  const result = spawnSync('codesign', ['-dv', '--verbose=4', appBundlePath], { encoding: 'utf8' });
  const output = [result.stdout, result.stderr].filter(Boolean).join('\n');
  if (result.status !== 0) {
    return {
      status: 'unknown',
      signature: null,
      teamIdentifier: null,
      details: output || 'codesign inspection failed.',
    };
  }

  let signature = null;
  let teamIdentifier = null;
  for (const rawLine of output.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (line.startsWith('Signature=')) {
      signature = line.slice('Signature='.length).trim();
      continue;
    }
    if (line.startsWith('TeamIdentifier=')) {
      teamIdentifier = line.slice('TeamIdentifier='.length).trim();
    }
  }

  const isAdhoc = !signature || signature === 'adhoc' || !teamIdentifier || teamIdentifier === 'not set';
  return {
    status: isAdhoc ? 'adhoc' : 'signed',
    signature,
    teamIdentifier,
    details: null,
  };
}

function createWindow() {
  applyAppearance(nativeTheme, store.get(PREFERENCES_KEY));
  const win = new BrowserWindow({
    width: 1200,
    height: 800,
    backgroundColor: getWindowBackground(nativeTheme),
    // An installed Mac or Windows app has its own icon, so only the others ship this file.
    ...(!app.isPackaged || process.platform === 'linux' ? { icon: path.join(__dirname, 'assets', 'icon.png') } : {}),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      nodeIntegration: false,
      contextIsolation: true,
    },
  });

  // During development the Dock would show Electron's icon.
  if (process.platform === 'darwin' && !app.isPackaged) {
    const dockIconCandidates = [path.join(__dirname, 'assets', 'app.icns'), path.join(__dirname, 'assets', 'icon.icns')];
    try {
      for (const dockIcon of dockIconCandidates) {
        if (fs.existsSync(dockIcon) && app.dock) {
          app.dock.setIcon(dockIcon);
          break;
        }
      }
    } catch (err) {
      // ignore errors setting dock icon
    }
  }

  const loadDev = async () => {
    const devUrl = 'http://localhost:5173';
    try {
      await win.loadURL(devUrl);
      win.webContents.openDevTools({ mode: 'detach' });
    } catch (e) {
      console.error('Failed to load dev server at', devUrl, e);
      // fallback to packaged index if available
      const prodIndex = path.join(__dirname, '../dist/index.html');
      try {
        if (fs.existsSync(prodIndex)) {
          await win.loadFile(prodIndex);
        } else {
          dialog.showErrorBox('App load error', `Could not load dev server (${devUrl}) and no packaged index found at ${prodIndex}`);
        }
      } catch (err) {
        dialog.showErrorBox('App load error', `Failed to load app: ${err?.message || err}`);
      }
    }
  };

  // Add error listeners to help diagnose load failures in packaged apps
  win.webContents.on('did-fail-load', (event, errorCode, errorDescription, validatedURL, isMainFrame) => {
    console.error('WebContents failed to load', { errorCode, errorDescription, validatedURL, isMainFrame });
    try { dialog.showErrorBox('Load Error', `Failed to load ${validatedURL}: ${errorDescription} (${errorCode})`); } catch (e) {}
  });

  win.webContents.on('did-finish-load', () => {
    console.log('WebContents finished load:', win.webContents.getURL());

    // Probe the renderer for DOM content to help diagnose empty UI
    try {
      win.webContents.executeJavaScript(`(async function(){
        await new Promise(r => setTimeout(r, 500));
        const root = document.getElementById('root');
        const bodyText = document.body ? document.body.innerText.slice(0,400) : null;
        const scripts = Array.from(document.querySelectorAll('script')).map(s => s.src || s.innerHTML.slice(0,80));
        return { exists: !!root, html: root ? root.innerHTML.slice(0,200) : null, bodyText, scripts };
      })()`)
      .then((res) => {
        console.log('Renderer probe:', res);
      }).catch(err => console.error('Renderer probe failed', err));
    } catch (err) {
      console.error('Renderer probe error', err);
    }
  });

  // Forward renderer console messages to main process stdout for easier debugging
  win.webContents.on('console-message', (event, level, message, line, sourceId) => {
    console.log(`[renderer console][level=${level}] ${message} (line:${line} source:${sourceId})`);
  });

  // Detect render process crashes or terminations
  win.webContents.on('render-process-gone', (event, details) => {
    console.error('Renderer process gone:', details);
    recordRendererFailure({ kind: 'render-process-gone', reason: details?.reason, exitCode: details?.exitCode, signal: details?.signal, killed: details?.killed });
    try { dialog.showErrorBox('Renderer error', `Renderer process terminated: ${details.reason}`); } catch (e) {}
  });

  win.webContents.on('crashed', (event) => {
    console.error('Renderer crashed');
    recordRendererFailure({ kind: 'crashed' });
    try { dialog.showErrorBox('Renderer crashed', 'The renderer process crashed.'); } catch (e) {}
  });

  // The page refuses to close while it holds changes it could not save.
  win.webContents.on('will-prevent-unload', event => {
    if (discardUnsavedChanges || confirmDiscardUnsavedChanges(win, isQuitting ? 'Try again' : 'Keep open')) {
      event.preventDefault();
    } else if (isQuitting) {
      setImmediate(() => app.quit());
    }
  });

  win.webContents.on('unresponsive', () => recordRendererFailure({ kind: 'unresponsive' }));
  win.webContents.on('responsive', () => console.log('[renderer] responsive again'));

  const loadProd = async () => {
    const prodIndex = path.join(__dirname, '../dist/index.html');
    try {
      if (fs.existsSync(prodIndex)) {
        await win.loadFile(prodIndex);
      } else {
        dialog.showErrorBox('Missing app files', `Packaged index not found at ${prodIndex}. Ensure the build artifacts are included in the app bundle.`);
      }
    } catch (err) {
      console.error('Failed to load packaged index', err);
      dialog.showErrorBox('App load error', `Failed to load packaged app: ${err?.message || err}`);
    }
  };

  if (isDev) {
    loadDev();
  } else {
    loadProd();
  }

  // Optionally open devtools in packaged app for debugging when OMVRA_DEBUG_RENDERER=1
  try {
    if (!isDev && process.env.OMVRA_DEBUG_RENDERER === '1') {
      win.webContents.openDevTools({ mode: 'detach' });
    }
  } catch (e) {}

}

app.whenReady().then(async () => {
  const { startAutoArchiveService } = await import('./services/auto-archive-service.mjs');
  const stopAutoArchive = startAutoArchiveService(store, async () => new Set(
    ((await listAgentRuntimeSessions(store, { limit: 100, activeOnly:true, includeEvents:false }))?.bindings || [])
      .filter(binding => ['queued', 'starting', 'active', 'waiting-input', 'cancelling'].includes(binding.turn?.state))
      .map(binding => binding.scope?.taskId).filter(Boolean)
  ));
  app.once('will-quit', stopAutoArchive);
  // Bind MCP endpoint to localhost only; no external interface exposure.
  store.onDidChangeKeys(change => {
    const hintedRendererKeys = new Set(pendingRendererStoreMutationKeys);
    pendingRendererStoreMutationKeys.clear();
    // The database knows exactly what it changed. Only the JSON file needs the interface's hint.
    const changedKeys = !store.databasePath && hintedRendererKeys.size > 0
      ? hintedRendererKeys
      : change.changedKeys;
    // Work from another computer was already noted there.
    if (changedKeys.has(TASKS_KEY) && !workspaceSync.isApplying()) {
      try {
        captureMeaningfulTaskCheckpoints(store, {
          previousTasks: change.readPrevious(TASKS_KEY),
          nextTasks: change.read(TASKS_KEY),
          appendTaskContextEntry,
        });
      } catch (error) {
        console.error('[task-context] checkpoint capture failed:', error?.message || error);
      }
    }
    // leafPathsOf is used only to decide runtimeOnlyChange: broadcasting
    // wants the full ancestor-inclusive set (so a canonical key like
    // 'omvra.preferences.v1' is present even when only one field inside it
    // changed) and lets each renderer listener's own exact-match filter pick
    // out what it cares about; runtimeOnlyChange instead wants the most
    // specific changed paths so an unrelated ancestor like bare 'omvra'
    // doesn't make every actual change look ineligible for suppression.
    const leafChangedKeys = leafPathsOf(changedKeys);
    const runtimeOnlyChange = leafChangedKeys.length > 0
      && leafChangedKeys.every(key => AGENT_RUNTIME_STORE_KEYS.has(key));
    if (!runtimeOnlyChange) broadcastStoreDidChange([...changedKeys]);
    if (changedKeys.has(PREFERENCES_KEY)) syncUpdateChannelFromStore();
  });
  ipcMain.on(RENDERER_DIAGNOSTIC_CHANNEL, (_event, details) => recordRendererFailure({ kind: 'renderer-unhandled-error', ...details }));
  updateController = createUpdateController({
    app,
    updater: autoUpdater,
    onStateChange: broadcastUpdateState,
    debugUpdateFixture: getDebugUpdateFixtureFromEnv(),
    unsupportedReason: normalizeUnsupportedReason(app.isPackaged && !autoUpdater ? 'updater-unavailable' : 'unpackaged'),
    unsupportedDetails: app.isPackaged && !autoUpdater ? autoUpdaterLoadError : null,
  });
  syncUpdateChannelFromStore();
  restartMcpServer();
  startGoalScheduleRuntime();
  startAgentRuntimeReconciliation();
  createWindow();
  workspaceSync.start();
  // Leaving Omvra may mean moving to another computer. The short wait lets a field save what was typed in it.
  app.on('browser-window-blur', () => {
    setTimeout(() => { if (!isQuitting && !BrowserWindow.getFocusedWindow()) void workspaceSync.sync(); }, 500);
  });
  powerMonitor.on('suspend', () => { void workspaceSync.publishNow(); });
  powerMonitor.on('resume', () => { void workspaceSync.sync(); });
  if (updateController && app.isPackaged) {
    void updateController.checkForUpdates();
  }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

app.on('activate', () => {
  if (!app.isReady()) {
    console.warn('[app] activate ignored until Electron is ready');
    return;
  }
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});

let isQuitting = false;
let discardUnsavedChanges = false;
function confirmDiscardUnsavedChanges(window, keepLabel) {
  const options = {
    type: 'warning',
    buttons: [keepLabel, 'Close without saving'],
    defaultId: 0,
    cancelId: 0,
    message: 'Some changes are not saved',
    detail: 'Omvra could not save your latest changes. If you close now, they will be lost.',
  };
  return (window ? dialog.showMessageBoxSync(window, options) : dialog.showMessageBoxSync(options)) === 1;
}

let runtimeShutdown = null;
let runtimeShutdownComplete = false;
app.on('before-quit', event => {
  // Ask before shutting services down, while staying open is still possible.
  if (!isQuitting && store.getLastSaveError() && BrowserWindow.getAllWindows().length > 0) {
    if (!confirmDiscardUnsavedChanges(BrowserWindow.getAllWindows()[0], 'Keep open')) {
      event.preventDefault();
      return;
    }
    discardUnsavedChanges = true;
  }
  isQuitting = true;
  if (goalScheduleTimer) {
    clearInterval(goalScheduleTimer);
    goalScheduleTimer = null;
  }
  if (agentRuntimeReconciliationTimer) {
    clearInterval(agentRuntimeReconciliationTimer);
    agentRuntimeReconciliationTimer = null;
  }
  if(!runtimeShutdownComplete) {
    event.preventDefault();
    if(!runtimeShutdown) runtimeShutdown = (async()=>{
      runtimeNotifications.dispose();
      runtimeDelivery.dispose();
      runtimeModalBySender.clear();
      try { await agentRuntimeSessionRunner.dispose(); } catch(error) { console.error('[agent-work] Shutdown recovery required:', error.code || 'AGENT_WORK_STORAGE_FAILED'); }
      try { const owner = await agentWorkReady; await owner.close(); } catch(error) { console.error('[agent-work] Close failed:', error.code || 'AGENT_WORK_STORAGE_FAILED'); }
      runtimeShutdownComplete = true; app.quit();
    })();
    return;
  }
  if (mcpHttpServer) {
    mcpHttpServer.close();
    mcpHttpServer = null;
  }
  if (updateController) {
    updateController.dispose();
    updateController = null;
  }
});

registerAgentWorkIpcHandlers({ipcMain,ready:agentWorkReady});
registerStoreIpcHandlers({
  ipcMain,
  store,
  agentWorkManaged: true,
  preferencesKey: PREFERENCES_KEY,
  onStoreMutation: (keys) => keys.forEach(key => pendingRendererStoreMutationKeys.add(key)),
  onStoreMutationSettled: () => pendingRendererStoreMutationKeys.clear(),
  onPreferencesSet: (value) => {
    applyAppearance(nativeTheme, value);
    if (!value?.goalAuditArchiveDirectory) return;
    archiveMcpAuditEntries(store, store.get('omvra.mcp.audit.v1'));
    createGoalLifecycleService({
      store,
      skillsRoot: getBundledSkillsRoot({ isPackaged: app.isPackaged, appPath: app.getAppPath(), resourcesPath: process.resourcesPath }),
      userDataPath: app.getPath('userData'),
    });
  },
});

registerPerformanceIpcHandlers({
  ipcMain,
  performanceLog,
});

registerTaskContextIpcHandlers({
  ipcMain,
  store,
  listTaskContextEntries,
  getTaskContextEntry,
  appendTaskContextEntry,
});

registerGoalIpcHandlers({
  ipcMain,
  goalRuntime,
  recordPolicyImpact: (payload) => recordGoalPolicyChangeImpact(store, payload),
  createLifecycle: () => createGoalLifecycleService({
    store,
    skillsRoot: getBundledSkillsRoot({ isPackaged: app.isPackaged, appPath: app.getAppPath(), resourcesPath: process.resourcesPath }),
    userDataPath: app.getPath('userData'),
    onRuntimeChange: goalRuntime.emit,
  }),
  updateGoal: (payload) => updateGoal(store, {
    goalId: payload.goalId,
    title: payload.title,
    elements: payload.elements,
    inputs: payload.inputs,
    capabilities: payload.capabilities,
    projectBindings: payload.projectBindings,
    overseerAgentId: payload.overseerAgentId,
    expectedRevision: payload.expectedRevision,
    idempotencyKey: payload.idempotencyKey,
    actor: 'renderer',
    emitRuntimeChange: goalRuntime.emit,
  }),
  updateGoalArtifacts: (payload) => updateGoalArtifactReferences(store, {
    goalId: payload.goalId,
    elementId: payload.elementId,
    artifactReferences: payload.artifactReferences,
    expectedRevision: payload.expectedRevision,
    actor: 'renderer',
    emitRuntimeChange: goalRuntime.emit,
  }),
  createCommandId: () => `renderer-reset-${randomUUID()}`,
});

registerUpdateIpcHandlers({
  ipcMain,
  app,
  getUpdateController: () => updateController,
  setStoredUpdateChannel,
});

registerDocumentIpcHandlers({ ipcMain, BrowserWindow, dialog, fs, shell });
const workspaceFolder = createWorkspaceFolderService({ store, dataFolder: app.getPath('userData') });
async function isAgentSessionActive() {
  const sessions = await listAgentRuntimeSessions(store, { limit: 100, activeOnly: true, includeEvents: false });
  return (sessions?.bindings || []).some(binding => ['queued', 'starting', 'active', 'waiting-input', 'cancelling'].includes(binding.turn?.state));
}
const workspaceSync = createWorkspaceSyncService({
  store,
  carrier: workspaceFolder.carrier,
  isAgentRunning: isAgentSessionActive,
  isEditing: createEditingQuestion({ ipcMain, listWindows: () => BrowserWindow.getAllWindows() }),
  uploadStatus: createUploadStatus({ helper: findHelper({ isPackaged: app.isPackaged, resourcesPath: process.resourcesPath, appPath: app.getAppPath() }) }),
  onChange: () => {
    for (const window of BrowserWindow.getAllWindows()) if (!window.isDestroyed()) window.webContents.send('workspace-folder/changed');
  },
});
// Every window has closed and saved by now, so the copy holds the last edit.
let sentLastCopy = false;
app.on('will-quit', event => {
  if (sentLastCopy) return;
  event.preventDefault();
  void workspaceSync.publishNow().catch(() => {}).finally(() => { workspaceSync.stop(); sentLastCopy = true; app.quit(); });
});
registerWorkspaceFolderIpcHandlers({ ipcMain, dialog, folder: workspaceFolder, sync: workspaceSync, shell });
registerAttachmentIpcHandlers({ ipcMain, dialog, fs, shell, attachments: workspaceFolder });
// Sends attachments that were added while the folder was away.
workspaceFolder.status().catch(error => console.warn('[workspace-folder] The linked folder could not be checked:', error?.code || 'STATUS_FAILED'));
registerSkillIpcHandlers({
  ipcMain,
  dialog,
  discard: file => shell.trashItem(file),
  getOptions: () => {
    const preferences = store.get('omvra.preferences.v1') || {};
    return {
      skillsRoot: getBundledSkillsRoot({ isPackaged: app.isPackaged, appPath: app.getAppPath(), resourcesPath: process.resourcesPath }),
      skillRoots: preferences.skillRoots,
      userDataPath: app.getPath('userData'),
      documentsPath: app.getPath('documents'),
      homePath: app.getPath('home'),
    };
  },
  resolveGoalSkills: (goalId, requirements) => resolveGoalSkills(store, readGoalRecords(store).find(goal => goal.id === goalId), {
    requirements,
    skillsRoot: getBundledSkillsRoot({ isPackaged: app.isPackaged, appPath: app.getAppPath(), resourcesPath: process.resourcesPath }),
    userDataPath: app.getPath('userData'),
  }),
});
registerExternalLinkIpcHandlers({ ipcMain, shell });
registerAgentRuntimeIpcHandlers({
  ipcMain,
  store,
  shell,
  appendAgentRuntimeEvent: (payload) => appendAgentRuntimeEvent(store, payload),
  appendAgentRuntimeOutcome: (payload) => appendAgentRuntimeOutcome(store, payload),
  confirmAgentExecutionStart: (payload) => confirmAgentExecutionStart(store, payload),
  createAgentRuntimeSessionBinding: (payload) => createAgentRuntimeSessionBinding(store, payload),
  evaluateAgentRuntimeGovernance: (payload) => evaluateAgentRuntimeGovernance(store, payload),
  readAgentWorkHistory: () => readAgentWorkHistory(store),
  listAgentRuntimeSessions: (payload) => listAgentRuntimeSessions(store, payload),
  prepareAgentExecution: (payload) => prepareAgentExecution(store, payload),
  recoverOrphanedTaskExecution: (payload) => recoverOrphanedTaskExecution(store, payload),
  resolveTaskWorkspace: (taskId) => {
    const context = resolveTaskExecutionContext(store, taskId);
    return context.workspaceResolution?.repositoryFolder ? { repositoryFolder: context.workspaceResolution.repositoryFolder } : null;
  },
  resetAgentRuntimeTaskCache: async (taskId) => {
    const { bindings = [] } = await listAgentRuntimeSessions(store, { taskId, limit: 100, includeEvents: false });
    for (const binding of bindings) {
      if (!['closed', 'failed'].includes(binding.state)) {
        const closed = await agentRuntimeSessionRunner.close(binding.id);
        if (!closed?.ok) return closed;
      }
    }
    return resetAgentRuntimeTaskCache(store, taskId);
  },
  prepareAgentRuntimeSessionArchive: (bindingId) => prepareAgentRuntimeSessionArchive(store, bindingId),
  updateAgentRuntimeSessionBinding: (payload) => updateAgentRuntimeSessionBinding(store, payload),
  startAgentRuntimeSession: (payload) => agentRuntimeSessionRunner.start(payload),
  startGoalAgentRuntimeSession: (payload) => agentRuntimeSessionRunner.startGoalNode(payload),
  invokeAgentRuntimeSession: (bindingId, method, text) => agentRuntimeSessionRunner.invoke(bindingId, method, text),
  respondAgentRuntimeSession: (bindingId, requestId, result, error) => agentRuntimeSessionRunner.respond(bindingId, requestId, result, error),
  setNotificationVisibility: (sender, taskId) => {
    if (!runtimeModalBySender.has(sender.id)) sender.once('destroyed', () => { runtimeModalBySender.delete(sender.id); runtimeNotifications.visibilityChanged(); });
    runtimeModalBySender.set(sender.id, taskId);
    runtimeNotifications.visibilityChanged();
    return {ok:true};
  },
  delivery: runtimeDeliveryIpc,
  listAgentRuntimeSessionRequests: (bindingId) => agentRuntimeSessionRunner.listRequests(bindingId),
  closeAgentRuntimeSession: (bindingId) => agentRuntimeSessionRunner.close(bindingId),
  continueAgentRuntimeTaskSession: (bindingId) => agentRuntimeSessionRunner.continueTask(bindingId),
  resumeAgentRuntimeSession: (bindingId, payload) => agentRuntimeSessionRunner.resume(bindingId, payload),
  resolveManagedWorkspace: (taskId) => {
    if (typeof taskId !== 'string' || !/^[A-Za-z0-9._-]{1,128}$/.test(taskId)) {
      throw new Error('A valid task ID is required for a managed workspace.');
    }
    const workspacePath = path.join(app.getPath('userData'), 'agent-workspaces', taskId);
    fs.mkdirSync(workspacePath, { recursive: true, mode: 0o700 });
    return { workspacePath, source: 'scratch-workspace' };
  },
  logger: console,
});
registerRuntimeIpcHandlers({
  ipcMain,
  getAppRuntimeInfo: () => ({
    name: app.getName(),
    version: app.getVersion(),
    isPackaged: app.isPackaged,
    electronVersion: process.versions.electron || 'unknown',
    chromeVersion: process.versions.chrome || 'unknown',
    nodeVersion: process.versions.node || 'unknown',
    codeSignature: readCurrentMacCodeSignature(),
  }),
  restartMcpServer,
  waitForMcpServer: () => waitForMcpHttpServerReady(mcpHttpServer),
  isMcpServerRunning: () => Boolean(mcpHttpServer),
  getMcpListenerStatus: () => buildMcpListenerStatus(store, mcpRuntimeState),
  findFreeMcpPort: () => { const { host, port } = getMcpServerConfig(store); return findFreePort(host, port); },
});

registerMcpIpcHandlers({
  ipcMain,
  store,
  getListenerStatus: () => mcpRuntimeState,
  connections: mcpConnections,
  isAgentSessionActive,
  getLocalCommand: () => buildLocalCommand({ executable: process.execPath, appPath: app.getAppPath(), dataFolder: userDataPath, storeName }),
});
