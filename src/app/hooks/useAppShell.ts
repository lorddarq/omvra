import { notifyDataOperation } from '../utils/dataOperationFeedback.ts';
import { toast } from 'sonner';
import { buildArchiveBackup, mergeArchiveBackup } from '../services/archiveBackup.ts';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Task, TaskStatus } from '../types.ts';
import type { GoalPolicyV1 } from '../utils/goalPolicy.ts';
import { useWorkspaceStore } from '../store/workspaceStore.tsx';
import { useUiLayoutStore } from '../store/uiLayoutStore.tsx';
import { useStorageMeter } from './useStorageMeter.ts';
import { buildWorkspaceReadModel } from '../domain/workspaceReadModel.ts';
import { useTaskActions } from './useTaskActions.ts';
import { useProjectActions } from './useProjectActions.ts';
import { useStatusColumnActions } from './useStatusColumnActions.ts';
import { getMilestoneProjectIds } from '../utils/roadmap.ts';
import { useMcpHealthValidation } from './useMcpHealthValidation.ts';
import { useMcpPanelState } from './useMcpPanelState.ts';
import { getStatusIdsForLoad } from '../utils/statusColumnSemantics.ts';
import { usePeopleActions } from './usePeopleActions.ts';
import {
  buildWorkspaceBackupPayload,
  buildGoalPolicyBackupPayload,
  downloadWorkspaceBackupPayload,
  parseWorkspaceBackupJson,
  repairGoalPolicyBackupPayload,
  repairWorkspaceBackupPayload,
  WORKSPACE_BACKUP_SCHEMA_VERSION,
} from '../services/workspaceBackup.ts';
import {
  clearPortableElectronStoreKeys,
  getPortableElectronStoreSnapshot,
  getPortableStorageSnapshot,
  restorePortableStorageSnapshot,
} from '../utils/storage.ts';
import { useMcpDiagnostics } from './useMcpDiagnostics.ts';
import type { AppMainViewsProps } from '../components/views/AppMainViews.tsx';
import type { AppPanelsProps } from '../components/AppPanels.tsx';
import { getMcpStatusSummary } from '../utils/statusBar.ts';
import type { ComponentProps } from 'react';
import type { AgentsViewState, CalendarViewState, LoopsViewState, PeopleViewState, ProjectsViewState, RoadmapViewState } from './useViewState.ts';
import { AppSidebar } from '../components/AppSidebar.tsx';
import { DeleteConfirmDialog } from '../components/dialogs/DeleteConfirmDialog.tsx';
import { UpdateAvailablePopup } from '../components/UpdateAvailablePopup.tsx';
import {
  normalizeMcpServerAddress,
} from '../constants/mcp.ts';
import { areSerializedValuesEqual } from '../store/workspaceSelectors.ts';

function normalizeLoadStatusIds(
  value: unknown,
  fallback: TaskStatus[],
  statusColumns: Array<{ id: string }>
): TaskStatus[] {
  const validIds = new Set(statusColumns.map(column => column.id));
  const candidates = Array.isArray(value) ? value : typeof value === 'string' ? [value] : fallback;
  const normalized = candidates.filter((statusId): statusId is TaskStatus => (
    typeof statusId === 'string' && validIds.has(statusId)
  ));

  return Array.from(new Set(normalized));
}

export interface AppShellState {
  isHydrated: boolean;
  onboardingActions: {
    onAddTask: () => void;
    onOpenPeople: () => void;
    onOpenAgents: () => void;
  };
  sidebarProps: ComponentProps<typeof AppSidebar>;
  mainViewsProps: AppMainViewsProps;
  panelsProps: AppPanelsProps;
  updatePopupProps: ComponentProps<typeof UpdateAvailablePopup>;
  deleteConfirmProps: ComponentProps<typeof DeleteConfirmDialog>;
}

export function useAppShell(): AppShellState {
  const {
    tasks,
    setTasks,
    timelineSwimlanes,
    setTimelineSwimlanes,
    people,
    setPeople,
    milestones,
    setMilestones,
    statusColumns,
    setStatusColumns,
    preferences,
    setPreferences,
    goalPolicy,
    setGoalPolicy,
    updateGoalPolicy,
    resetGoalPolicy,
    setUpdateChannel,
    setMarkdownAppearance,
    setCleanupGoalArtifacts,
    setGoalAuditArchiveDirectory,
    setSkillRoots,
    setSkillFallback,
    setAppearance,
    setCustomScrollbarsEnabled,
    mergeWorkspaceSnapshot,
    replaceWorkspaceSnapshot,
    saveMilestone,
    deleteMilestone,
    linkTaskMilestone,
    removeTaskMilestoneLinks,
    applyRoadmapTaskDependencies,
    setMcpServerAddress,
    setMcpAccessToken,
    setMcpAccessTokenTtlMinutes,
    hasHydratedCanonicalWorkspace,
    resetWorkspaceData,
    archiveTasks,
    restoreTasks,
    archiveMilestones,
    restoreMilestones,
  } = useWorkspaceStore();
  const executionLoadStatusIds = useMemo(() => [
    ...getStatusIdsForLoad(statusColumns, 'in-progress'),
    ...getStatusIdsForLoad(statusColumns, 'in-review'),
  ] as TaskStatus[], [statusColumns]);
  const pipelineLoadStatusIds = useMemo(
    () => getStatusIdsForLoad(statusColumns, 'open-tasks') as TaskStatus[],
    [statusColumns]
  );
  const {
    hasHydratedUiState,
    timelineLayoutState,
    setTimelineLayoutState,
    hydratedKanbanFilters,
    isTaskDialogOpen,
    isTaskDetailsOpen,
    isSwimlaneDialogOpen,
    isPreferencesOpen,
    settingsPage,
    setSettingsPage,
    selectedTask,
    detailsTask,
    selectedSwimlane,
    defaultStatus,
    defaultDate,
    defaultEndDate,
    defaultSwimlaneId,
    defaultAssigneeId,
    selectedMilestone,
    detailsMilestone,
    isMilestoneDialogOpen,
    defaultMilestoneProjectId,
    resetLocalDataConfirmOpen,
    currentView,
    switchView,
    getViewStateSnapshot,
    rememberViewState,
    saveViewState,
    sidebarCollapsed,
    setSidebarCollapsed,
    applyKanbanScrollState,
    setTimelineScrollState,
    restoreKanbanScroll,
    buildBackupUiState,
    restoreImportedUiState,
    viewRefreshKey,
    bumpViewRefreshKey,
    setResetLocalDataConfirmOpen,
    openPreferences,
    closePreferences,
    closeTaskDetails,
    addMilestone,
    openMilestoneDetails,
    editMilestoneFromDetails,
    closeMilestoneDialog,
    closeMilestoneDetails,
    handleMilestoneTaskClick,
    handleTaskClick,
    handleEditTaskFromKanban,
    handleEditTaskFromDetails,
    handleAddTaskFromTimeline,
    handleAddTaskFromSwimlane,
    handleAddTaskFromOnboarding,
    handleCloseTaskDialog,
    handleEditSwimlane,
    handleAddSwimlane,
    handleCloseSwimlaneDialog,
    resetUiLayoutState,
  } = useUiLayoutStore();

  const timelineContainerRef = useRef<HTMLDivElement>(null);
  const kanbanContainerRef = useRef<HTMLDivElement>(null);

  const storageMeter = useStorageMeter({
    enabled: isPreferencesOpen,
    dependencies: [
      tasks,
      timelineSwimlanes,
      people,
      milestones,
      statusColumns,
      preferences,
      goalPolicy,
    ],
  });

  const workspaceReadModel = useMemo(
    () => buildWorkspaceReadModel({
      tasks,
      milestones,
      projects: timelineSwimlanes,
      people,
      statusColumns,
    }),
    [milestones, people, statusColumns, tasks, timelineSwimlanes]
  );

  const {
    saveTask: handleSaveTask,
    addTaskComment: handleAddTaskComment,
    updateTaskAttachments: handleUpdateTaskAttachments,
    deleteTask: handleDeleteTask,
    duplicateTask: handleDuplicateTask,
    moveTask: handleMoveTask,
    moveAgentTaskToReview: handleMoveAgentTaskToReview,
    updateTaskDates: handleUpdateTaskDates,
  } = useTaskActions({
    people,
    setTasks,
    onTaskMilestoneChange: linkTaskMilestone,
    onTaskDeleted: removeTaskMilestoneLinks,
  });
  const handleArchiveTask = useCallback((taskId: string) => {
    const blockedTaskIds = archiveTasks([taskId]);
    if (blockedTaskIds.includes(taskId)) {
      toast.error('This task can’t be archived yet, because another task depends on it or it is waiting for one.');
    }
  }, [archiveTasks]);
  const handleRestoreTask = useCallback((taskId: string) => {
    restoreTasks([taskId]);
  }, [restoreTasks]);
  const handleArchiveMilestone = useCallback((milestoneId: string) => {
    archiveMilestones([milestoneId]);
  }, [archiveMilestones]);
  const handleRestoreMilestone = useCallback((milestoneId: string) => {
    restoreMilestones([milestoneId]);
  }, [restoreMilestones]);
  const {
    saveSwimlane: handleSaveSwimlane,
    deleteSwimlane: deleteSwimlaneBase,
    reorderSwimlanes: handleReorderSwimlanes,
  } = useProjectActions({
    timelineSwimlanes,
    setTimelineSwimlanes,
    setTasks,
  });
  const handleDeleteSwimlane = useCallback((swimlaneId: string) => {
    deleteSwimlaneBase(swimlaneId);
    setMilestones(prevMilestones =>
      prevMilestones
        .map(milestone => {
          const projectIds = getMilestoneProjectIds(milestone)
            .filter(projectId => projectId !== swimlaneId);
          return { ...milestone, projectIds, projectId: projectIds[0] };
        })
        .filter(milestone => milestone.projectIds.length > 0)
    );
  }, [deleteSwimlaneBase, setMilestones]);
  const {
    updateStatusColumn: handleUpdateStatusColumn,
    reorderStatusColumns: handleReorderStatusColumns,
    addStatusColumn: handleAddStatusColumn,
    deleteStatusColumn: handleDeleteStatusColumn,
  } = useStatusColumnActions({
    statusColumns,
    tasks,
    setStatusColumns,
    setTasks,
  });

  const mcpHealth = useMcpHealthValidation({
    enabled: preferences.mcpAgentAccessEnabled,
    endpoint: preferences.mcpServerAddress,
    headers: preferences.mcpAccessToken
      ? { Authorization: `Bearer ${preferences.mcpAccessToken}` }
      : undefined,
    expectation: {
      counts: {
        tasks: tasks.length,
        people: people.length,
        swimlanes: timelineSwimlanes.length,
        statusColumns: statusColumns.length,
      },
      requiredTaskKeys: ['id', 'title', 'status'],
      requiredPersonKeys: ['id', 'name'],
      requiredStatusColumnKeys: ['id', 'title'],
    },
  });
  const {
    appliedMcpSettingsSignature,
    mcpListenerStatus,
    mcpAuditLog,
    mcpAuditSummary,
    refreshMcpListenerStatus,
    refreshMcpAuditLog,
    applyMcpSettings,
    handleRestartMcpServer,
    handleRotateMcpAccessToken,
    isMcpRestartPending,
  } = useMcpPanelState({
    preferences,
    setPreferences,
    runHealthCheck: mcpHealth.runHealthCheck,
  });
  useEffect(() => {
    if (!preferences.mcpAgentAccessEnabled) return;
    void refreshMcpAuditLog();
  }, [preferences.mcpAgentAccessEnabled, refreshMcpAuditLog]);

  const saveCalendarState = useCallback((state: CalendarViewState) => saveViewState('calendar', { ...state }), [saveViewState]);
  const saveProjectsState = useCallback((state: ProjectsViewState) => saveViewState('projects', { ...state }), [saveViewState]);
  const addTaskToProject = useCallback((projectId: string) => handleAddTaskFromSwimlane('open', projectId), [handleAddTaskFromSwimlane]);
  const savePeopleState = useCallback((state: PeopleViewState) => saveViewState('people', { ...state }), [saveViewState]);
  const saveAgentsState = useCallback((state: AgentsViewState) => saveViewState('agents', { ...state }), [saveViewState]);
  const openAgents = useCallback(() => switchView('agents'), [switchView]);
  const connectedApps = useMemo(() => ({
    status: getMcpStatusSummary({ mcpAgentAccessEnabled: preferences.mcpAgentAccessEnabled, mcpListenerStatus, mcpRestartPending: isMcpRestartPending }),
    onOpen: () => openPreferences('mcp'),
  }), [isMcpRestartPending, mcpListenerStatus, openPreferences, preferences.mcpAgentAccessEnabled]);
  const loadStatuses = useMemo(
    () => ({ execution: executionLoadStatusIds, pipeline: pipelineLoadStatusIds }),
    [executionLoadStatusIds, pipelineLoadStatusIds],
  );
  const [isAddPersonOpen, setIsAddPersonOpen] = useState(false);
  const openAddPerson = useCallback(() => {
    switchView('people');
    setIsAddPersonOpen(true);
  }, [switchView]);
  const rememberRoadmapScroll = useCallback((state: RoadmapViewState) => rememberViewState('roadmap', { ...state }), [rememberViewState]);
  const rememberWorkflowsState = useCallback((state: LoopsViewState) => rememberViewState('loops', { ...state }), [rememberViewState]);
  const handleTimelineScroll = useCallback((state: { scrollLeft: number; scrollTop: number }) => {
    setTimelineScrollState(state);
  }, [setTimelineScrollState]);

  useEffect(() => {
    const handleKanbanScroll = (event: Event) => {
      const { scrollLeft = 0, scrollTop = 0 } = (event as CustomEvent<{
        scrollLeft?: number;
        scrollTop?: number;
      }>).detail ?? {};

      applyKanbanScrollState({ scrollLeft, scrollTop });
    };

    document.addEventListener('kanbanScroll', handleKanbanScroll);
    return () => document.removeEventListener('kanbanScroll', handleKanbanScroll);
  }, [applyKanbanScrollState]);

  const {
    addPerson: handleAddPerson,
    deletePerson: handleDeletePerson,
    assignTasksToPerson: handleAssignTasksToPerson,
    updatePerson: handleUpdatePerson,
    reorderPeople: handleReorderPeople,
  } = usePeopleActions({
    people,
    statusColumns,
    setPeople,
    setTasks,
  });

  const handleReorderTasks = useCallback((reorderedTasks: Task[]) => {
    setTasks(reorderedTasks);
  }, [setTasks]);

  const handleGoalPolicyChange = useCallback((updates: {
    currency?: string;
    acceptance?: GoalPolicyV1['acceptance'];
    agentMutationConfirmation?: GoalPolicyV1['agentMutationConfirmation'];
    dimensions?: Partial<GoalPolicyV1['dimensions']>;
  }) => {
    updateGoalPolicy(updates);
  }, [updateGoalPolicy]);

  const handleConfirmNukeLocalData = useCallback(async () => {
    try {
      // First of all: a linked folder would send the empty workspace to the other computer.
      const unlinked = await window.electron?.workspaceFolder?.unlink({ leaveAttachments: true });
      if (unlinked && !unlinked.ok) throw new Error('UNLINK_FAILED');
    } catch {
      notifyDataOperation({ type: 'error', message: 'Omvra couldn’t unlink your folder, so nothing was cleared. Try again.' });
      setResetLocalDataConfirmOpen(false);
      return;
    }
    try {
      window.localStorage.clear();
      await clearPortableElectronStoreKeys();
    } catch {
      // ignore
    }

    resetWorkspaceData();
    resetUiLayoutState();
    setResetLocalDataConfirmOpen(false);
  }, [resetUiLayoutState, resetWorkspaceData, setResetLocalDataConfirmOpen]);

  const handleNukeLocalData = useCallback(() => {
    setResetLocalDataConfirmOpen(true);
  }, [setResetLocalDataConfirmOpen]);

  const handleExportWorkspaceBackup = useCallback(async () => {
    const payload = buildWorkspaceBackupPayload({
      tasks,
      milestones,
      projects: timelineSwimlanes,
      people,
      statusColumns,
      preferences,
      goalPolicy,
      ui: buildBackupUiState(),
      storage: getPortableStorageSnapshot(),
      electronStore: await getPortableElectronStoreSnapshot(),
      version: WORKSPACE_BACKUP_SCHEMA_VERSION,
      exportedAt: new Date().toISOString(),
    });

    return downloadWorkspaceBackupPayload(payload);
  }, [
    buildBackupUiState,
    milestones,
    people,
    preferences,
    statusColumns,
    tasks,
    timelineSwimlanes,
    goalPolicy,
  ]);

  const archiveWorkspaceRef = useRef({ tasks, milestones, projects: timelineSwimlanes, people, statusColumns, preferences, goalPolicy });
  archiveWorkspaceRef.current = { tasks, milestones, projects: timelineSwimlanes, people, statusColumns, preferences, goalPolicy };

  const handleExportArchive = useCallback(async () => {
    const exported = await downloadWorkspaceBackupPayload(
      buildArchiveBackup({ tasks, milestones, projects: timelineSwimlanes, people, statusColumns }),
      { fileNamePrefix: 'omvra-archive' },
    );
    notifyDataOperation({ type: exported ? 'success' : 'error', message: exported ? 'Archive saved.' : 'Omvra couldn’t save the archive. Try again.' });
    return exported;
  }, [tasks, milestones, timelineSwimlanes, people, statusColumns]);

  const handleImportArchive = useCallback(async (file: File) => {
    try {
      const payload = JSON.parse(await file.text());
      const current = archiveWorkspaceRef.current;
      const imported = mergeArchiveBackup(payload, current);
      mergeWorkspaceSnapshot({ tasks: imported.tasks, milestones: imported.milestones, timelineSwimlanes: imported.projects, people: imported.people, statusColumns: imported.statusColumns, preferences: current.preferences, goalPolicy: current.goalPolicy });
      notifyDataOperation({ type: 'success', message: `Imported ${imported.tasks.length - current.tasks.length} archived tasks and ${imported.milestones.length - current.milestones.length} archived milestones. Everything you already had was kept.` });
    } catch (error) {
      notifyDataOperation({ type: 'error', message: error instanceof Error ? error.message : 'Omvra couldn’t read this archive.' });
    }
  }, [tasks, milestones, timelineSwimlanes, people, statusColumns, preferences, goalPolicy, mergeWorkspaceSnapshot]);

  const handleExportGoalPolicyBackup = useCallback(async () => (
    downloadWorkspaceBackupPayload(
      buildGoalPolicyBackupPayload(goalPolicy),
      { fileNamePrefix: 'omvra-goal-policy' },
    )
  ), [goalPolicy]);

  const handleImportGoalPolicyBackup = useCallback(async (file: File) => {
    try {
      const parsed = parseWorkspaceBackupJson(await file.text());
      if (!parsed.ok || !parsed.payload) {
        notifyDataOperation({ type: 'error', message: parsed.error || 'Omvra couldn’t read this backup of your limits.' });
        return;
      }

      const repaired = repairGoalPolicyBackupPayload(parsed.payload, goalPolicy);
      if (!repaired.ok) {
        notifyDataOperation({ type: 'error', message: repaired.error || 'Omvra couldn’t read this backup of your limits.' });
        return;
      }

      setGoalPolicy(repaired.policy);
      notifyDataOperation({
        type: 'success',
        message: repaired.warnings.length > 0
          ? `Limits restored. Please check: ${repaired.warnings.join(' ')}`
          : `Limits restored.`,
      });
    } catch {
      notifyDataOperation({ type: 'error', message: 'Omvra couldn’t read this backup of your limits.' });
    }
  }, [goalPolicy, setGoalPolicy]);

  const handleImportTasksAndProjects = useCallback(async (file: File) => {
    try {
      const text = await file.text();
      const parsed = parseWorkspaceBackupJson(text);
      if (!parsed.ok || !parsed.payload) {
        notifyDataOperation({
          type: 'error',
          message: parsed.error || 'Omvra couldn’t read this backup. Choose a file you saved with Back up data.',
        });
        return;
      }

      const parsedPayload = parsed.payload as Record<string, unknown>;
      if (parsedPayload.kind === 'omvra-archive') {
        notifyDataOperation({ type: 'error', message: 'This file is an archive. Use Import archive instead.' });
        return;
      }

      if (!Array.isArray(parsedPayload.tasks) || !Array.isArray(parsedPayload.projects)) {
        notifyDataOperation({
          type: 'error',
          message: 'This isn’t an Omvra backup. Choose a file you saved with Back up data.',
        });
        return;
      }

      const repaired = repairWorkspaceBackupPayload(parsedPayload, {
        fallbackProjects: timelineSwimlanes,
        fallbackPeople: people,
        fallbackStatusColumns: statusColumns,
        fallbackPreferences: preferences,
        fallbackGoalPolicy: goalPolicy,
        fallbackTasks: tasks,
        fallbackMilestones: milestones,
        allowFallbackForMissingArrays: false,
      });

      if (!repaired.ok) {
        notifyDataOperation({
          type: 'error',
          message: repaired.error || 'Omvra couldn’t read this backup. Choose a file you saved with Back up data.',
        });
        return;
      }

      await restorePortableStorageSnapshot(repaired.storageSnapshot, repaired.electronStoreSnapshot);

      replaceWorkspaceSnapshot({
        timelineSwimlanes: repaired.projects,
        tasks: repaired.tasks,
        milestones: repaired.milestones,
        people: repaired.people,
        statusColumns: repaired.statusColumns,
        preferences: {
          ...repaired.preferences,
          customScrollbarsEnabled: preferences.customScrollbarsEnabled,
          agentWorkPulseEnabled: repaired.preferences.agentWorkPulseEnabled ?? preferences.agentWorkPulseEnabled,
          skillRoots: repaired.preferences.skillRoots ?? preferences.skillRoots,
          skillFallback: repaired.preferences.skillFallback ?? preferences.skillFallback,
          appearance: repaired.preferences.appearance ?? preferences.appearance,
          performanceLoggingEnabled: repaired.preferences.performanceLoggingEnabled ?? preferences.performanceLoggingEnabled,
          cleanupGoalArtifacts: preferences.cleanupGoalArtifacts,
          goalAuditArchiveDirectory: preferences.goalAuditArchiveDirectory,
        },
        goalPolicy: repaired.goalPolicy,
      });
      await restoreImportedUiState(repaired.ui, repaired.projects, repaired.people);
      notifyDataOperation({
        type: 'success',
        message: repaired.warnings.length > 0
          ? `Workspace restored. Please check: ${repaired.warnings.join(' ')}`
          : `Restored ${repaired.tasks.length} tasks, ${repaired.projects.length} projects, ${repaired.people.length} people, and ${repaired.milestones.length} milestones from backup.`,
      });
      bumpViewRefreshKey();
    } catch {
      notifyDataOperation({
        type: 'error',
        message: 'Omvra couldn’t read this backup. Choose a file you saved with Back up data.',
      });
    }
  }, [
    bumpViewRefreshKey,
    milestones,
    people,
    preferences,
    replaceWorkspaceSnapshot,
    restoreImportedUiState,
    statusColumns,
    tasks,
    timelineSwimlanes,
    goalPolicy,
  ]);

  useEffect(() => {
    setPreferences(prev => {
      const nextExecution = normalizeLoadStatusIds(prev.executionLoadStatusIds, [], statusColumns);
      const nextPipeline = normalizeLoadStatusIds(prev.pipelineLoadStatusIds, [], statusColumns);

      if (
        areSerializedValuesEqual(nextExecution, prev.executionLoadStatusIds) &&
        areSerializedValuesEqual(nextPipeline, prev.pipelineLoadStatusIds)
      ) {
        return prev;
      }

      return {
        ...prev,
        executionLoadStatusIds: nextExecution,
        pipelineLoadStatusIds: nextPipeline,
      };
    });
  }, [setPreferences, statusColumns]);

  useEffect(() => {
    if (!isPreferencesOpen) return;
    void refreshMcpListenerStatus();
    void refreshMcpAuditLog();
  }, [isPreferencesOpen, refreshMcpAuditLog, refreshMcpListenerStatus]);

  useMcpDiagnostics({
    enabled: preferences.mcpAgentAccessEnabled,
    listenerStatus: mcpListenerStatus,
  });

  return {
    isHydrated: hasHydratedCanonicalWorkspace && hasHydratedUiState,
    sidebarProps: {
      currentView,
      onViewChange: (view) => {
        switchView(view);
        if (view === 'kanban') {
          restoreKanbanScroll(kanbanContainerRef);
        }
      },
      onOpenPreferences: () => openPreferences(),
      collapsed: sidebarCollapsed ?? false,
      onCollapsedChange: setSidebarCollapsed,
    },
    mainViewsProps: {
      currentView,
      frame: {
        viewRefreshKey,
        timelineContainerRef,
        kanbanContainerRef,
      },
      notifications: {
        onOpenTask: handleTaskClick,
        onMoveTask: handleMoveTask,
        onAddComment: handleAddTaskComment,
      },
      timeline: {
        timelineInitialScrollLeft: getViewStateSnapshot('timeline').scrollLeft || 0,
        timelineInitialLayoutState: timelineLayoutState,
        onTimelineLayoutStateChange: setTimelineLayoutState,
        onTimelineTaskClick: handleTaskClick,
        onTimelineTaskEdit: handleEditTaskFromKanban,
        onTimelineTaskDelete: handleDeleteTask,
        onTimelineTaskDuplicate: handleDuplicateTask,
        onTimelineAddTask: handleAddTaskFromTimeline,
        onTimelineUpdateTaskDates: handleUpdateTaskDates,
        onTimelineEditSwimlane: handleEditSwimlane,
        onTimelineAddSwimlane: handleAddSwimlane,
        onTimelineAddPerson: openAddPerson,
        onTimelineReorderSwimlanes: handleReorderSwimlanes,
        onTimelineReorderPeople: handleReorderPeople,
        onTimelineReorderTasks: handleReorderTasks,
        onTimelineScroll: handleTimelineScroll,
      },
      calendar: {
        showCompleted: timelineLayoutState.showCompleted,
        calendarInitialState: getViewStateSnapshot('calendar') as CalendarViewState,
        onCalendarStateChange: saveCalendarState,
        onCalendarTaskClick: handleTaskClick,
        onCalendarAddTask: handleAddTaskFromTimeline,
      },
      kanban: {
        kanbanInitialFilters: hydratedKanbanFilters,
        kanbanInitialScrollLeft: getViewStateSnapshot('kanban').scrollLeft || 0,
        kanbanInitialScrollTop: getViewStateSnapshot('kanban').scrollTop || 0,
        onKanbanTaskClick: handleTaskClick,
        onKanbanEditTask: handleEditTaskFromKanban,
        onKanbanAddTask: handleAddTaskFromSwimlane,
        onKanbanMoveTask: handleMoveTask,
        onKanbanReorderTasks: handleReorderTasks,
        onKanbanReorderColumns: handleReorderStatusColumns,
        onKanbanUpdateColumn: handleUpdateStatusColumn,
        onKanbanAddColumn: handleAddStatusColumn,
        onKanbanDeleteColumn: handleDeleteStatusColumn,
      },
      roadmap: {
        showCompleted: timelineLayoutState.showCompleted,
        onRoadmapAddMilestone: addMilestone,
        onRoadmapLinkTasks: editMilestoneFromDetails,
        onRoadmapMilestoneClick: openMilestoneDetails,
        onRoadmapTaskClick: handleTaskClick,
        roadmapInitialScroll: getViewStateSnapshot('roadmap') as RoadmapViewState,
        onRoadmapScroll: rememberRoadmapScroll,
      },
      projects: {
        projectsInitialState: getViewStateSnapshot('projects') as ProjectsViewState,
        onProjectsStateChange: saveProjectsState,
        onAddProject: handleAddSwimlane,
        onEditProject: handleEditSwimlane,
        onDeleteProject: handleDeleteSwimlane,
        onAddProjectTask: addTaskToProject,
        onAddProjectMilestone: addMilestone,
        onProjectMilestoneClick: openMilestoneDetails,
        onProjectTaskClick: handleTaskClick,
        onOpenAgentSettings: () => openPreferences('acp'),
      },
      people: {
        loadStatuses,
        peopleInitialState: getViewStateSnapshot('people') as PeopleViewState,
        onPeopleStateChange: savePeopleState,
        isAddPersonOpen,
        onAddPersonOpenChange: setIsAddPersonOpen,
        onAddPerson: handleAddPerson,
        onUpdatePerson: handleUpdatePerson,
        onDeletePerson: handleDeletePerson,
        onAssignTasks: handleAssignTasksToPerson,
        onPeopleTaskClick: handleTaskClick,
      },
      agents: {
        loadStatuses,
        agentsInitialState: getViewStateSnapshot('agents') as AgentsViewState,
        onAgentsStateChange: saveAgentsState,
        connectedApps,
        onAddPerson: handleAddPerson,
        onUpdatePerson: handleUpdatePerson,
        onDeletePerson: handleDeletePerson,
      },
      workflows: {
        workflowsInitialState: getViewStateSnapshot('loops') as LoopsViewState,
        onWorkflowsStateChange: rememberWorkflowsState,
      },
    },
    onboardingActions: {
      onAddTask: handleAddTaskFromOnboarding,
      onOpenPeople: openAddPerson,
      onOpenAgents: openAgents,
    },
    panelsProps: {
      dialogs: {
        isTaskDialogOpen,
        isTaskDetailsOpen,
        isSwimlaneDialogOpen,
        isPreferencesOpen,
        settingsPage,
        selectedTask,
        detailsTask,
        selectedMilestone,
        detailsMilestone,
        selectedSwimlane,
        defaultStatus,
        defaultDate,
        defaultEndDate,
        defaultSwimlaneId,
        defaultAssigneeId,
        isMilestoneDialogOpen,
        defaultMilestoneProjectId,
      },
      workspace: {
        tasks,
        timelineSwimlanes,
        people,
        statusColumns,
        milestones,
        readModel: workspaceReadModel,
      },
      preferences: {
        updateChannel: preferences.updateChannel,
        markdownAppearance: preferences.markdownAppearance,
        showCompletedTimelineTasks: timelineLayoutState.showCompleted,
        cleanupGoalArtifacts: preferences.cleanupGoalArtifacts,
        goalAuditArchiveDirectory: preferences.goalAuditArchiveDirectory,
        skillRoots: preferences.skillRoots,
        skillFallback: preferences.skillFallback,
        customScrollbarsEnabled: preferences.customScrollbarsEnabled,
        appearance: preferences.appearance,
        goalPolicy,
        storageMeter,
        mcpAgentAccessEnabled: preferences.mcpAgentAccessEnabled,
        mcpAddress: preferences.mcpServerAddress,
        mcpBindHost: preferences.mcpBindHost,
        mcpPort: preferences.mcpPort,
        mcpAccessToken: preferences.mcpAccessToken,
        mcpAccessTokenIssuedAt: preferences.mcpAccessTokenIssuedAt,
        mcpAccessTokenTtlMinutes: preferences.mcpAccessTokenTtlMinutes,
        mcpCapabilityProfile: preferences.mcpCapabilityProfile,
        mcpListenerStatus,
        mcpAuditLog,
        mcpAuditSummary,
        mcpHealthResult: mcpHealth.result,
        mcpHealthCheckRunning: mcpHealth.isRunning,
        mcpRestartPending: isMcpRestartPending,
      },
      taskActions: {
        onCloseTaskDialog: handleCloseTaskDialog,
        onSaveTask: handleSaveTask,
        onDeleteTask: handleDeleteTask,
        onCloseTaskDetails: closeTaskDetails,
        onEditTaskFromDetails: handleEditTaskFromDetails,
        onMoveAgentTaskToReview: handleMoveAgentTaskToReview,
        onAddTaskComment: handleAddTaskComment,
        onUpdateTaskAttachments: handleUpdateTaskAttachments,
        onArchiveTask: handleArchiveTask,
        onRestoreTask: handleRestoreTask,
      },
      milestoneActions: {
        onCloseMilestoneDialog: closeMilestoneDialog,
        onSaveMilestone: saveMilestone,
        onDeleteMilestone: deleteMilestone,
        onUpdateRoadmapTaskDependencies: applyRoadmapTaskDependencies,
        onCloseMilestoneDetails: closeMilestoneDetails,
        onEditMilestoneFromDetails: editMilestoneFromDetails,
        onMilestoneTaskClick: handleMilestoneTaskClick,
        onArchiveMilestone: handleArchiveMilestone,
        onRestoreMilestone: handleRestoreMilestone,
      },
      adminActions: {
        autoArchivePolicy: preferences.autoArchivePolicy,
        onAutoArchivePolicyChange: policy => setPreferences(current => ({ ...current, autoArchivePolicy: policy })),
        onExportArchive: handleExportArchive,
        onImportArchive: handleImportArchive,
        onRestoreTasks: restoreTasks,
        onRestoreMilestones: restoreMilestones,
        onCloseSwimlaneDialog: handleCloseSwimlaneDialog,
        onSaveSwimlane: handleSaveSwimlane,
        onDeleteSwimlane: handleDeleteSwimlane,
        onClosePreferences: closePreferences,
        onSettingsPageChange: setSettingsPage,
        onNukeLocalData: handleNukeLocalData,
        onExportWorkspaceBackup: handleExportWorkspaceBackup,
        onExportGoalPolicyBackup: handleExportGoalPolicyBackup,
        onImportTasksAndProjects: handleImportTasksAndProjects,
        onImportGoalPolicyBackup: handleImportGoalPolicyBackup,
        onUpdateChannelChange: setUpdateChannel,
        onMarkdownAppearanceChange: setMarkdownAppearance,
        onShowCompletedTimelineTasksChange: (show) => setTimelineLayoutState(current => ({ ...current, showCompleted: show })),
        onCleanupGoalArtifactsChange: setCleanupGoalArtifacts,
        onGoalAuditArchiveDirectoryChange: setGoalAuditArchiveDirectory,
        onSkillRootsChange: setSkillRoots,
        onSkillFallbackChange: setSkillFallback,
        onAppearanceChange: setAppearance,
        onCustomScrollbarsEnabledChange: setCustomScrollbarsEnabled,
        onGoalPolicyChange: handleGoalPolicyChange,
        onResetGoalPolicy: resetGoalPolicy,
        onUpdateStatusColumn: handleUpdateStatusColumn,
        onApplyMcpSettings: applyMcpSettings,
        onMcpAddressChange: (address) => setMcpServerAddress(normalizeMcpServerAddress(address)),
        onMcpAccessTokenChange: setMcpAccessToken,
        onMcpAccessTokenRotate: handleRotateMcpAccessToken,
        onMcpAccessTokenTtlMinutesChange: setMcpAccessTokenTtlMinutes,
        onRestartMcpServer: handleRestartMcpServer,
        onRunMcpHealthCheck: mcpHealth.runHealthCheck,
        onRefreshMcpAuditLog: refreshMcpAuditLog,
      },
    },
    updatePopupProps: {
      updateChannel: preferences.updateChannel,
      onUpdateChannelChange: setUpdateChannel,
      onExportWorkspaceBackup: handleExportWorkspaceBackup,
    },
    deleteConfirmProps: {
      isOpen: resetLocalDataConfirmOpen,
      title: 'Erase everything on this computer?',
      description: 'This deletes all your tasks, projects, people and settings from this computer. It can’t be undone, so save a backup first.',
      confirmLabel: 'Erase everything on this computer',
      onOpenChange: setResetLocalDataConfirmOpen,
      onCancel: () => setResetLocalDataConfirmOpen(false),
      onConfirm: handleConfirmNukeLocalData,
    },
  };
}
