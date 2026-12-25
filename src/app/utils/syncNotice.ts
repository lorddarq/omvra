import { describeFolder, type FolderTone } from './dataFolder.ts';

export interface SyncNotice {
  /** `working` and `done` are everyday saving. The others need the person, so they stay until solved or closed. */
  kind: 'working' | 'done' | 'waiting' | 'problem' | 'choice';
  tone: FolderTone;
  title: string;
  description?: string;
}

/** A save that is over sooner than this shows nothing. */
export const NOTICE_DELAY_MS = 800;
/** Without a connection an upload can take hours, so the notice does not wait for it. */
export const WORKING_LIMIT_MS = 10_000;
export const DONE_MS = 4_000;

export function readSyncNotice(status: WorkspaceFolderStatus | null): SyncNotice | null {
  const view = describeFolder(status);
  if (!view) return null;
  const choices = status?.sync?.choices ?? 0;
  if (choices > 0) return { kind: 'choice', tone: 'warning', title: `${choices} ${choices === 1 ? 'text needs' : 'texts need'} your choice`, description: `${choices === 1 ? 'It was' : 'They were'} changed on both computers. Choose which version to keep.` };
  if (view.tone === 'positive') return { kind: 'done', tone: view.tone, title: view.short };
  if (view.tone === 'busy' && view.calm) return { kind: 'working', tone: view.tone, title: view.short };
  return { kind: view.tone === 'busy' ? 'waiting' : 'problem', tone: view.tone, title: view.title, description: view.detail };
}

interface SyncNoticeScreen {
  /** Shows the notice, or changes the one on screen. It closes by itself after `duration`. */
  show: (notice: SyncNotice, duration: number) => void;
  hide: () => void;
}

/** Decides when the one sync notice is on screen. */
export function createSyncNotices({ show, hide }: SyncNoticeScreen) {
  let notice: SyncNotice | null = null;
  let key = '';
  let isVisible = false;
  /** The person saw something about this sync and did not close it, so they also see how it ended. */
  let wasSeen = false;
  let isClosed = false;
  let delay: ReturnType<typeof setTimeout> | undefined;
  let limit: ReturnType<typeof setTimeout> | undefined;

  const stopTimers = () => { clearTimeout(delay); clearTimeout(limit); delay = undefined; limit = undefined; };
  const remove = () => { if (isVisible) { isVisible = false; hide(); } };
  const present = () => {
    delay = undefined;
    if (!notice) return;
    isVisible = true;
    wasSeen = true;
    show(notice, Infinity);
    if (notice.kind === 'working') limit ??= setTimeout(remove, WORKING_LIMIT_MS);
    else { clearTimeout(limit); limit = undefined; }
  };

  return {
    update(status: WorkspaceFolderStatus | null) {
      const next = readSyncNotice(status);
      const nextKey = next ? `${next.kind}:${next.title}` : '';
      if (nextKey === key) return;
      const previous = notice;
      notice = next;
      key = nextKey;

      if (!next || next.kind === 'done') {
        const showsEnd = Boolean(next && wasSeen && !isClosed);
        stopTimers();
        wasSeen = false;
        isClosed = false;
        if (next && showsEnd) { isVisible = false; show(next, DONE_MS); }
        else remove();
        return;
      }
      // Saving and uploading are one sync. Anything else is news, also after the last notice was closed.
      const isSameSync = next.kind === 'working' && previous?.kind === 'working';
      if (!isSameSync) isClosed = false;
      if (isVisible) present();
      else if (!isSameSync && !delay) delay = setTimeout(present, NOTICE_DELAY_MS);
    },
    /** The person closed the notice. */
    close() {
      stopTimers();
      isVisible = false;
      isClosed = true;
    },
    stop() {
      stopTimers();
      remove();
    },
  };
}
