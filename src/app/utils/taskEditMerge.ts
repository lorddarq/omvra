import type { Task } from '../types.ts';
import { normalizeTaskDateRangeForSave } from './date.ts';
import { getTaskProjectIds } from './roadmap.ts';
import { normalizeTaskNotesForSave } from './taskNotes.ts';

const isSame = (left: unknown, right: unknown) => JSON.stringify(left) === JSON.stringify(right);

/** The values the task form saves when nobody touches it. */
function toUntouchedForm(task: Task): Partial<Task> {
  return {
    ...task,
    title: task.title.trim(),
    notes: normalizeTaskNotesForSave(task.notes || ''),
    size: task.size || 'm',
    complexity: task.complexity || 'medium',
    priority: task.priority || 'normal',
    blocked: Boolean(task.blocked),
    projectIds: getTaskProjectIds(task),
    dependencyIds: task.dependencyIds || [],
    attachments: task.attachments || [],
    repositoryFolder: task.repositoryFolder?.trim() || undefined,
    ...normalizeTaskDateRangeForSave(task.startDate || '', task.endDate || ''),
  };
}

/** Keeps only the fields the person edited, so a long-open form cannot undo newer work. */
export function getEditedTaskFields(formData: Partial<Task>, opened: Task | null | undefined): Partial<Task> {
  if (!opened) return formData;
  const untouched = toUntouchedForm(opened) as Record<string, unknown>;
  return Object.fromEntries(
    Object.entries(formData).filter(([field, value]) => field === 'id' || !isSame(value, untouched[field]))
  ) as Partial<Task>;
}

/** Edited fields that someone else also changed after the form was opened. */
export function getOverwrittenTaskFields(edited: Partial<Task>, opened: Task, current: Task): string[] {
  const before = toUntouchedForm(opened) as Record<string, unknown>;
  const after = toUntouchedForm(current) as Record<string, unknown>;
  return Object.keys(edited).filter(field => (
    field !== 'id' && !isSame(before[field], after[field]) && !isSame((edited as Record<string, unknown>)[field], after[field])
  ));
}

const FIELD_LABELS: Record<string, string> = {
  title: 'Title', notes: 'Description', status: 'Status', startDate: 'Start date', endDate: 'End date',
  assigneeId: 'Assignee', collaboration: 'Contributors', projectIds: 'Projects', dependencyIds: 'Dependencies',
  attachments: 'Attachments', milestoneId: 'Milestone', priority: 'Priority', blocked: 'Blocked',
};

export function describeTaskFields(fields: string[]): string {
  return [...new Set(fields.map(field => FIELD_LABELS[field] ?? 'Other details'))].join(', ');
}
