import type { Appearance } from '../utils/appearance';
import type { SkillFallback, SkillRoot } from '../utils/skillRoots';
import type { PersonUpdates } from '../hooks/usePeopleActions';
import type { AutoArchivePolicy } from '../types';
import { lazy, Suspense, useEffect, useState } from 'react';
import {
  Person,
  ProjectMilestone,
  StorageMeter,
  Task,
  TaskStatus,
  TimelineSwimlane,
  StatusColumn,
} from '../types';
import type { WorkspaceReadModel } from '../domain/workspaceReadModel';
import type { MarkdownAppearance } from '../utils/markdownAppearance';
import type { GoalPolicyV1 } from '../utils/goalPolicy';
import { DeferredSurface } from './DeferredSurface';
import { McpHealthCheckResult } from '../services/mcp/types';

const TaskDialog = lazy(() => import('./dialogs/TaskDialog').then(module => ({ default: module.TaskDialog })));
const TaskDetailsDialog = lazy(() => import('./dialogs/TaskDetailsDialog').then(module => ({ default: module.TaskDetailsDialog })));
const loadMilestoneDialog = () => import('./dialogs/MilestoneDialog').then(module => ({ default: module.MilestoneDialog }));
const loadMilestoneDetailsDialog = () => import('./dialogs/MilestoneDetailsDialog').then(module => ({ default: module.MilestoneDetailsDialog }));
const loadSwimlaneDialog = () => import('./dialogs/SwimlaneDialog').then(module => ({ default: module.SwimlaneDialog }));
const loadPreferencesPanel = () => import('./PreferencesPanel').then(module => ({ default: module.PreferencesPanel }));

export interface AppPanelDialogState {
  isTaskDialogOpen: boolean;
  isTaskDetailsOpen: boolean;
  isSwimlaneDialogOpen: boolean;
  isPreferencesOpen: boolean;
  preferencesInitialAnchor?: string;
  selectedTask: Task | null;
  detailsTask: Task | null;
  selectedMilestone: ProjectMilestone | null;
  detailsMilestone: ProjectMilestone | null;
  selectedSwimlane: TimelineSwimlane | null;
  defaultStatus: TaskStatus;
  defaultDate?: Date;
  defaultEndDate?: Date;
  defaultSwimlaneId?: string;
  defaultAssigneeId?: string;
  isMilestoneDialogOpen: boolean;
}

export interface AppPanelWorkspaceState {
  tasks: Task[];
  timelineSwimlanes: TimelineSwimlane[];
  people: Person[];
  statusColumns: StatusColumn[];
  milestones: ProjectMilestone[];
  readModel: WorkspaceReadModel;
}

export interface PreferencesPanelState {
  cleanupGoalArtifacts: boolean;
  goalAuditArchiveDirectory: string;
  skillRoots: SkillRoot[];
  skillFallback: SkillFallback;
  customScrollbarsEnabled: boolean;
  condensedUI: boolean;
  appearance: Appearance;
  goalPolicy: GoalPolicyV1;
  executionLoadStatusIds: TaskStatus[];
  pipelineLoadStatusIds: TaskStatus[];
  updateChannel: 'stable' | 'rc';
  markdownAppearance: MarkdownAppearance;
  showCompletedTimelineTasks: boolean;
  storageMeter: StorageMeter;
  mcpAgentAccessEnabled: boolean;
  mcpAddress: string;
  mcpBindHost: string;
  mcpPort: number;
  mcpAccessToken: string;
  mcpAccessTokenIssuedAt?: string;
  mcpAccessTokenTtlMinutes: number;
  mcpCapabilityProfile: 'read_only' | 'task_write' | 'admin';
  mcpListenerStatus: McpListenerStatus | null;
  mcpAuditLog: McpAuditEntry[];
  mcpAuditSummary: McpAuditSummary | null;
  mcpHealthResult: McpHealthCheckResult | null;
  mcpHealthCheckRunning: boolean;
  mcpRestartPending: boolean;
}

export interface TaskPanelActions {
  onCloseTaskDialog: () => void;
  onSaveTask: (taskData: Partial<Task>) => void;
  onDeleteTask: (taskId: string) => void;
  onCloseTaskDetails: () => void;
  onEditTaskFromDetails: (task: Task) => void;
  onMoveAgentTaskToReview: (taskId: string) => void;
  onAddTaskComment: (taskId: string, content: string) => void;
  onUpdateTaskAttachments: (taskId: string, attachments: Task['attachments']) => void;
  onArchiveTask: (taskId: string) => void;
  onRestoreTask: (taskId: string) => void;
}

export interface MilestonePanelActions {
  onCloseMilestoneDialog: () => void;
  onSaveMilestone: (milestone: ProjectMilestone) => void;
  onDeleteMilestone: (milestoneId: string) => void;
  onUpdateRoadmapTaskDependencies: (updates: Array<{ taskId: string; dependencyIds: string[] }>) => void;
  onCloseMilestoneDetails: () => void;
  onEditMilestoneFromDetails: (milestone: ProjectMilestone) => void;
  onMilestoneTaskClick: (task: Task) => void;
  onArchiveMilestone: (milestoneId: string) => void;
  onRestoreMilestone: (milestoneId: string) => void;
}

export interface WorkspaceAdminActions {
  autoArchivePolicy?: AutoArchivePolicy;
  onAutoArchivePolicyChange: (policy: AutoArchivePolicy) => void;
  onRestoreTasks: (taskIds: string[]) => void;
  onRestoreMilestones: (milestoneIds: string[]) => void;
  onExportArchive: () => Promise<boolean>;
  onImportArchive: (file: File) => Promise<void>;
  onCloseSwimlaneDialog: () => void;
  onSaveSwimlane: (swimlaneData: Partial<TimelineSwimlane>) => void;
  onDeleteSwimlane: (swimlaneId: string) => void;
  onAddPerson: (personData: Omit<Person, 'id'>) => void;
  onUpdatePerson: (personId: string, updates: PersonUpdates) => void;
  onDeletePerson: (personId: string) => void;
  onClosePreferences: () => void;
  onNukeLocalData: () => void;
  onExportWorkspaceBackup: () => Promise<boolean>;
  onExportGoalPolicyBackup: () => Promise<boolean>;
  onImportTasksAndProjects: (file: File) => void;
  onImportGoalPolicyBackup: (file: File) => void;
  onUpdateChannelChange: (channel: 'stable' | 'rc') => void;
  onMarkdownAppearanceChange: (updates: Partial<MarkdownAppearance>) => void;
  onShowCompletedTimelineTasksChange: (show: boolean) => void;
  onCleanupGoalArtifactsChange: (enabled: boolean) => void;
  onGoalAuditArchiveDirectoryChange: (directory: string) => void;
  onSkillRootsChange: (roots: SkillRoot[]) => void;
  onSkillFallbackChange: (fallback: SkillFallback) => void;
  onAppearanceChange: (appearance: Appearance) => void;
  onCustomScrollbarsEnabledChange: (enabled: boolean) => void;
  onCondensedUIChange: (enabled: boolean) => void;
  onGoalPolicyChange: (updates: {
    currency?: string;
    acceptance?: GoalPolicyV1['acceptance'];
    agentMutationConfirmation?: GoalPolicyV1['agentMutationConfirmation'];
    dimensions?: Partial<GoalPolicyV1['dimensions']>;
  }) => void;
  onResetGoalPolicy: () => void;
  onUpdateStatusColumn: (columnId: string, updates: Partial<Omit<StatusColumn, 'id'>>) => void;
  onMcpAgentAccessToggle: (enabled: boolean) => void;
  onMcpAddressChange: (address: string) => void;
  onMcpBindHostChange: (host: string) => void;
  onMcpPortChange: (port: number) => void;
  onMcpAccessTokenChange: (token: string) => void;
  onMcpAccessTokenRotate: () => void;
  onMcpAccessTokenTtlMinutesChange: (ttl: number) => void;
  onMcpCapabilityProfileChange: (profile: 'read_only' | 'task_write' | 'admin') => void;
  onRestartMcpServer: () => void;
  onRunMcpHealthCheck: () => void;
  onRefreshMcpAuditLog: () => void;
}

export interface AppPanelsProps {
  dialogs: AppPanelDialogState;
  workspace: AppPanelWorkspaceState;
  preferences: PreferencesPanelState;
  taskActions: TaskPanelActions;
  milestoneActions: MilestonePanelActions;
  adminActions: WorkspaceAdminActions;
}

export function AppPanels({
  dialogs,
  workspace,
  preferences,
  taskActions,
  milestoneActions,
  adminActions,
}: AppPanelsProps) {
  const [shouldRenderTaskDialog, setShouldRenderTaskDialog] = useState(false);
  const [shouldRenderTaskDetailsDialog, setShouldRenderTaskDetailsDialog] = useState(false);
  const [shouldRenderMilestoneDialog, setShouldRenderMilestoneDialog] = useState(false);
  const [shouldRenderMilestoneDetailsDialog, setShouldRenderMilestoneDetailsDialog] = useState(false);
  const [shouldRenderSwimlaneDialog, setShouldRenderSwimlaneDialog] = useState(false);
  const [shouldRenderPreferences, setShouldRenderPreferences] = useState(false);

  useEffect(() => {
    if (dialogs.isTaskDialogOpen) {
      setShouldRenderTaskDialog(true);
    }
  }, [dialogs.isTaskDialogOpen]);

  useEffect(() => {
    if (dialogs.isTaskDetailsOpen) {
      setShouldRenderTaskDetailsDialog(true);
    }
  }, [dialogs.isTaskDetailsOpen]);

  useEffect(() => {
    if (dialogs.isMilestoneDialogOpen) setShouldRenderMilestoneDialog(true);
    if (dialogs.detailsMilestone) setShouldRenderMilestoneDetailsDialog(true);
    if (dialogs.isSwimlaneDialogOpen) setShouldRenderSwimlaneDialog(true);
    if (dialogs.isPreferencesOpen) setShouldRenderPreferences(true);
  }, [dialogs.detailsMilestone, dialogs.isMilestoneDialogOpen, dialogs.isPreferencesOpen, dialogs.isSwimlaneDialogOpen]);

  return (
    <>
      <Suspense fallback={null}>
        {shouldRenderTaskDialog && (
          <TaskDialog
            isOpen={dialogs.isTaskDialogOpen}
            onClose={taskActions.onCloseTaskDialog}
            onSave={taskActions.onSaveTask}
            onDelete={taskActions.onDeleteTask}
            task={dialogs.selectedTask}
            defaultStatus={dialogs.defaultStatus}
            defaultDate={dialogs.defaultDate}
            defaultEndDate={dialogs.defaultEndDate}
            defaultSwimlaneId={dialogs.defaultSwimlaneId}
            defaultAssigneeId={dialogs.defaultAssigneeId}
            swimlanes={workspace.timelineSwimlanes}
            statusColumns={workspace.statusColumns}
            people={workspace.people}
            tasks={workspace.tasks}
            milestones={workspace.milestones}
            readModel={workspace.readModel}
          />
        )}
      </Suspense>

      <Suspense fallback={null}>
        {shouldRenderTaskDetailsDialog && (
          <TaskDetailsDialog
            isOpen={dialogs.isTaskDetailsOpen}
            onClose={taskActions.onCloseTaskDetails}
            onEdit={taskActions.onEditTaskFromDetails}
            onMoveAgentTaskToReview={taskActions.onMoveAgentTaskToReview}
            onAddComment={taskActions.onAddTaskComment}
            onUpdateAttachments={taskActions.onUpdateTaskAttachments}
            onArchive={taskActions.onArchiveTask}
            onRestore={taskActions.onRestoreTask}
            task={workspace.tasks.find(task => task.id === dialogs.detailsTask?.id) ?? dialogs.detailsTask}
            swimlanes={workspace.timelineSwimlanes}
            people={workspace.people}
            statusColumns={workspace.statusColumns}
            tasks={workspace.tasks}
            milestones={workspace.milestones}
            readModel={workspace.readModel}
          />
        )}
      </Suspense>

      {shouldRenderMilestoneDetailsDialog && <DeferredSurface load={loadMilestoneDetailsDialog} errorLabel="Milestone details" fallback={<div role="status" className="p-6 text-sm text-[var(--omvra-color-text-secondary)]">Loading milestone details...</div>} componentProps={{
        isOpen: Boolean(dialogs.detailsMilestone), onClose: milestoneActions.onCloseMilestoneDetails, onEdit: milestoneActions.onEditMilestoneFromDetails, onArchive: milestoneActions.onArchiveMilestone, onRestore: milestoneActions.onRestoreMilestone, onTaskClick: milestoneActions.onMilestoneTaskClick, milestone: workspace.milestones.find(milestone => milestone.id === dialogs.detailsMilestone?.id) ?? dialogs.detailsMilestone, projects: workspace.timelineSwimlanes, tasks: workspace.tasks, statusColumns: workspace.statusColumns, readModel: workspace.readModel,
      }} />}

      {shouldRenderMilestoneDialog && <DeferredSurface load={loadMilestoneDialog} errorLabel="Milestone dialog" fallback={<div role="status" className="p-6 text-sm text-[var(--omvra-color-text-secondary)]">Loading milestone dialog...</div>} componentProps={{
        isOpen: dialogs.isMilestoneDialogOpen, onClose: milestoneActions.onCloseMilestoneDialog, onSave: milestoneActions.onSaveMilestone, onDelete: milestoneActions.onDeleteMilestone, onUpdateTaskDependencies: milestoneActions.onUpdateRoadmapTaskDependencies, milestone: workspace.milestones.find(milestone => milestone.id === dialogs.selectedMilestone?.id) ?? dialogs.selectedMilestone, milestones: workspace.milestones, projects: workspace.timelineSwimlanes, statusColumns: workspace.statusColumns, tasks: workspace.tasks, people: workspace.people,
      }} />}

      {shouldRenderSwimlaneDialog && <DeferredSurface load={loadSwimlaneDialog} errorLabel="Swimlane dialog" fallback={<div role="status" className="p-6 text-sm text-[var(--omvra-color-text-secondary)]">Loading swimlane dialog...</div>} componentProps={{
        isOpen: dialogs.isSwimlaneDialogOpen, onClose: adminActions.onCloseSwimlaneDialog, onSave: adminActions.onSaveSwimlane, onDelete: adminActions.onDeleteSwimlane, swimlane: dialogs.selectedSwimlane, tasks: workspace.tasks, milestones: workspace.milestones,
      }} />}

      {shouldRenderPreferences && <DeferredSurface load={loadPreferencesPanel} errorLabel="Preferences" fallback={<div role="status" className="p-6 text-sm text-[var(--omvra-color-text-secondary)]">Loading preferences...</div>} componentProps={{
        isOpen: dialogs.isPreferencesOpen, onClose: adminActions.onClosePreferences,
        initialAnchor: dialogs.preferencesInitialAnchor,
        statusColumns: workspace.statusColumns,
        cleanupGoalArtifacts: preferences.cleanupGoalArtifacts,
        goalAuditArchiveDirectory: preferences.goalAuditArchiveDirectory,
        skillRoots: preferences.skillRoots,
        skillFallback: preferences.skillFallback,
        customScrollbarsEnabled: preferences.customScrollbarsEnabled,
        condensedUI: preferences.condensedUI,
        appearance: preferences.appearance,
        goalPolicy: preferences.goalPolicy,
        executionLoadStatusIds: preferences.executionLoadStatusIds,
        pipelineLoadStatusIds: preferences.pipelineLoadStatusIds,
        updateChannel: preferences.updateChannel,
        markdownAppearance: preferences.markdownAppearance,
        showCompletedTimelineTasks: preferences.showCompletedTimelineTasks,
        people: workspace.people,
        tasks: workspace.tasks,
        milestones: workspace.milestones,
        timelineSwimlanes: workspace.timelineSwimlanes,
        storageMeter: preferences.storageMeter,
        onNukeLocalData: adminActions.onNukeLocalData,
        onExportWorkspaceBackup: adminActions.onExportWorkspaceBackup,
        onExportGoalPolicyBackup: adminActions.onExportGoalPolicyBackup,
        onImportTasksAndProjects: adminActions.onImportTasksAndProjects,
        onImportGoalPolicyBackup: adminActions.onImportGoalPolicyBackup,
        autoArchivePolicy: adminActions.autoArchivePolicy,
        onAutoArchivePolicyChange: adminActions.onAutoArchivePolicyChange,
        onRestoreTasks: adminActions.onRestoreTasks,
        onRestoreMilestones: adminActions.onRestoreMilestones,
        onExportArchive: adminActions.onExportArchive,
        onImportArchive: adminActions.onImportArchive,
        onUpdateChannelChange: adminActions.onUpdateChannelChange,
        onMarkdownAppearanceChange: adminActions.onMarkdownAppearanceChange,
        onShowCompletedTimelineTasksChange: adminActions.onShowCompletedTimelineTasksChange,
        onCleanupGoalArtifactsChange: adminActions.onCleanupGoalArtifactsChange,
        onGoalAuditArchiveDirectoryChange: adminActions.onGoalAuditArchiveDirectoryChange,
        onSkillRootsChange: adminActions.onSkillRootsChange,
        onSkillFallbackChange: adminActions.onSkillFallbackChange,
        onAppearanceChange: adminActions.onAppearanceChange,
        onCustomScrollbarsEnabledChange: adminActions.onCustomScrollbarsEnabledChange,
        onCondensedUIChange: adminActions.onCondensedUIChange,
        onGoalPolicyChange: adminActions.onGoalPolicyChange,
        onResetGoalPolicy: adminActions.onResetGoalPolicy,
        onUpdateStatusColumn: adminActions.onUpdateStatusColumn,
        onAddPerson: adminActions.onAddPerson,
        onUpdatePerson: adminActions.onUpdatePerson,
        onDeletePerson: adminActions.onDeletePerson,
        mcpAgentAccessEnabled: preferences.mcpAgentAccessEnabled,
        mcpAddress: preferences.mcpAddress,
        mcpBindHost: preferences.mcpBindHost,
        mcpPort: preferences.mcpPort,
        mcpAccessToken: preferences.mcpAccessToken,
        mcpAccessTokenIssuedAt: preferences.mcpAccessTokenIssuedAt,
        mcpAccessTokenTtlMinutes: preferences.mcpAccessTokenTtlMinutes,
        mcpCapabilityProfile: preferences.mcpCapabilityProfile,
        mcpListenerStatus: preferences.mcpListenerStatus,
        mcpAuditLog: preferences.mcpAuditLog,
        mcpAuditSummary: preferences.mcpAuditSummary,
        onMcpAgentAccessToggle: adminActions.onMcpAgentAccessToggle,
        onMcpAddressChange: adminActions.onMcpAddressChange,
        onMcpBindHostChange: adminActions.onMcpBindHostChange,
        onMcpPortChange: adminActions.onMcpPortChange,
        onMcpAccessTokenChange: adminActions.onMcpAccessTokenChange,
        onMcpAccessTokenRotate: adminActions.onMcpAccessTokenRotate,
        onMcpAccessTokenTtlMinutesChange: adminActions.onMcpAccessTokenTtlMinutesChange,
        onMcpCapabilityProfileChange: adminActions.onMcpCapabilityProfileChange,
        onRestartMcpServer: adminActions.onRestartMcpServer,
        mcpHealthResult: preferences.mcpHealthResult,
        mcpHealthCheckRunning: preferences.mcpHealthCheckRunning,
        onRunMcpHealthCheck: adminActions.onRunMcpHealthCheck,
        mcpRestartPending: preferences.mcpRestartPending,
        onRefreshMcpAuditLog: adminActions.onRefreshMcpAuditLog,
      }} />}
    </>
  );
}
