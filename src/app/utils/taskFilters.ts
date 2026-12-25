import type { Person, Task, TaskPriority, TimelineSwimlane } from '../types.ts';
import { getTaskProjectIds } from './roadmap.ts';
import { persistJSONWithElectronMirror } from './storage.ts';
import { filterTasksByArchiveVisibility } from './archiving.ts';
import type { ArchiveVisibility } from './archiving.ts';

export const KANBAN_TASK_FILTERS_STORAGE_KEY = 'omvra.filters.v1';
export const UNASSIGNED_ASSIGNEE_FILTER_VALUE = '__omvra_unassigned__';

export type TaskAssigneeFilterValue =
  | string
  | typeof UNASSIGNED_ASSIGNEE_FILTER_VALUE;

export interface KanbanTaskFilters {
  projectId?: string;
  priority?: TaskPriority;
  assigneeId?: TaskAssigneeFilterValue;
  archiveVisibility?: ArchiveVisibility;
}

export type KanbanTaskFilterKey = keyof KanbanTaskFilters;

export const EMPTY_KANBAN_TASK_FILTERS: KanbanTaskFilters = {};

const TASK_PRIORITIES: readonly TaskPriority[] = ['urgent', 'moderate', 'normal', 'low'];

function isObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function normalizeOptionalString(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed || undefined;
}

function isTaskPriority(value: unknown): value is TaskPriority {
  return typeof value === 'string' && TASK_PRIORITIES.includes(value as TaskPriority);
}

export function isUnassignedAssigneeFilter(value: unknown): value is typeof UNASSIGNED_ASSIGNEE_FILTER_VALUE {
  return value === UNASSIGNED_ASSIGNEE_FILTER_VALUE;
}

export function sanitizeKanbanTaskFilters(
  value: unknown,
  projects: TimelineSwimlane[],
  people: Person[]
): KanbanTaskFilters {
  if (!isObject(value)) return EMPTY_KANBAN_TASK_FILTERS;

  const validProjectIds = new Set(projects.map(project => project.id));
  const validPersonIds = new Set(people.map(person => person.id));
  const projectId = normalizeOptionalString(value.projectId);
  const assigneeId = normalizeOptionalString(value.assigneeId);
  const nextFilters: KanbanTaskFilters = {};

  if (projectId && validProjectIds.has(projectId)) {
    nextFilters.projectId = projectId;
  }

  if (isTaskPriority(value.priority)) {
    nextFilters.priority = value.priority;
  }

  if (isUnassignedAssigneeFilter(assigneeId) || (assigneeId && validPersonIds.has(assigneeId))) {
    nextFilters.assigneeId = assigneeId;
  }

  if (value.archiveVisibility === 'active' || value.archiveVisibility === 'archived' || value.archiveVisibility === 'all') {
    nextFilters.archiveVisibility = value.archiveVisibility;
  }

  return nextFilters;
}

export function persistKanbanTaskFilters(filters: KanbanTaskFilters): void {
  persistJSONWithElectronMirror(KANBAN_TASK_FILTERS_STORAGE_KEY, filters);
}

export function clearKanbanTaskFilter(
  filters: KanbanTaskFilters,
  key: KanbanTaskFilterKey
): KanbanTaskFilters {
  const { [key]: _cleared, ...remainingFilters } = filters;
  return remainingFilters;
}

export function clearAllKanbanTaskFilters(): KanbanTaskFilters {
  return EMPTY_KANBAN_TASK_FILTERS;
}

export function hasActiveKanbanTaskFilters(filters: KanbanTaskFilters): boolean {
  return Boolean(filters.projectId || filters.priority || filters.assigneeId || filters.archiveVisibility);
}

/** The project and assignee a new task needs to show up on the filtered board. */
export function getNewTaskDefaults(filters: KanbanTaskFilters): { projectId?: string; assigneeId?: string } {
  return {
    projectId: filters.projectId,
    assigneeId: isUnassignedAssigneeFilter(filters.assigneeId) ? undefined : filters.assigneeId,
  };
}

export function taskMatchesKanbanFilters(task: Task, filters: KanbanTaskFilters): boolean {
  if (filters.projectId && !getTaskProjectIds(task).includes(filters.projectId)) {
    return false;
  }

  if (filters.priority && (task.priority || 'normal') !== filters.priority) {
    return false;
  }

  if (filters.assigneeId) {
    if (isUnassignedAssigneeFilter(filters.assigneeId)) {
      return !task.assigneeId;
    }

    if (task.assigneeId !== filters.assigneeId) {
      return false;
    }
  }

  return true;
}

export function filterKanbanTasks(tasks: Task[], filters: KanbanTaskFilters): Task[] {
  const visibleTasks = filterTasksByArchiveVisibility(tasks, filters.archiveVisibility ?? 'active');
  if (!filters.projectId && !filters.priority && !filters.assigneeId) return visibleTasks;
  return visibleTasks.filter(task => taskMatchesKanbanFilters(task, filters));
}
