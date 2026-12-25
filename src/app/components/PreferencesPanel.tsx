import type { McpServiceResult } from '../hooks/useMcpPanelState';
import type { McpHealthCheckResult } from '../services/mcp/types';
import type { AutoArchivePolicy, ProjectMilestone, StatusColumn, StorageMeter, Task, TimelineSwimlane } from '../types';
import type { Appearance } from '../utils/appearance';
import type { GoalPolicyV1 } from '../utils/goalPolicy';
import type { MarkdownAppearance } from '../utils/markdownAppearance';
import type { McpPreferencesShape } from '../utils/mcpPreferences';
import type { SkillFallback, SkillRoot } from '../utils/skillRoots';
import { AboutSettings } from './settings/AboutSettings';
import { AcpSettings } from './settings/AcpSettings';
import { ActivitySettings } from './settings/ActivitySettings';
import { DataPoliciesSettings } from './settings/DataPoliciesSettings';
import { DataSettings } from './settings/DataSettings';
import { GeneralSettings } from './settings/GeneralSettings';
import { HelpSettings } from './settings/HelpSettings';
import { McpSettings } from './settings/McpSettings';
import { describeMcpStatus } from './settings/mcpStatus';
import type { SettingsPageId } from './settings/settingsPages';
import { TasksSettings } from './settings/TasksSettings';
import { TroubleshootingSettings } from './settings/TroubleshootingSettings';
import { UpdatesSettings } from './settings/UpdatesSettings';
import { WorkflowSettings } from './settings/WorkflowSettings';
import { SettingsPanel } from './SettingsPanel';

interface PreferencesPanelProps {
  isOpen: boolean;
  onClose: () => void;
  page: SettingsPageId;
  onPageChange: (page: SettingsPageId) => void;
  statusColumns: StatusColumn[];
  showCompletedTimelineTasks: boolean;
  cleanupGoalArtifacts: boolean;
  goalAuditArchiveDirectory: string;
  skillRoots: SkillRoot[];
  skillFallback: SkillFallback;
  customScrollbarsEnabled: boolean;
  condensedUI: boolean;
  appearance: Appearance;
  goalPolicy: GoalPolicyV1;
  updateChannel: 'stable' | 'rc';
  markdownAppearance: MarkdownAppearance;
  tasks: Task[];
  milestones: ProjectMilestone[];
  timelineSwimlanes: TimelineSwimlane[];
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
  onNukeLocalData: () => void;
  onExportWorkspaceBackup: () => Promise<boolean>;
  onExportGoalPolicyBackup: () => Promise<boolean>;
  onImportTasksAndProjects: (file: File) => void;
  onImportGoalPolicyBackup: (file: File) => void;
  autoArchivePolicy?: AutoArchivePolicy;
  onAutoArchivePolicyChange: (policy: AutoArchivePolicy) => void;
  onRestoreTasks: (taskIds: string[]) => void;
  onRestoreMilestones: (milestoneIds: string[]) => void;
  onExportArchive: () => Promise<boolean>;
  onImportArchive: (file: File) => Promise<void>;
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
  onUpdateChannelChange: (channel: 'stable' | 'rc') => void;
  onApplyMcpSettings: (changes: Partial<McpPreferencesShape>) => Promise<McpServiceResult>;
  onMcpAddressChange: (address: string) => void;
  onMcpAccessTokenChange: (token: string) => void;
  onMcpAccessTokenRotate: () => void;
  onMcpAccessTokenTtlMinutesChange: (ttlMinutes: number) => void;
  onRestartMcpServer: () => void;
  mcpHealthResult: McpHealthCheckResult | null;
  mcpHealthCheckRunning: boolean;
  onRunMcpHealthCheck: () => void;
  mcpRestartPending: boolean;
  onRefreshMcpAuditLog: () => void;
  storageMeter: StorageMeter;
}

const LOCAL_HOSTS = ['localhost', '127.0.0.1', '::1', '[::1]'];

function isRemoteAddress(address: string) {
  try {
    return !LOCAL_HOSTS.includes(new URL(address).hostname.toLowerCase());
  } catch {
    return false;
  }
}

/** Settings: hands each page the part of the workspace it changes. */
export function PreferencesPanel({ isOpen, onClose, page, onPageChange, ...props }: PreferencesPanelProps) {
  const statusText = describeMcpStatus({
    enabled: props.mcpAgentAccessEnabled,
    listener: props.mcpListenerStatus,
    health: props.mcpHealthResult,
    token: props.mcpAccessToken,
    tokenIssuedAt: props.mcpAccessTokenIssuedAt,
    tokenTtlMinutes: props.mcpAccessTokenTtlMinutes,
  });

  const renderPage = (id: SettingsPageId) => {
    switch (id) {
      case 'general': return <GeneralSettings {...props} />;
      case 'tasks': return <TasksSettings {...props} />;
      case 'workflows': return <WorkflowSettings {...props} />;
      case 'acp': return <AcpSettings projects={props.timelineSwimlanes} tasks={props.tasks} />;
      case 'mcp': return (
        <McpSettings
          agentAccessEnabled={props.mcpAgentAccessEnabled}
          address={props.mcpAddress}
          bindHost={props.mcpBindHost}
          port={props.mcpPort}
          accessToken={props.mcpAccessToken}
          accessTokenTtlMinutes={props.mcpAccessTokenTtlMinutes}
          capabilityProfile={props.mcpCapabilityProfile}
          listenerStatus={props.mcpListenerStatus}
          statusText={statusText}
          restartPending={props.mcpRestartPending}
          remoteTokenWarning={props.mcpAgentAccessEnabled && !props.mcpAccessToken.trim() && isRemoteAddress(props.mcpAddress)
            ? 'Other computers can reach the public address. Add an access token before you share it.'
            : null}
          healthResult={props.mcpHealthResult}
          healthRunning={props.mcpHealthCheckRunning}
          onApplySettings={props.onApplyMcpSettings}
          onAddressChange={props.onMcpAddressChange}
          onAccessTokenChange={props.onMcpAccessTokenChange}
          onAccessTokenRotate={props.onMcpAccessTokenRotate}
          onAccessTokenTtlMinutesChange={props.onMcpAccessTokenTtlMinutesChange}
          onRestartServer={props.onRestartMcpServer}
          onRunHealthCheck={props.onRunMcpHealthCheck}
        />
      );
      case 'troubleshooting': return <TroubleshootingSettings bindHost={props.mcpBindHost} port={props.mcpPort} accessToken={props.mcpAccessToken} />;
      case 'activity': return (
        <ActivitySettings
          auditLog={props.mcpAuditLog}
          auditSummary={props.mcpAuditSummary}
          statusText={statusText}
          boundUrl={props.mcpListenerStatus?.boundUrl}
          restartPending={props.mcpRestartPending}
          onRefresh={props.onRefreshMcpAuditLog}
        />
      );
      case 'agent-activity-cache': return <DataPoliciesSettings />;
      case 'data': return <DataSettings {...props} />;
      case 'about': return <AboutSettings />;
      case 'updates': return <UpdatesSettings {...props} />;
      case 'help': return <HelpSettings onReplayOnboarding={() => { window.dispatchEvent(new CustomEvent('omvra:replay-onboarding')); }} onShowWhatsNew={() => { window.dispatchEvent(new CustomEvent('omvra:show-whats-new')); }} />;
    }
  };

  return <SettingsPanel isOpen={isOpen} onClose={onClose} page={page} onPageChange={onPageChange} renderPage={renderPage} />;
}
