/**
 * useViewState Hook
 *
 * Manages global app-level view state and per-view session data.
 * Enables preserving scroll position, UI state, and selections when
 * switching between views (TimelineView, KanbanView, etc.).
 *
 * Implements the virtual rendering principle: only the active view is rendered,
 * but its state is preserved in memory for instant restoration on switch.
 *
 * Usage:
 *   const viewState = useViewState();
 *   // Switch to timeline
 *   viewState.setCurrentView('timeline');
 *   // Save state on unmount
 *   viewState.saveViewState('timeline', { scrollLeft: 100, ... });
 *   // Switch to kanban
 *   viewState.setCurrentView('kanban');
 *   // Restore state on mount
 *   const savedState = viewState.getViewState('timeline');
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { deleteStoredValue, persistJSONWithElectronMirror } from '../utils/storage.ts';

export type ViewType = 'notifications' | 'timeline' | 'calendar' | 'kanban' | 'roadmap' | 'projects' | 'people' | 'agents' | 'loops';

/** Every view that can be opened today. Add a view here when it works, not before. */
export const VIEW_TYPES: readonly ViewType[] = ['notifications', 'timeline', 'calendar', 'kanban', 'roadmap', 'projects', 'people', 'agents', 'loops'];

/** Names the interface uses for views whose saved name is older. */
const VIEW_ALIASES: Readonly<Record<string, ViewType>> = { milestones: 'roadmap', workflows: 'loops', goals: 'loops' };

/**
 * Reads a saved view name, from this release, an older one or a backup.
 * Returns undefined for a view this release cannot open.
 */
export function resolveViewType(value: unknown): ViewType | undefined {
  if (typeof value !== 'string') return undefined;
  return VIEW_TYPES.find(view => view === value) ?? (Object.hasOwn(VIEW_ALIASES, value) ? VIEW_ALIASES[value] : undefined);
}

export interface TimelineViewState {
  scrollLeft: number;
  collapsedSwimlanes: string[];
  selectedTaskId?: string;
  selectedSwimlaneId?: string;
  mode: 'projects' | 'people';
}

export type CalendarMode = 'week' | 'month';

export interface CalendarViewState {
  mode: CalendarMode;
  /** A day in the week or month on screen, as YYYY-MM-DD. Empty means the current one. */
  date: string;
}

export interface KanbanViewState {
  scrollLeft: number;
  scrollTop: number;
  selectedTaskId?: string;
  filterStatus?: string;
}

export interface RoadmapViewState {
  scrollLeft: number;
  scrollTop: number;
}

export interface PeopleViewState {
  /** Empty means the busiest person. */
  selectedPersonId: string;
}

export interface ProjectsViewState {
  /** Empty means the list of all projects. */
  selectedProjectId: string;
  tab: 'tasks' | 'allocation';
}

export interface AgentsViewState {
  /** Empty means the first agent that is working or needs an answer. */
  selectedAgentId: string;
}

export interface LoopsViewState {
  selectedGoalId?: string;
  zoom: number;
  panX: number;
  panY: number;
}

export type AllViewStates = {
  /** Always opens on what needs an answer now, so nothing is kept. */
  notifications: Record<string, never>;
  timeline: TimelineViewState;
  calendar: CalendarViewState;
  kanban: KanbanViewState;
  roadmap: RoadmapViewState;
  projects: ProjectsViewState;
  people: PeopleViewState;
  agents: AgentsViewState;
  loops: LoopsViewState;
};

/**
 * Default states for each view.
 */
export const DEFAULT_STATES: AllViewStates = {
  notifications: {},
  timeline: {
    scrollLeft: 0,
    collapsedSwimlanes: [],
    mode: 'projects',
  },
  calendar: {
    mode: 'week',
    date: '',
  },
  kanban: {
    scrollLeft: 0,
    scrollTop: 0,
  },
  roadmap: {
    scrollLeft: 0,
    scrollTop: 0,
  },
  projects: {
    selectedProjectId: '',
    tab: 'tasks',
  },
  people: {
    selectedPersonId: '',
  },
  agents: {
    selectedAgentId: '',
  },
  loops: {
    zoom: 1,
    panX: 0,
    panY: 0,
  },
};

export function useViewState(initialView: ViewType = 'timeline', initialStates: AllViewStates = DEFAULT_STATES) {
  // Currently active view
  const [currentView, setCurrentView] = useState<ViewType>(initialView);

  // Per-view session state (stored in memory, not persisted by default)
  const viewStatesRef = useRef<Record<string, Record<string, any>>>({
    notifications: {},
    timeline: { ...DEFAULT_STATES.timeline, ...initialStates.timeline },
    calendar: { ...DEFAULT_STATES.calendar, ...initialStates.calendar },
    kanban: { ...DEFAULT_STATES.kanban, ...initialStates.kanban },
    roadmap: { ...DEFAULT_STATES.roadmap, ...initialStates.roadmap },
    projects: { ...DEFAULT_STATES.projects, ...initialStates.projects },
    people: { ...DEFAULT_STATES.people, ...initialStates.people },
    agents: { ...DEFAULT_STATES.agents, ...initialStates.agents },
    loops: { ...DEFAULT_STATES.loops, ...initialStates.loops },
  });

  useEffect(() => {
    viewStatesRef.current = {
      notifications: {},
      timeline: { ...DEFAULT_STATES.timeline, ...initialStates.timeline },
      calendar: { ...DEFAULT_STATES.calendar, ...initialStates.calendar },
      kanban: { ...DEFAULT_STATES.kanban, ...initialStates.kanban },
      roadmap: { ...DEFAULT_STATES.roadmap, ...initialStates.roadmap },
      projects: { ...DEFAULT_STATES.projects, ...initialStates.projects },
      people: { ...DEFAULT_STATES.people, ...initialStates.people },
      agents: { ...DEFAULT_STATES.agents, ...initialStates.agents },
      loops: { ...DEFAULT_STATES.loops, ...initialStates.loops },
    };
  }, [initialStates]);

  /**
   * Get the current view.
   */
  const getCurrentView = useCallback(() => currentView, [currentView]);

  /**
   * Switch to a different view. Caller should save current state before switching.
   *
   * @param view - Target view (timeline | kanban)
   */
  const switchView = useCallback((view: ViewType) => {
    setCurrentView(view);
  }, []);

  /**
   * Get saved state for a specific view.
   *
   * @param view - View to retrieve state for
   * @returns State object or default if not previously saved
   */
  const getViewState = useCallback(
    (view: ViewType): Record<string, any> => {
      return viewStatesRef.current[view];
    },
    []
  );

  /**
   * Save state for a specific view (called on unmount or before switch).
   *
   * @param view - View to save state for
   * @param state - Partial state to merge with existing
   */
  const saveViewState = useCallback(
    (view: ViewType, state: Record<string, any>) => {
      viewStatesRef.current[view] = {
        ...viewStatesRef.current[view],
        ...state,
      };

      void persistJSONWithElectronMirror(`omvra_viewstate_${view}`, viewStatesRef.current[view]);
    },
    []
  );

  /**
   * Restore state for a specific view from localStorage (if available).
   * Falls back to in-memory state or default if not found.
   *
   * @param view - View to restore state for
   */
  const restoreViewState = useCallback(
    (view: ViewType): Record<string, any> => {
      try {
        const stored = localStorage.getItem(`omvra_viewstate_${view}`);
        if (stored) {
          const parsed = JSON.parse(stored);
          viewStatesRef.current[view] = {
            ...DEFAULT_STATES[view],
            ...parsed,
          };
        }
      } catch (e) {
        // Parse error or storage unavailable; use existing state
      }
      return viewStatesRef.current[view];
    },
    []
  );

  /**
   * Reset a view's state to defaults.
   *
   * @param view - View to reset, or undefined to reset all
   */
  const resetViewState = useCallback((view?: ViewType) => {
    if (view) {
      viewStatesRef.current[view] = { ...DEFAULT_STATES[view] };
    } else {
      viewStatesRef.current = {
        notifications: {},
        timeline: { ...DEFAULT_STATES.timeline },
        calendar: { ...DEFAULT_STATES.calendar },
        kanban: { ...DEFAULT_STATES.kanban },
        roadmap: { ...DEFAULT_STATES.roadmap },
        projects: { ...DEFAULT_STATES.projects },
        people: { ...DEFAULT_STATES.people },
        agents: { ...DEFAULT_STATES.agents },
        loops: { ...DEFAULT_STATES.loops },
      };
    }
  }, []);

  /**
   * Clear localStorage state for a view (for debugging or explicit reset).
   *
   * @param view - View to clear storage for
   */
  const clearStoredViewState = useCallback((view: ViewType) => {
    void deleteStoredValue(`omvra_viewstate_${view}`);
  }, []);

  return {
    // Current view
    currentView,
    getCurrentView,
    switchView,

    // State management
    getViewState,
    saveViewState,
    restoreViewState,
    resetViewState,
    clearStoredViewState,

    // Reference for direct access if needed
    viewStatesRef,
  };
}
