import { type Dispatch, type SetStateAction, useCallback, useEffect, useLayoutEffect, useRef } from 'react';
import type { Person, ProjectMilestone, Task, TimelineSwimlane } from '../types.ts';
import { measurePerformanceOperation } from '../services/performanceLogging.ts';
import { GOAL_POLICY_KEY, type GoalPolicyV1 } from '../utils/goalPolicy.ts';
import { persistJSONBatchWithElectronMirror } from '../utils/storage.ts';
import type { StatusColumnState } from '../utils/workspaceSanitizers.ts';
import {
  MILESTONES_KEY,
  PEOPLE_KEY,
  PREFERENCES_KEY,
  STATUS_COLUMNS_KEY,
  SWIMLANES_KEY,
  TASKS_KEY,
  WORKSPACE_KEYS,
  WorkspaceChangeTracker,
  type WorkspaceChange,
  type WorkspaceConflict,
  type WorkspaceSaveResult,
} from './workspaceChangeTracker.ts';
import { clearSaveFailed, showConflict, showSaveFailed } from './workspaceSaveNotices.ts';
import type { AppPreferences } from './workspaceStore.tsx';
import { areSerializedValuesEqual } from './workspaceSelectors.ts';

export { MILESTONES_KEY, PEOPLE_KEY, PREFERENCES_KEY, STATUS_COLUMNS_KEY, SWIMLANES_KEY, TASKS_KEY };

interface WorkspacePersistenceState {
  tasks: Task[];
  timelineSwimlanes: TimelineSwimlane[];
  people: Person[];
  milestones: ProjectMilestone[];
  statusColumns: StatusColumnState[];
  preferences: AppPreferences;
  goalPolicy: GoalPolicyV1;
  hasHydratedCanonicalWorkspace: boolean;
  /** Goes up when the whole workspace is replaced on purpose, by a restore or a reset. */
  replacement: number;
  setTasks: Dispatch<SetStateAction<Task[]>>;
  setTimelineSwimlanes: Dispatch<SetStateAction<TimelineSwimlane[]>>;
  setPeople: Dispatch<SetStateAction<Person[]>>;
  setMilestones: Dispatch<SetStateAction<ProjectMilestone[]>>;
  setStatusColumns: Dispatch<SetStateAction<StatusColumnState[]>>;
}

export function useWorkspacePersistence(state: WorkspacePersistenceState) {
  const {
    tasks,
    timelineSwimlanes,
    people,
    milestones,
    statusColumns,
    preferences,
    goalPolicy,
    hasHydratedCanonicalWorkspace,
    replacement,
  } = state;
  const tasksRef = useRef(tasks);
  const timelineSwimlanesRef = useRef(timelineSwimlanes);
  const statusColumnsRef = useRef(statusColumns);
  const preferencesRef = useRef(preferences);
  const goalPolicyRef = useRef(goalPolicy);
  const previousGoalPolicyForImpactRef = useRef(goalPolicy);
  const goalPolicyImpactInitializedRef = useRef(false);
  const trackerRef = useRef<WorkspaceChangeTracker | null>(null);
  trackerRef.current ??= new WorkspaceChangeTracker();
  const latestStateRef = useRef<Record<string, unknown>>({});
  const settersRef = useRef<Record<string, Dispatch<SetStateAction<never[]>>>>({});
  // Keys that may hold unsaved edits. What changed is worked out when saving, so
  // a failed save needs no queue: the edits are still the difference to find.
  const unsavedKeysRef = useRef(new Set<string>());
  const replacedKeysRef = useRef(new Set<string>());
  const handledReplacementRef = useRef(replacement);
  const pendingCanonicalWritesRef = useRef<Record<string, number>>({});
  const pendingWorkspaceFlushRef = useRef<Promise<void> | null>(null);

  // Before paint, so a window that closes right after an edit still sees it.
  useLayoutEffect(() => {
    tasksRef.current = tasks;
    timelineSwimlanesRef.current = timelineSwimlanes;
    statusColumnsRef.current = statusColumns;
    preferencesRef.current = preferences;
    goalPolicyRef.current = goalPolicy;
    latestStateRef.current = {
      [TASKS_KEY]: tasks,
      [SWIMLANES_KEY]: timelineSwimlanes,
      [PEOPLE_KEY]: people,
      [MILESTONES_KEY]: milestones,
      [STATUS_COLUMNS_KEY]: statusColumns,
      [PREFERENCES_KEY]: preferences,
      [GOAL_POLICY_KEY]: goalPolicy,
    };
    settersRef.current = {
      [TASKS_KEY]: state.setTasks,
      [SWIMLANES_KEY]: state.setTimelineSwimlanes,
      [PEOPLE_KEY]: state.setPeople,
      [MILESTONES_KEY]: state.setMilestones,
      [STATUS_COLUMNS_KEY]: state.setStatusColumns,
    } as unknown as Record<string, Dispatch<SetStateAction<never[]>>>;
    if (handledReplacementRef.current !== replacement) {
      handledReplacementRef.current = replacement;
      WORKSPACE_KEYS.forEach(key => replacedKeysRef.current.add(key));
    }
  });

  const collectChanges = useCallback((keys: Iterable<string>): { changes: WorkspaceChange[]; sentState: Record<string, unknown> } => {
    const sentState = latestStateRef.current;
    const tracker = trackerRef.current!;
    const changes = [...keys].flatMap(key => replacedKeysRef.current.has(key)
      ? tracker.collectReplacement(key, sentState[key])
      : tracker.collect(key, sentState[key]));
    return { changes, sentState };
  }, []);

  const acceptSave = useCallback((changes: WorkspaceChange[], sentState: Record<string, unknown>, result: WorkspaceSaveResult) => {
    changes.forEach(change => { if (change.type === 'replace' || change.type === 'patch') replacedKeysRef.current.delete(change.key); });
    trackerRef.current!.acknowledge(changes, sentState, result);
  }, []);

  const requestFlush = useCallback((key?: string) => {
    if (key) unsavedKeysRef.current.add(key);
    if (pendingWorkspaceFlushRef.current) return;

    const reportConflict = (conflict: WorkspaceConflict, sentState: Record<string, unknown>) => {
      const sent = (sentState[conflict.key] as Array<{ id: string }>).find(record => record.id === conflict.id);
      const named = (sent ?? conflict.current ?? {}) as { title?: string; name?: string };
      showConflict(conflict, named.title ?? named.name ?? 'Untitled', {
        keepMine: () => {
          trackerRef.current!.keepMine(conflict);
          requestFlush(conflict.key);
        },
        useStored: () => {
          const next = trackerRef.current!.useStored(conflict, latestStateRef.current[conflict.key] as never[]);
          settersRef.current[conflict.key](next as never[]);
        },
      });
    };

    // Start the write in the next microtask so React can finish the state
    // update, but do not leave the latest workspace snapshot behind a timer:
    // quitting the app immediately after creating a task must still persist it.
    const flush = () => {
      let failed = false;
      pendingWorkspaceFlushRef.current = Promise.resolve().then(async () => {
        const keys = [...unsavedKeysRef.current];
        unsavedKeysRef.current.clear();
        const applyChanges = window.electron?.storeApplyChanges;
        if (typeof applyChanges !== 'function') {
          await persistJSONBatchWithElectronMirror(Object.fromEntries(keys.map(item => [item, latestStateRef.current[item]])));
          return;
        }
        const { changes, sentState } = collectChanges(keys);
        if (changes.length === 0) {
          clearSaveFailed();
          return;
        }
        const pending = pendingCanonicalWritesRef.current;
        const changedKeys = [...new Set(changes.map(change => change.key))];
        changedKeys.forEach(item => { pending[item] = (pending[item] ?? 0) + 1; });
        let result: WorkspaceSaveResult;
        try {
          result = await measurePerformanceOperation('storage', 'persist.workspace-changes', () => applyChanges(changes));
          acceptSave(changes, sentState, result);
        } catch (error) {
          failed = true;
          console.error('[workspace] Save failed:', error);
          keys.forEach(item => unsavedKeysRef.current.add(item));
          showSaveFailed(() => requestFlush());
          return;
        } finally {
          changedKeys.forEach(item => { pending[item] = Math.max(0, (pending[item] ?? 1) - 1); });
        }
        clearSaveFailed();
        result.conflicts.forEach(conflict => reportConflict(conflict, sentState));
      }).finally(() => {
        pendingWorkspaceFlushRef.current = null;
        // After a failure, wait for the person or the next edit instead of spinning.
        if (!failed && unsavedKeysRef.current.size > 0) flush();
      });
    };
    flush();
  }, [acceptSave, collectChanges]);

  const useSaveOnChange = (key: string, value: unknown) => {
    useEffect(() => {
      if (hasHydratedCanonicalWorkspace) requestFlush(key);
      // `replacement` saves even when the restored value looks the same as before.
    }, [hasHydratedCanonicalWorkspace, key, replacement, requestFlush, value]);
  };
  useSaveOnChange(TASKS_KEY, tasks);
  useSaveOnChange(SWIMLANES_KEY, timelineSwimlanes);
  useSaveOnChange(PEOPLE_KEY, people);
  useSaveOnChange(MILESTONES_KEY, milestones);
  useSaveOnChange(STATUS_COLUMNS_KEY, statusColumns);
  useSaveOnChange(PREFERENCES_KEY, preferences);
  useSaveOnChange(GOAL_POLICY_KEY, goalPolicy);

  useEffect(() => {
    if (typeof window.addEventListener !== 'function' || !window.electron?.storeApplyChangesSync) return;
    const saveBeforeClosing = (event: BeforeUnloadEvent) => {
      const { changes, sentState } = collectChanges(WORKSPACE_KEYS);
      if (changes.length > 0) {
        const result = window.electron.storeApplyChangesSync(changes);
        if (result.ok) acceptSave(changes, sentState, result as WorkspaceSaveResult);
        else showSaveFailed(() => requestFlush());
        if (result.ok && !trackerRef.current!.hasConflicts()) return;
      } else if (!trackerRef.current!.hasConflicts()) {
        return;
      }
      // Electron asks the person what to do; see will-prevent-unload in main.cjs.
      event.preventDefault();
      event.returnValue = true;
    };
    window.addEventListener('beforeunload', saveBeforeClosing);
    return () => window.removeEventListener('beforeunload', saveBeforeClosing);
  }, [acceptSave, collectChanges, requestFlush]);

  useEffect(() => {
    if (!hasHydratedCanonicalWorkspace) return;
    if (!goalPolicyImpactInitializedRef.current) {
      previousGoalPolicyForImpactRef.current = goalPolicy;
      goalPolicyImpactInitializedRef.current = true;
      return;
    }
    const previousPolicy = previousGoalPolicyForImpactRef.current;
    if (areSerializedValuesEqual(previousPolicy, goalPolicy)) return;
    previousGoalPolicyForImpactRef.current = goalPolicy;
    void window.electron?.recordGoalPolicyImpact?.({
      previousPolicy,
      nextPolicy: goalPolicy,
      actor: 'workspace-settings',
    });
  }, [goalPolicy, hasHydratedCanonicalWorkspace]);
  return {
    tasksRef,
    timelineSwimlanesRef,
    statusColumnsRef,
    preferencesRef,
    goalPolicyRef,
    pendingCanonicalWritesRef,
    changeTracker: trackerRef.current,
  };
}
