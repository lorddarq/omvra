import { toast } from 'sonner';
import {
  MILESTONES_KEY,
  PEOPLE_KEY,
  STATUS_COLUMNS_KEY,
  SWIMLANES_KEY,
  TASKS_KEY,
  type WorkspaceConflict,
} from './workspaceChangeTracker.ts';

const SAVE_FAILED_ID = 'workspace-save-failed';
const RECORD_LABELS: Record<string, string> = {
  [TASKS_KEY]: 'task',
  [SWIMLANES_KEY]: 'project',
  [PEOPLE_KEY]: 'person',
  [MILESTONES_KEY]: 'milestone',
  [STATUS_COLUMNS_KEY]: 'column',
};
const FIELD_LABELS: Record<string, string> = {
  title: 'title', name: 'name', notes: 'description', status: 'status', startDate: 'start date', endDate: 'end date',
  assigneeId: 'assignee', projectIds: 'projects', dependencyIds: 'dependencies', comments: 'comments',
  attachments: 'attachments', milestoneId: 'milestone', linkedTaskIds: 'linked tasks', priority: 'priority',
};

// These stay on screen until they are resolved: they are the only sign that work is not saved.
const LASTING = { duration: Infinity, dismissible: false } as const;

let isSaveFailedShown = false;

export function showSaveFailed(retry: () => void): void {
  isSaveFailedShown = true;
  toast.error('Your latest changes are not saved', {
    ...LASTING,
    id: SAVE_FAILED_ID,
    description: 'Omvra could not write to your workspace. Your changes are still here. Check that the disk has space, then try again.',
    action: { label: 'Try again', onClick: event => { event.preventDefault(); retry(); } },
  });
}

export function clearSaveFailed(): void {
  if (!isSaveFailedShown) return;
  isSaveFailedShown = false;
  toast.dismiss(SAVE_FAILED_ID);
}

export function showLoadFailed(): void {
  toast.error('Omvra could not read your workspace', {
    ...LASTING,
    id: 'workspace-load-failed',
    description: 'Nothing was changed. Changes you make now will not be saved until the workspace loads.',
    action: { label: 'Reload', onClick: () => window.location.reload() },
  });
}

export function showConflict(conflict: WorkspaceConflict, name: string, actions: { keepMine: () => void; useStored: () => void }): void {
  const record = RECORD_LABELS[conflict.key] ?? 'item';
  const fields = [...new Set(conflict.fields.map(field => FIELD_LABELS[field] ?? 'other details'))].join(', ');
  const copy = {
    changed: { description: `The ${fields} changed while you were editing. Your version is not saved yet.`, mine: 'Keep mine', stored: 'Use theirs' },
    deleted: { description: `This ${record} was deleted while you were editing it.`, mine: 'Restore it', stored: 'Delete it' },
    'changed-before-delete': { description: `This ${record} changed before you deleted it.`, mine: 'Delete anyway', stored: 'Keep it' },
  }[conflict.reason];
  toast.warning(`“${name}” was also changed by an agent or another window`, {
    ...LASTING,
    id: `workspace-conflict:${conflict.key}:${conflict.id}`,
    description: copy.description,
    action: { label: copy.mine, onClick: actions.keepMine },
    cancel: { label: copy.stored, onClick: actions.useStored },
  });
}
