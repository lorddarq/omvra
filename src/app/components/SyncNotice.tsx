import { useEffect, useRef } from 'react';
import { toast } from 'sonner';
import { setChoosingVersions, useDataFolder } from '../hooks/useDataFolder';
import { useUiLayoutStore } from '../store/uiLayoutStore';
import { createSyncNotices, type SyncNotice as Notice } from '../utils/syncNotice';
import { FolderStateIcon } from './FolderStateIcon';

const ID = 'data-folder-sync';

/** Says in the corner when the workspace syncs. Settings always shows the full status. */
export function SyncNotice() {
  const { status } = useDataFolder();
  const { openPreferences } = useUiLayoutStore();
  const openSettings = useRef(openPreferences);
  openSettings.current = openPreferences;
  const notices = useRef<ReturnType<typeof createSyncNotices> | null>(null);

  useEffect(() => {
    let isHiding = false;
    const controller = createSyncNotices({
      show: (notice, duration) => { isHiding = false; toast(titleOf(notice), {
        id: ID,
        duration,
        description: notice.description,
        icon: <FolderStateIcon tone={notice.tone} />,
        closeButton: true,
        action: actionOf(notice, () => openSettings.current('data')),
        // Sonner also calls this when the app itself takes the notice away.
        onDismiss: () => { if (!isHiding) controller.close(); },
      }); },
      hide: () => { isHiding = true; toast.dismiss(ID); },
    });
    notices.current = controller;
    return () => { controller.stop(); notices.current = null; };
  }, []);

  useEffect(() => { notices.current?.update(status); }, [status]);

  return null;
}

/** Saving happens all day, so screen readers skip it. They do hear about problems. */
const titleOf = ({ kind, title }: Notice) => (kind === 'working' || kind === 'done' ? <span aria-hidden="true">{title}</span> : title);

function actionOf({ kind }: Notice, openSettings: () => void) {
  // Stays open behind the dialog, for when someone closes that without choosing.
  if (kind === 'choice') return { label: 'Choose', onClick: (event: React.MouseEvent) => { event.preventDefault(); setChoosingVersions(true); } };
  if (kind === 'problem') return { label: 'Open settings', onClick: openSettings };
  return undefined;
}
