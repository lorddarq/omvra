export type FolderTone = 'positive' | 'busy' | 'warning' | 'danger';
export type FolderAction = 'open' | 'find' | 'retry' | 'update';

export interface FolderView {
  tone: FolderTone;
  title: string;
  detail: string;
  action: FolderAction;
  /** The words for the notice in the corner, where nothing around them says what they are about. */
  short: string;
  /** Everyday saving, not worth reading out. */
  calm?: boolean;
  hint?: string;
}

const SAFE_HERE = 'Your work is still being saved on this computer.';

/** Drops the parts of a path that say nothing to a person. */
export function folderLabel(path = ''): string {
  const icloud = /\/Library\/Mobile Documents\/com~apple~CloudDocs\/?(.*)$/.exec(path);
  if (icloud) return ['iCloud Drive', ...icloud[1].split('/').filter(Boolean)].join(' / ');
  const service = /\/Library\/CloudStorage\/([^/]+)\/?(.*)$/.exec(path);
  if (service) return [service[1].split('-')[0], ...service[2].split('/').filter(Boolean)].join(' / ');
  return path.split(/[\\/]/).filter(Boolean).slice(-2).join(' / ');
}

const isICloud = (path = '') => /\/Library\/Mobile Documents\//.test(path);

export function dayAndTime(value: string | null | undefined, now = new Date()): string {
  const date = value ? new Date(value) : null;
  if (!date || Number.isNaN(date.getTime())) return '';
  const time = date.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
  const day = (item: Date) => new Date(item.getFullYear(), item.getMonth(), item.getDate()).getTime();
  const daysAgo = Math.round((day(now) - day(date)) / 86_400_000);
  if (daysAgo === 0) return `today at ${time}`;
  if (daysAgo === 1) return `yesterday at ${time}`;
  return `${date.toLocaleDateString(undefined, { day: 'numeric', month: 'long' })} at ${time}`;
}

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** What the person reads about the linked folder. Null when none is linked. */
export function describeFolder(status: WorkspaceFolderStatus | null, now = new Date()): FolderView | null {
  if (!status || status.state === 'not-linked') return null;
  const sync = status.sync;
  // The folder check is newer than the last pass, so a missing folder is said at once.
  const state = status.state !== 'linked' && status.state !== 'newer' ? status.state : sync?.state && sync.state !== 'not-linked' ? sync.state : 'saving';
  const savedAt = dayAndTime(sync?.lastSavedAt, now);
  const loaded = sync?.lastLoaded;
  const lastSaved = savedAt ? `Last saved to the folder ${savedAt}. ` : '';
  const cloud = isICloud(status.path) ? 'iCloud' : 'the folder';
  const place = isICloud(status.path) ? 'iCloud folder' : 'shared folder';
  const damaged = sync?.damagedCopies ? `${sync.damagedCopies === 1 ? 'One copy' : `${sync.damagedCopies} copies`} in the folder can’t be read and ${sync.damagedCopies === 1 ? 'was' : 'were'} skipped. ` : '';

  switch (state) {
    case 'saving':
      return { tone: 'busy', title: 'Saving to folder', detail: 'Your latest changes are saved on this computer and go to the folder next.', action: 'open', short: `Saving to ${place}`, calm: true };
    case 'uploaded':
      if (sync?.safeToSwitch) return { tone: 'positive', title: 'Uploaded, safe to switch', detail: `${damaged}iCloud has all your work up to ${savedAt}.`, action: 'open', short: 'Synced with iCloud', calm: true };
      break;
    case 'waiting':
      return { tone: 'busy', title: `Waiting for ${cloud}`, detail: sync?.loadPending ? 'Your work from the other computer is still arriving. Wait for it before you make changes.' : 'Newer work is downloading. Wait for it before you make changes.', action: 'open', short: `Waiting for ${cloud}` };
    case 'ready': {
      const until = sync?.hold === 'agent' ? 'the agent on this computer has finished' : sync?.hold === 'unsaved' ? 'your unsaved changes are saved' : 'you finish what you are typing';
      return { tone: 'warning', title: 'Newer work is ready', detail: `It loads as soon as ${until}.`, action: 'open', short: 'Newer work is ready' };
    }
    case 'newer':
      return { tone: 'warning', title: 'Update Omvra to use this folder', detail: 'A newer version of Omvra saved this folder. You can read everything, but your changes stay on this computer until you update.', action: 'update', short: 'Update Omvra to sync' };
    case 'full':
    case 'not-enough-space':
      return { tone: 'danger', title: 'No space left in the folder', detail: `${lastSaved}${SAFE_HERE}`, action: 'retry', short: 'Folder is full' };
    case 'read-only':
      return { tone: 'danger', title: 'Omvra cannot save to this folder', detail: `You can open this folder but not change it. ${SAFE_HERE}`, action: 'retry', short: 'Can’t save to folder' };
    case 'not-found':
      return { tone: 'danger', title: 'Folder not found', detail: `It may have been moved, renamed or deleted. ${SAFE_HERE}`, action: 'find', short: 'Folder not found' };
    case 'different-workspace':
      return { tone: 'danger', title: 'This folder holds another workspace', detail: `Unlink it, then link the right one. ${SAFE_HERE}`, action: 'find', short: 'Wrong folder' };
    case 'downloading':
      return { tone: 'busy', title: `Waiting for ${cloud}`, detail: `The folder does not answer yet. ${SAFE_HERE}`, action: 'retry', short: `Waiting for ${cloud}` };
    case 'saved':
    default:
      if (state !== 'saved') return { tone: 'danger', title: 'Omvra cannot use this folder now', detail: `${lastSaved}${SAFE_HERE}`, action: 'retry', short: 'Folder problem' };
  }

  if (sync?.upload === 'uploading') return { tone: 'busy', title: 'Waiting for iCloud', detail: `Your work ${savedAt ? `from ${savedAt} ` : ''}is not uploaded yet. Keep this computer awake and online until it is.`, action: 'open', short: 'Uploading to iCloud', calm: true };
  const mine = !loaded || (sync?.lastSavedAt && sync.lastSavedAt >= loaded.createdAt);
  const newest = mine ? capital(savedAt) : `Up to date with ${loaded.computer || 'your other computer'}, ${dayAndTime(loaded.createdAt, now)}`;
  return {
    tone: 'positive', title: 'Saved to folder', detail: `${damaged}${newest || 'Everything is in the folder.'}`, action: 'open', short: `Saved to ${place}`, calm: true,
    hint: 'Omvra cannot see whether this folder has finished uploading. Check that service’s own app before you switch computers.',
  };
}

const FIELD_NAMES: Record<string, string> = { notes: 'Description', text: 'Text', content: 'Comment' };

export function fieldLabel(field: string): string {
  return FIELD_NAMES[field] ?? capital(field.replace(/([A-Z])/g, ' $1').toLowerCase());
}

export function countsLabel(counts: WorkspaceCounts): string {
  const one = (count: number, name: string) => `${count} ${name}${count === 1 ? '' : 's'}`;
  return [one(counts.tasks, 'task'), one(counts.projects, 'project'), ...(counts.milestones ? [one(counts.milestones, 'milestone')] : [])].join(', ');
}
