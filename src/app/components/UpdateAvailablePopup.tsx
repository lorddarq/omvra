import { useEffect, useState, type ReactNode } from 'react';
import { CircleCheck, FolderOpen, RefreshCw, TriangleAlert, WandSparkles, X } from 'lucide-react';
import { useAppUpdateState } from '../hooks/useAppUpdateState.ts';
import { parseReleaseNotes, pickHighlights, releasePageUrl } from '../utils/updateReleaseNotes.ts';
import { DialogSurface } from './dialogs/DialogSurface';
import { ReleaseNoteList } from './ReleaseNotes';
import { Button } from './ui/button';
import { Dialog, DialogTitle } from './ui/dialog';

interface UpdateAvailablePopupProps {
  updateChannel: 'stable' | 'rc';
  onUpdateChannelChange: (channel: 'stable' | 'rc') => void;
  onExportWorkspaceBackup: () => Promise<boolean>;
}

/** The update card in the corner. It never blocks the app or takes the keyboard while someone is working. */
export function UpdateAvailablePopup({ updateChannel, onUpdateChannelChange, onExportWorkspaceBackup }: UpdateAvailablePopupProps) {
  const {
    updateState, installBlocked, isAvailableDismissedForSession,
    handleCloseUpdate, handleDismissUpdate, handleDownloadUpdate, handleUpdatePrimaryAction, handleExportBackup, handleRemindLater,
  } = useAppUpdateState({ updateChannel, onUpdateChannelChange, onExportWorkspaceBackup });
  const { status } = updateState;

  // The same error state is used when a check fails. Only a failed download is shown here.
  const [downloading, setDownloading] = useState(false);
  useEffect(() => {
    if (status === 'downloading') setDownloading(true);
    else if (status !== 'error') setDownloading(false);
  }, [status]);

  const close = () => { void handleCloseUpdate(); };
  const closeButton = <Button variant="ghost" size="icon-sm" type="button" onClick={close} aria-label="Dismiss update"><X strokeWidth={1.5} /></Button>;

  if (status === 'downloading') {
    const percent = Math.max(0, Math.min(100, updateState.progressPercent ?? 0));
    return (
      <UpdateCard tint="none" title="Downloading update" hideTitle>
        <div role="progressbar" aria-label="Downloading update" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} className="relative h-9 overflow-hidden rounded-xl bg-[var(--omvra-color-feedback-warning-surface)] text-[13px] font-medium">
          <DownloadLabel percent={percent} className="text-[var(--omvra-color-text-primary)]" />
          <div aria-hidden="true" className="absolute inset-0 bg-[var(--omvra-color-action-primary)] text-white" style={{ clipPath: `inset(0 ${100 - percent}% 0 0)` }}><DownloadLabel percent={percent} /></div>
        </div>
      </UpdateCard>
    );
  }
  if (status === 'error' && downloading) {
    return (
      <UpdateCard tint="warning" title="The update didn’t download" icon={<TriangleAlert className="text-[var(--omvra-color-feedback-warning)]" />} onClose={() => void handleDismissUpdate()}>
        <p>Check your internet connection, then try again.</p>
        {updateState.error && <p className="break-words [overflow-wrap:anywhere]">{updateState.error}</p>}
        <p>Then try again.</p>
        <div className="flex justify-end gap-2 pt-1">
          <Button variant="ghost" type="button" onClick={() => void handleDismissUpdate()}>Cancel</Button>
          <Button variant="secondary" type="button" onClick={() => void handleDownloadUpdate()}>Retry</Button>
        </div>
      </UpdateCard>
    );
  }
  if (installBlocked && (status === 'available' || status === 'downloaded')) {
    return (
      <UpdateCard tint="info" title="Data backup" icon={<FolderOpen className="text-[var(--omvra-color-feedback-info)]" />} action={closeButton} onClose={close}>
        <p>You get updates from the {updateChannel === 'rc' ? 'early versions' : 'stable releases'} channel.</p>
        <p>Save a backup before each update, so you can always go back.</p>
        <Button variant="secondary" type="button" className="w-full" onClick={() => void handleExportBackup()}>Export backup</Button>
      </UpdateCard>
    );
  }
  if (status === 'downloaded') {
    return (
      <UpdateCard tint="positive" title="Update ready" icon={<CircleCheck className="text-[var(--omvra-color-feedback-positive)]" />} action={closeButton} onClose={close}>
        <p>Your update was downloaded. Restart to apply it.</p>
        <Button variant="confirm" type="button" className="w-full" onClick={() => void handleUpdatePrimaryAction()}>Restart to install</Button>
      </UpdateCard>
    );
  }
  if (status !== 'available' || isAvailableDismissedForSession) return null;

  const version = updateState.update?.version;
  const highlights = pickHighlights(parseReleaseNotes(updateState.update?.releaseNotes));
  return (
    <UpdateCard
      tint="warning"
      title="Update available!"
      icon={<WandSparkles className="text-[var(--omvra-color-text-accent)]" />}
      action={<Button variant="ghost" size="sm" type="button" className="text-[var(--omvra-color-text-accent)]" onClick={() => void handleRemindLater()}>Skip</Button>}
      onClose={close}
    >
      {version && <p>Version {version}</p>}
      {highlights.length > 0 ? <ReleaseNoteList notes={highlights} /> : <p>Improvements and fixes.</p>}
      {version && <Button variant="link" type="button" className="-ml-1.5 self-start justify-self-start" onClick={() => void window.electron?.openExternal?.(releasePageUrl(version))}>See all changes</Button>}
      <Button variant="primary" type="button" className="w-full" onClick={() => { setDownloading(true); void handleUpdatePrimaryAction(); }}>Update now</Button>
    </UpdateCard>
  );
}

interface UpdateCardProps {
  tint: 'info' | 'positive' | 'warning' | 'none';
  title: string;
  hideTitle?: boolean;
  icon?: ReactNode;
  action?: ReactNode;
  onClose?: () => void;
  children: ReactNode;
}

function UpdateCard({ tint, title, hideTitle, icon, action, onClose, children }: UpdateCardProps) {
  return (
    <Dialog open modal={false} onOpenChange={open => { if (!open) onClose?.(); }}>
      <DialogSurface
        tint={tint}
        aria-describedby={undefined}
        onOpenAutoFocus={event => event.preventDefault()}
        onInteractOutside={event => event.preventDefault()}
        className="bottom-11 left-auto right-6 top-auto z-[100] w-72 translate-x-0 translate-y-0 gap-3 p-4 text-xs leading-4 text-[var(--omvra-color-text-secondary)]"
      >
        <div className={hideTitle ? 'sr-only' : 'flex min-h-6 items-center gap-2 [&>svg]:size-5 [&>svg]:shrink-0'}>
          {icon}
          <DialogTitle className="min-w-0 flex-1 text-[13px] font-medium leading-5 text-[var(--omvra-color-text-body)]">{title}</DialogTitle>
          {action}
        </div>
        {children}
      </DialogSurface>
    </Dialog>
  );
}

function DownloadLabel({ percent, className = '' }: { percent: number; className?: string }) {
  return <span className={`flex h-full items-center gap-2 px-3 ${className}`}><RefreshCw className="size-4" aria-hidden="true" />Downloading update…<span className="ml-auto tabular-nums">{percent}%</span></span>;
}
