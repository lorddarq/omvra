// The workspace store for Elyx, with the settings a new workspace has. Nothing is saved.
import { swimlanes } from '../app/constants/swimlanes';
import { createDefaultAppPreferences, type WorkspaceStoreValue } from '../app/store/workspaceStore';
import { createWorkspaceSubscriptionStore, type WorkspaceSubscriptionStore } from '../app/store/workspaceSubscriptionStore';

/** Components only read from it here, so the functions that change a workspace are left out. */
export function workspaceStore(): WorkspaceSubscriptionStore {
  return createWorkspaceSubscriptionStore({
    tasks: [],
    timelineSwimlanes: [],
    people: [],
    milestones: [],
    statusColumns: swimlanes,
    preferences: createDefaultAppPreferences(swimlanes),
    hasHydratedCanonicalWorkspace: true,
  } as unknown as WorkspaceStoreValue);
}
