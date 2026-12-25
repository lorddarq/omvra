// Which saved keys belong to the workspace database. Every other key describes
// this computer (sign-in, paths, window layout, retired agent history) and stays
// in the electron-store settings file.
const WORKSPACE_KEYS = Object.freeze([
  'omvra.tasks.v1',
  'omvra.swimlanes.v1',
  'omvra.people.v1',
  'omvra.milestones.v1',
  'omvra.statusColumns.v1',
  'omvra.taskContributionAttempts.v1',
  'omvra.taskCollaborationEvents.v1',
  'omvra.taskContextEntries.v1',
  'omvra.goals.v1',
  'omvra.goalPolicy.v1',
  'omvra.goalPolicyImpacts.v1',
  'omvra.goalSchedules.v1',
  'omvra.goalScheduleOccurrences.v1',
  'omvra.goalExecutions.v1',
  'omvra.goalExecutionEvents.v1',
  'omvra.goalEvidence.v1',
  'omvra.goalReconciliations.v1',
  'omvra.goalMutationCommands.v1',
  'omvra.goalArtifactAudit.v1',
  'omvra.goalProjectBindingAudit.v1',
  'omvra.goalHandoffs.v1',
  'omvra.goalScheduleOwner.v1',
  'omvra.workspaceChoices.v1',
  'omvra.workspaceSettings.v1',
]);

// Logs of this computer. They live in the database because they change with
// almost every agent write, but must never be copied to another computer.
const LOCAL_LOG_KEYS = Object.freeze([
  'omvra.mcp.audit.v1',
  'omvra.goalRuntimeEvents.v1',
  'omvra.externalAgentHandoffs.v1',
]);

// Which copy from the linked folder this computer loaded last. It is saved in the
// same write as that copy's work, so it must live beside it. Never copied, exported
// or restored: it is only true for the data on this computer.
const LOADED_COPY_KEY = 'omvra.loadedCopy.v1';

const SETTINGS_KEYS = Object.freeze([
  'omvra.preferences.v1',
  'omvra.filters.v1',
  'omvra.leftColWidth.v1',
  'omvra.monthWidths.v1',
  'omvra.timelineShowCompleted.v1',
  'omvra.sidebarCollapsed.v1',
  'omvra.onboarding.v1',
  'omvra.whatsNew.v1',
  'omvra.agentRuntimeProfiles.v1',
  'omvra.agentRuntimeDefaults.v1',
  'omvra.agentRuntimeObservations.v1',
  'omvra.goalScheduleRuntime.v1',
  'omvra.rendererFailures.v1',
  'omvra.acpSessionBindings.v1',
  'omvra.acpSessionEvents.v1',
  'omvra.agentWorkStorage.v1',
  'omvra.agentWorkPolicy.v1',
  'omvra.agentWorkBackup.v1',
  'omvra.mcpConnectedApps.v1',
]);

const DATABASE_KEYS = Object.freeze([...WORKSPACE_KEYS, ...LOCAL_LOG_KEYS, LOADED_COPY_KEY]);

module.exports = { DATABASE_KEYS, LOADED_COPY_KEY, LOCAL_LOG_KEYS, SETTINGS_KEYS, WORKSPACE_KEYS };
