// Asset module declarations for Vite
declare module '*.svg' {
  const content: string;
  export default content;
}

declare module '*.png' {
  const content: string;
  export default content;
}

declare module '*.jpg' {
  const content: string;
  export default content;
}

declare module '*.jpeg' {
  const content: string;
  export default content;
}

declare module '*.gif' {
  const content: string;
  export default content;
}

export {};

declare global {
  interface McpBridgeError {
    code: string;
    message: string;
  }

  interface McpCapabilities {
    enabled: boolean;
    readOnly: boolean;
    protocolVersion?: string;
    serverInfo?: {
      name: string;
      version: string;
    };
    capabilityProfile?: 'read_only' | 'task_write' | 'admin';
    capabilityProfiles?: Array<'read_only' | 'task_write' | 'admin'>;
    transportModes?: Array<'http' | 'stdio'>;
    capabilities: {
      workspaceSnapshot: boolean;
      resourcesRead?: boolean;
      writeTools?: boolean;
      initialize?: boolean;
    };
    writeBoundary?: {
      enforced: boolean;
      writeToolsEnabled: boolean;
      exposedWriteTools: string[];
    };
  }

  interface McpWorkspaceSnapshot {
    schemaVersion: string;
    generatedAt: string;
    readOnly: boolean;
    workspace: {
      tasks: any[];
      people: any[];
      projects: any[];
      swimlanes: any[];
      statusColumns: any[];
    };
    meta: {
      source: string;
      mcpAgentAccessEnabled: boolean;
      counts: {
        tasks: number;
        people: number;
        projects: number;
        statusColumns: number;
      };
    };
  }

  interface McpBridgeResult<T> {
    ok: boolean;
    data?: T;
    error?: McpBridgeError;
  }

  interface McpTokenStatus {
    configured: boolean;
    status: 'none' | 'active' | 'expired' | 'invalid-issued-at';
    expired: boolean;
    issuedAt: string | null;
    expiresAt: string | null;
    remainingMinutes: number | null;
    ttlMinutes: number;
  }

  type McpAppKind = 'claude' | 'codex' | 'other';

  interface McpConnectedApp { id: string; name: string; kind: McpAppKind; version: string | null; port: number; connectedAt: string; lastUsedAt: string }

  interface McpConnections {
    apps: McpConnectedApp[];
    /** The last connection Omvra turned down since it was opened. */
    refusal: { id: string; name: string; kind: McpAppKind; reason: 'unauthorized' | 'token_expired' | 'access_disabled'; at: string } | null;
    agentSessionActive: boolean;
    /** Null where this computer has no lasting command. */
    localCommand: string | null;
  }

  interface McpListenerStatus {
    enabled: boolean;
    status: 'disabled' | 'starting' | 'running' | 'stopped' | 'error';
    listening: boolean;
    host: string;
    port: number;
    path: string;
    expectedAddress: string;
    boundAddress: string | null;
    boundUrl: string | null;
    errorCode?: string | null;
    capabilityProfile: 'read_only' | 'task_write' | 'admin';
    authMode: 'none' | 'token';
    token: McpTokenStatus;
    error: string | null;
    lastStartedAt: string | null;
    lastStoppedAt: string | null;
    lastUpdatedAt: string | null;
    restartRequired: boolean;
  }

  interface McpAuditEntry {
    auditId: string;
    timestamp: string;
    type?: string;
    outcome?: string;
    reason?: string;
    toolName?: string;
    taskId?: string;
    nextRevision?: number;
    targetStatusId?: string;
    targetStatusTitle?: string;
    assigneeId?: string;
    assigneeName?: string;
    method?: string;
    origin?: string;
    transport?: string;
    userAgent?: string;
    clientName?: string;
    clientVersion?: string;
    remoteAddress?: string;
    capabilityProfile?: string;
    durationMs?: number;
    failureClass?: string | null;
    [key: string]: unknown;
  }

  interface McpAuditMetricSummary {
    count: number;
    successCount: number;
    failureCount: number;
    deniedCount: number;
    successRate: number | null;
    failureRate: number | null;
    deniedRate: number | null;
    duration: {
      sampleSize: number;
      medianMs: number | null;
      p95Ms: number | null;
    };
    logicalCalls: {
      sampleSize: number;
      total: number | null;
      median: number | null;
    };
  }

  interface McpAuditDimensionGroup extends McpAuditMetricSummary {
    key: string;
  }

  interface McpAuditSummary {
    schemaVersion: 1;
    generatedAt: string;
    sampleSize: number;
    filters: Record<string, string>;
    overall: McpAuditMetricSummary;
    by: Record<string, McpAuditDimensionGroup[]>;
  }

  interface AppUpdateInfo {
    version: string;
    releaseDate: string | null;
    releaseName: string | null;
    releaseNotes: string | null;
    isPrerelease: boolean;
  }

  interface AppUpdateState {
    supported: boolean;
    packaged: boolean;
    channel: 'stable' | 'rc';
    status: 'idle' | 'unsupported' | 'checking' | 'available' | 'not-available' | 'downloading' | 'downloaded' | 'error';
    unsupportedReason: 'unpackaged' | 'updater-unavailable';
    unsupportedDetails: string | null;
    update: AppUpdateInfo | null;
    progressPercent: number | null;
    error: string | null;
    requiresBackup: boolean;
    lastCheckedAt: string | null;
  }

  interface WorkspaceFolderStatus {
    enabled: boolean;
    /** `not-linked`, `linked`, or the reason the linked folder cannot be used now. */
    state: string;
    message: string;
    workspaceId?: string;
    path?: string;
    name?: string;
    linkedAt?: string;
    loadPending?: boolean;
    waitingAttachments?: number;
    sync?: WorkspaceSyncStatus;
  }
  interface WorkspaceSyncStatus {
    /** `not-linked`, `saving`, `saved`, `uploaded`, `waiting`, `ready`, `newer`, `full`, `read-only`, `failed`, or why the folder cannot be used. */
    state: string;
    /** Why newer work is not loaded yet. */
    hold?: 'agent' | 'editing' | 'unsaved' | null;
    upload?: 'unknown' | 'not-synced' | 'uploading' | 'uploaded';
    /** True only when the system said the last copy and its files are uploaded. */
    safeToSwitch?: boolean;
    /** This computer's own name, as the folder knows it. */
    computer?: string;
    loadPending?: boolean;
    lastSavedAt?: string | null;
    lastLoaded?: { createdAt: string; computer: string; at: string } | null;
    /** Texts changed on two computers that wait for an answer. */
    choices: number;
    damagedCopies?: number;
    unknownFiles?: number;
    schedules?: { here: boolean; computer: string | null };
    checkedAt?: string | null;
  }
  interface WorkspaceTextChoice {
    id: string;
    /** The list the text is in, such as `tasks`. */
    kind: string;
    recordId: string;
    title: string;
    field: string;
    versions: [{ text: string; computer: string }, { text: string; computer: string }];
    /** The text in use now. Null when its record is gone. */
    current: string | null;
    createdAt: string;
  }
  interface WorkspaceFolderCheck { state: string; usable: boolean; path: string; name: string; message: string; workspaceId?: string; preview?: WorkspaceFolderPreview }
  interface WorkspaceCounts { tasks: number; projects: number; milestones: number }
  interface WorkspaceFolderPreview {
    here: WorkspaceCounts;
    /** Null when the folder holds no copy yet. Counts are null while the copy is still downloading. */
    folder: { savedAt: string; computer: string | null; counts: WorkspaceCounts | null } | null;
  }
  interface WorkspaceFolderResult {
    ok: boolean;
    code?: string;
    message?: string;
    /** With CONFIRM_REPLACE: send it back to confirm. */
    workspaceId?: string;
    /** With ATTACHMENTS_LEFT: files that are only in the folder. */
    count?: number;
    backupPath?: string | null;
    status?: WorkspaceFolderStatus;
  }

  interface Window {
    electron: {
      storeGet: (key: string) => Promise<any>;
      storeGetMany: (keys: string[]) => Promise<Record<string, any>>;
      storeSet: (key: string, value: any) => Promise<void>;
      storeSetMany: (values: Record<string, any>) => Promise<{ count: number }>;
      storeApplyChanges: (changes: import('./app/store/workspaceChangeTracker').WorkspaceChange[]) => Promise<import('./app/store/workspaceChangeTracker').WorkspaceSaveResult>;
      storeApplyChangesSync: (changes: import('./app/store/workspaceChangeTracker').WorkspaceChange[]) => import('./app/store/workspaceChangeTracker').WorkspaceSaveResult | { ok: false; error: string };
      storeUsage: () => Promise<{ workspaceBytes: number; availableBytes: number | null }>;
      storeDelete: (key: string) => Promise<void>;
      storeExport: () => Promise<Record<string, any>>;
      recordGoalPolicyImpact: (payload: { previousPolicy: any; nextPolicy: any; actor?: string }) => Promise<{ ok: boolean; changed?: boolean; impacts?: any[] }>;
      goals: {
        getRuntime: (goalId: string) => Promise<any>;
        resetExecution: (payload: { goalId: string }) => Promise<{ ok: boolean; reset?: boolean; execution?: any; abandonedExecutionId?: string | null; error?: string; message?: string }>;
        update: (payload: { goalId: string; title?: string; elements?: any[]; overseerAgentId?: string; expectedRevision: number }) => Promise<{ ok: boolean; goal?: any; revision?: number; error?: string; currentRevision?: number; message?: string }>;
        updateArtifacts: (payload: { goalId: string; elementId: string; artifactReferences: any[]; expectedRevision: number; idempotencyKey: string }) => Promise<{ ok: boolean; goal?: any; revision?: number; error?: string; currentRevision?: number; message?: string; idempotent?: boolean }>;
        onRuntimeChanged: (listener: (payload: { eventId: string; scope: 'graph' | 'execution' | 'policy' | 'conflict' | 'reconciliation' | 'schedule'; goalId: string; revision: number; actor: string; changeType: string; occurredAt: string; errorCode?: string; details?: Record<string, unknown> }) => void) => () => void;
      };
      onStoreChanged: (listener: (payload: { updatedAt: string; keys?: string[] }) => void) => () => void;
      app: {
        getRuntimeInfo: () => Promise<{
          name: string;
          version: string;
          isPackaged: boolean;
          electronVersion: string;
          chromeVersion: string;
          nodeVersion: string;
          codeSignature?: {
            status: 'unchecked' | 'unknown' | 'adhoc' | 'signed';
            signature: string | null;
            teamIdentifier: string | null;
            details: string | null;
          };
        }>;
      };
      performance: {
        record: (event: {
          occurredAt?: string;
          category: string;
          operation: string;
          correlationId?: string | null;
          durationMs?: number | null;
          detail?: string | null;
        }) => Promise<{ ok: boolean; disabled?: boolean; path?: string }>;
        recordBatch: (events: Array<{
          occurredAt?: string;
          category: string;
          operation: string;
          correlationId?: string | null;
          durationMs?: number | null;
          detail?: string | null;
        }>) => Promise<{ ok: boolean; disabled?: boolean; path?: string }>;
        openLogsFolder: () => Promise<{ ok: boolean; error?: string }>;
        clearLogs: () => Promise<{ ok: boolean; error?: string }>;
      };
      updates: {
        getState: () => Promise<AppUpdateState>;
        check: () => Promise<AppUpdateState>;
        download: () => Promise<AppUpdateState>;
        install: () => Promise<{ success: boolean; error?: string | null }>;
        dismiss: () => Promise<AppUpdateState>;
        setChannel: (channel: 'stable' | 'rc') => Promise<Pick<AppUpdateState, 'channel'> | AppUpdateState>;
        onStateChanged: (listener: (payload: AppUpdateState) => void) => () => void;
      };
      attachments: {
        pick: () => Promise<string[]>;
        verify: (path: string) => Promise<{ exists: boolean; size?: number; mtime?: number; readable?: boolean; error?: string }>;
        /** Copies a file into the workspace. `linked` means the person chose to keep it where it is. */
        embed: (path: string) => Promise<{ success: true; path: string; size: number } | { success: false; linked?: boolean; canceled?: boolean; error?: string }>;
        reveal: (path: string) => Promise<{ success: boolean; error?: string }>;
      };
      workspaceFolder: {
        getStatus: () => Promise<WorkspaceFolderStatus>;
        choose: () => Promise<WorkspaceFolderCheck | null>;
        link: (payload: { path: string; replaceWorkspaceId?: string }) => Promise<WorkspaceFolderResult>;
        unlink: (payload?: { leaveAttachments?: boolean }) => Promise<WorkspaceFolderResult>;
        openFolder: () => Promise<{ ok: boolean }>;
        checkNow: () => Promise<WorkspaceFolderStatus>;
        getChoices: () => Promise<WorkspaceTextChoice[]>;
        chooseVersion: (payload: { id: string; version: 0 | 1 | null }) => Promise<{ ok: boolean; code?: string; message?: string; remaining?: number }>;
        runSchedulesHere: () => Promise<WorkspaceSyncStatus>;
        onChanged: (listener: () => void) => () => void;
        onAskEditing: (isEditing: () => boolean) => () => void;
      };
      goalAudit: {
        pickDirectory: () => Promise<string | null>;
      };
      skills: {
        pickDirectory: () => Promise<string | null>;
        catalog: () => Promise<import('./app/utils/skillPicker').SkillCatalog>;
        pickFiles: (kind: 'files' | 'folders') => Promise<string[]>;
        pathOf: (file: File) => string;
        inspectFiles: (paths: string[]) => Promise<import('./app/utils/skillPicker').DroppedSkill[]>;
        importFiles: (items: Array<{ path: string; replace: boolean }>) => Promise<{ ok: true; root: string; saved: string[] } | { ok: false; message: string }>;
        /** Whether one window can pick both files and folders. */
        picksFoldersWithFiles: boolean;
        describe: (instructions: string) => Promise<{ known: string[]; named: string[] }>;
        inspectRoots: (skillRoots: import('./app/utils/skillRoots').SkillRoot[]) => Promise<import('./app/utils/skillRoots').SkillRootReport[]>;
        resolveForGoal: (payload: { goalId: string; requirements: import('./app/utils/skillRoots').GoalSkillRequirement[] }) => Promise<import('./app/utils/skillRoots').SkillResolution[]>;
      };
      openExternal: (url: string) => Promise<{ success: boolean; error?: string }>;
      agentWork: import('../electron/services/agent-work-maintenance.cjs').AgentWorkApi;
      agentRuntime: {
        getState: () => Promise<{ ok: boolean; value?: AgentRuntimeState; error?: string }>;
        saveProfile: (profile: AgentRuntimeProfile) => Promise<{ ok: boolean; value?: AgentRuntimeProfile; error?: string }>;
        deleteProfile: (profileId: string) => Promise<{ ok: boolean; value?: boolean; error?: string }>;
        saveDefaults: (defaults: AgentRuntimeDefaults) => Promise<{ ok: boolean; value?: AgentRuntimeDefaults; error?: string }>;
        resolve: (payload: AgentRuntimeResolutionInput) => Promise<{ ok: boolean; value?: AgentRuntimeResolution; error?: string }>;
        resolveTaskWorkspace: (taskId: string) => Promise<{ ok: boolean; value?: { repositoryFolder: string } | null; error?: string }>;
        resolveManagedWorkspace: (taskId: string) => Promise<{ ok: boolean; value?: { workspacePath: string; source: 'scratch-workspace' }; error?: string }>;
        prepareExecution: (payload: Record<string, unknown>) => Promise<any>;
        confirmStart: (payload: Record<string, unknown>) => Promise<any>;
        setup: {
          findApps: () => Promise<{ ok: boolean; value?: AgentSetupApp[]; error?: string }>;
          /** Saves nothing. `location` only looks at the files. */
          check: (payload: { profile: AgentRuntimeProfile; workspacePath: string; stage?: 'location' | 'connection' }) => Promise<{ ok: boolean; value?: AgentSetupResult; error?: string }>;
          save: (payload: { profile: AgentRuntimeProfile; workspacePath: string; saveFolder?: boolean }) => Promise<{ ok: boolean; value?: { saved: boolean; profile?: AgentRuntimeProfile; result: AgentSetupResult }; error?: string }>;
        };
        testConnection: (payload: AgentRuntimeResolutionInput & { workspacePath: string }) => Promise<AgentRuntimeOperationResult>;
        openExternal: (payload: AgentRuntimeResolutionInput & {
          workspacePath: string;
          taskId: string;
          contextReference: string;
          prompt: string;
        }) => Promise<AgentRuntimeOperationResult>;
        sessions: {
          setNotificationVisibility: (payload: {taskId?: string; visible: boolean}) => Promise<{ok: boolean; error?: string}>;
          list: (payload?: { bindingId?: string; taskId?: string; limit?: number; includeEvents?: boolean; activeOnly?: boolean }) => Promise<any>;
          onEvent: (listener: (payload: { kind: 'event' | 'binding' | 'storage-failure' | 'storage-recovered' | 'notification'; notification?: {notificationId: string; bindingId: string; taskId: string; turnId?: string; requiredVersion: number; category: string; safeSummary: string}; bindingId?: string; error?: string; event?: any; binding?: any }) => void) => () => void;
          subscribeDelivery?: (payload: { bindingId: string; visible: boolean; requestId: number }) => Promise<import('./app/utils/agentRuntimeDelivery.ts').DeliveryResult<{ subscriptionId: string; snapshot: import('./app/utils/agentRuntimeDelivery.ts').DeliverySnapshotEnvelope | null }>>;
          setDeliveryVisibility?: (payload: { subscriptionId: string; visible: boolean; requestId: number }) => Promise<import('./app/utils/agentRuntimeDelivery.ts').DeliveryResult<{ snapshot?: import('./app/utils/agentRuntimeDelivery.ts').DeliverySnapshotEnvelope | null }>>;
          getDeliverySnapshot?: (payload: { subscriptionId: string; requestId: number }) => Promise<import('./app/utils/agentRuntimeDelivery.ts').DeliveryResult<{ snapshot: import('./app/utils/agentRuntimeDelivery.ts').DeliverySnapshotEnvelope | null }>>;
          ackDelivery?: (payload: { subscriptionId: string; version: number }) => Promise<import('./app/utils/agentRuntimeDelivery.ts').DeliveryResult>;
          unsubscribeDelivery?: (payload: { subscriptionId: string }) => Promise<import('./app/utils/agentRuntimeDelivery.ts').DeliveryResult>;
          getDeliveryDiagnostics?: () => Promise<{ ok: boolean; value?: Record<string, unknown>; error?: string }>;
          onDelivery?: (listener: (envelope: import('./app/utils/agentRuntimeDelivery.ts').DeliveryEnvelope) => void) => () => void;
          requests: (bindingId: string) => Promise<Array<{ bindingId: string; turnId?: string; requestId: string | number; method: string; serverName: string; mode: string; message: string; responseKind?: 'elicitation' | 'codex-approval' | 'acp-permission'; fields: Array<{ name: string; type: string; title: string; description: string; required: boolean; defaultValue?: unknown; options?: unknown[] }>; options?: Array<{ optionId: string; name: string; kind: string }> }>>;
          createBinding: (payload: Record<string, unknown>) => Promise<any>;
          updateBinding: (payload: Record<string, unknown>) => Promise<any>;
          appendEvent: (payload: Record<string, unknown>) => Promise<any>;
          evaluateGovernance: (payload: Record<string, unknown>) => Promise<any>;
          workHistory: () => Promise<({ ok: true } & import('./app/domain/figures.ts').WorkHistory) | { ok: false; error?: string }>;
          appendOutcome: (payload: Record<string, unknown>) => Promise<any>;
          prepareArchive: (bindingId: string) => Promise<any>;
          start: (payload: Record<string, unknown>) => Promise<any>;
          startGoalNode: (payload: Record<string, unknown>) => Promise<any>;
          prompt: (payload: { bindingId: string; text: string }) => Promise<any>;
          steer: (payload: { bindingId: string; text: string }) => Promise<any>;
          cancel: (payload: { bindingId: string }) => Promise<any>;
          respond: (payload: { bindingId: string; requestId: string | number; result?: unknown; error?: unknown }) => Promise<any>;
          close: (bindingId: string) => Promise<any>;
          resetTaskCache: (taskId: string) => Promise<any>;
          continueTask: (bindingId: string) => Promise<any>;
          resume: (payload: Record<string, unknown>) => Promise<any>;
        };
      };
      tasks: {
        exportPdf: (payload: {
          html: string;
          defaultFileName?: string;
        }) => Promise<{ success: boolean; canceled?: boolean; filePath?: string; error?: string }>;
      };
      taskContext: {
        list: (payload: { taskId: string; limit?: number }) => Promise<any>;
        get: (payload: { taskId: string; entryId: string }) => Promise<any>;
        appendCheckpoint: (payload: { taskId: string; expectedRevision: number; summary: string; idempotencyKey: string }) => Promise<any>;
      };
      agentConfigurations: {
        /** One of the two: a set of agents as JSON, or one profile as Markdown. */
        export: (payload: {
          json?: string;
          markdown?: string;
          defaultFileName?: string;
        }) => Promise<{ success: boolean; canceled?: boolean; filePath?: string; error?: string }>;
      };
      mcp: {
        getCapabilities: () => Promise<McpBridgeResult<McpCapabilities>>;
        getListenerStatus: () => Promise<McpBridgeResult<McpListenerStatus>>;
        getAuditLog: (options?: { limit?: number }) => Promise<McpBridgeResult<McpAuditEntry[]>>;
        getAuditSummary: (options?: Record<string, string | number>) => Promise<McpBridgeResult<McpAuditSummary>>;
        getWorkspaceSnapshot: () => Promise<McpBridgeResult<McpWorkspaceSnapshot>>;
        /** Resolves once the service listens or failed. `freePort` is set when the chosen one is taken. */
        restartServer: () => Promise<{ success: boolean; error?: string; listenerStatus?: McpListenerStatus; freePort?: number | null }>;
        getConnections: () => Promise<McpBridgeResult<McpConnections>>;
        forgetApp: (id: string) => Promise<{ ok: boolean }>;
        onConnectionsChanged: (listener: () => void) => () => void;
      };
    };
  }

  interface AgentRuntimeProfile {
    schemaVersion: 1;
    id: string;
    name: string;
    integrationMode: 'acp-local-stdio' | 'claude-stream-json-stdio' | 'codex-app-server-stdio' | 'external-handoff';
    executablePath?: string;
    fixedArgs: string[];
    approvalPolicy?: 'untrusted' | 'on-request' | 'never';
    permissionMode?: 'default' | 'acceptEdits' | 'plan' | 'auto' | 'dontAsk' | 'bypassPermissions';
    modelPreference?: string;
    externalUrlScheme?: string;
    enabled: boolean;
    createdAt?: string;
    updatedAt?: string;
  }

  interface AgentSetupApp { id: 'codex' | 'claude' | 'opencode'; name: string; found: boolean; path?: string; version?: string | null }

  interface AgentSetupCheck {
    id: 'app' | 'answer' | 'sign-in' | 'folder' | 'model';
    /** `attention` and `failed` stop the setup. `unknown` does not, and is never shown as passed. */
    status: 'passed' | 'unknown' | 'attention' | 'failed' | 'waiting' | 'not-checked';
    title: string;
    detail: string;
    fix?: 'location' | 'folder' | 'model';
  }

  interface AgentSetupResult { ok: boolean; headline?: string; checks: AgentSetupCheck[]; error?: string; observation?: AgentRuntimeObservation }

  interface AgentRuntimeDefaults {
    schemaVersion?: 1;
    acpRuntimeAccessEnabled: boolean;
    globalProfileId: string | null;
    globalWorkspacePath?: string | null;
    projectProfileIds: Record<string, string>;
  }

  interface AgentRuntimeObservation {
    availability: 'available' | 'unavailable' | 'unknown';
    authentication: 'authenticated' | 'not-required' | 'required' | 'unknown';
    capabilities: 'supported' | 'unsupported' | 'unknown';
    observedAt: string;
    state: string;
    implementationName?: string | null;
    adapterVersion?: string | null;
    providerName?: string | null;
    modelOrMode?: string | null;
    agentCapabilities?: Record<string, unknown>;
    /** `label` and `resolved` (the full name behind a short one) come from Claude Code. */
    models?: Array<{ id: string; isDefault?: boolean; label?: string; resolved?: string }>;
    modelSelection?: 'supported' | 'unsupported' | 'unknown';
    authMethodCount?: number;
    error?: string;
  }

  interface AgentRuntimeState {
    schemaVersion: 1;
    profiles: AgentRuntimeProfile[];
    defaults: AgentRuntimeDefaults;
    observations: Record<string, AgentRuntimeObservation>;
  }

  interface AgentRuntimeResolutionInput {
    executionProfileId?: string;
    projectId?: string;
  }

  interface AgentRuntimeResolution {
    ok: boolean;
    state: string;
    source: 'execution-override' | 'project-default' | 'global-default';
    profile?: AgentRuntimeProfile;
    error?: string;
  }

  interface AgentRuntimeOperationResult extends AgentRuntimeResolution {
    observation?: AgentRuntimeObservation;
    handoff?: {
      id: string;
      profileId: string;
      taskId: string;
      contextReference: string;
      workspacePath: string;
      promptLength: number;
      requestedAt: string;
      outcome: 'intent-recorded';
    };
  }
}
