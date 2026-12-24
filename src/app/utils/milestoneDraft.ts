import type { ProjectMilestone, Task } from '../types.ts';
import { getMilestoneProjectIds, getTasksForMilestone } from '../domain/roadmap.ts';

export interface MilestoneFields {
  title: string;
  color: string;
  startDate: string;
  endDate: string;
  projectIds: string[];
  notes: string;
}

/**
 * What the person changed, kept apart from the milestone itself. The milestone can
 * change while the editor is open, so the two are only joined for showing and saving.
 */
export interface MilestoneDraft {
  /** The values when the editor opened. */
  opened: MilestoneFields;
  edits: Partial<MilestoneFields>;
  /** The saved value of each edited field when its editing began. */
  editedFrom: Partial<MilestoneFields>;
  linked: string[];
  unlinked: string[];
}

const FIELD_NAMES: Record<keyof MilestoneFields, string> = {
  title: 'name', color: 'color', startDate: 'start date', endDate: 'end date', projectIds: 'projects', notes: 'goals',
};
const FIELD_KEYS = Object.keys(FIELD_NAMES) as Array<keyof MilestoneFields>;
const same = (left: unknown, right: unknown) => JSON.stringify(left) === JSON.stringify(right);

export function getMilestoneFields(milestone: ProjectMilestone, fallbackColor: string): MilestoneFields {
  return {
    title: milestone.title || '',
    color: milestone.color || fallbackColor,
    startDate: milestone.startDate || '',
    endDate: milestone.endDate || '',
    projectIds: getMilestoneProjectIds(milestone),
    notes: milestone.notes || '',
  };
}

export function createMilestoneDraft(opened: MilestoneFields): MilestoneDraft {
  return { opened, edits: {}, editedFrom: {}, linked: [], unlinked: [] };
}

export function editMilestoneField<K extends keyof MilestoneFields>(
  draft: MilestoneDraft, saved: MilestoneFields, key: K, value: MilestoneFields[K],
): MilestoneDraft {
  return {
    ...draft,
    edits: { ...draft.edits, [key]: value },
    editedFrom: { ...draft.editedFrom, [key]: key in draft.editedFrom ? draft.editedFrom[key] : saved[key] },
  };
}

export function linkDraftTasks(draft: MilestoneDraft, taskIds: string[]): MilestoneDraft {
  return {
    ...draft,
    linked: [...new Set([...draft.linked, ...taskIds])],
    unlinked: draft.unlinked.filter(id => !taskIds.includes(id)),
  };
}

export function unlinkDraftTask(draft: MilestoneDraft, taskId: string): MilestoneDraft {
  return {
    ...draft,
    linked: draft.linked.filter(id => id !== taskId),
    unlinked: [...new Set([...draft.unlinked, taskId])],
  };
}

export function getDraftFields(draft: MilestoneDraft, saved: MilestoneFields): MilestoneFields {
  return { ...saved, ...draft.edits };
}

export function getDraftTaskIds(draft: MilestoneDraft, milestone: ProjectMilestone | null, tasks: Task[]): string[] {
  const saved = milestone ? getTasksForMilestone(milestone, tasks).map(task => task.id) : [];
  const known = new Set(tasks.map(task => task.id));
  return [...new Set([...saved, ...draft.linked])].filter(id => known.has(id) && !draft.unlinked.includes(id));
}

export function hasDraftChanges(draft: MilestoneDraft): boolean {
  return Object.keys(draft.edits).length > 0 || draft.linked.length > 0 || draft.unlinked.length > 0;
}

/** Fields that changed elsewhere while the editor was open. `clashes` are the ones the person also edited. */
export function getOutsideChanges(draft: MilestoneDraft, saved: MilestoneFields): {
  updated: Array<keyof MilestoneFields>;
  clashes: Array<keyof MilestoneFields>;
} {
  const clashes = FIELD_KEYS.filter(key => key in draft.edits
    && !same(saved[key], draft.editedFrom[key]) && !same(saved[key], draft.edits[key]));
  const updated = FIELD_KEYS.filter(key => !(key in draft.edits) && !same(saved[key], draft.opened[key]));
  return { updated, clashes };
}

/** Gives up the person's own version of these fields and shows the saved one. */
export function takeSavedFields(draft: MilestoneDraft, saved: MilestoneFields, keys: Array<keyof MilestoneFields>): MilestoneDraft {
  const without = (values: Partial<MilestoneFields>) => Object.fromEntries(
    Object.entries(values).filter(([key]) => !keys.includes(key as keyof MilestoneFields)),
  ) as Partial<MilestoneFields>;
  return {
    ...draft,
    edits: without(draft.edits),
    editedFrom: without(draft.editedFrom),
    opened: { ...draft.opened, ...Object.fromEntries(keys.map(key => [key, saved[key]])) },
  };
}

export function listFieldNames(keys: Array<keyof MilestoneFields>): string {
  const names = keys.map(key => FIELD_NAMES[key]);
  return names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}
