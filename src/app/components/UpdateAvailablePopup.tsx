import { Button } from './ui/button';
import { CheckCircle2, Download, Rocket, X } from 'lucide-react';
import { Dialog, DialogContent, DialogTitle } from './ui/dialog';
import { useAppUpdateState } from '../hooks/useAppUpdateState.ts';
import { parseUpdateReleaseNotes } from '../utils/updateReleaseNotes.ts';

interface UpdateAvailablePopupProps {
  updateChannel: 'stable' | 'rc';
  onUpdateChannelChange: (channel: 'stable' | 'rc') => void;
  onExportWorkspaceBackup: () => Promise<boolean>;
}

export function UpdateAvailablePopup({
  updateChannel,
  onUpdateChannelChange,
  onExportWorkspaceBackup,
}: UpdateAvailablePopupProps) {
  const {
    updateState,
    installBlocked,
    handleCloseUpdate,
    handleUpdatePrimaryAction,
    handleExportBackup,
    handleRemindLater,
    isAvailableDismissedForSession,
  } = useAppUpdateState({
    updateChannel,
    onUpdateChannelChange,
    onExportWorkspaceBackup,
  });

  if (!shouldShowUpdatePopup(updateState, isAvailableDismissedForSession)) {
    return null;
  }

  const highlights = parseUpdateReleaseNotes(updateState.update?.releaseNotes, { maxItems: 3 });
  const title = getPopupTitle(updateState, updateChannel, installBlocked);
  const buttonLabel = getPrimaryButtonLabel(updateState, installBlocked);
  const isBusy = updateState.status === 'downloading';
  const progressPercent = Math.max(0, Math.min(100, updateState.progressPercent ?? 20));
  const isAvailableDialog = updateState.status === 'available' && !installBlocked;
  const isDownloadingDialog = updateState.status === 'downloading';
  const showPrimaryButton = !isDownloadingDialog;

  const handlePrimaryAction = async () => {
    if (installBlocked) {
      await handleExportBackup();
      return;
    }

    await handleUpdatePrimaryAction();
  };

  return (
    <Dialog open>
      <DialogContent
        showClose={false}
        aria-describedby={undefined}
        overlayClassName="z-[90] bg-transparent"
        onEscapeKeyDown={(event) => event.preventDefault()}
        onInteractOutside={(event) => event.preventDefault()}
        className="top-auto left-auto right-6 bottom-[44px] z-[100] w-[288px] max-w-[calc(100vw-2rem)] translate-x-0 translate-y-0 gap-0 overflow-hidden rounded-[24px] border-0 bg-white p-0 shadow-[0px_2px_8px_rgba(0,0,0,0.1),0px_2px_4px_rgba(0,0,0,0.04),0px_1px_2px_rgba(0,0,0,0.06),0px_0px_41px_rgba(0,0,0,0.2)] sm:max-w-none"
      >
        <section className="relative overflow-hidden rounded-[24px] bg-white">
          <DialogTitle className="sr-only">{title}</DialogTitle>

          <div
            aria-hidden="true"
            className="pointer-events-none absolute left-[115px] top-6 h-[329px] w-[344px] -rotate-[105deg] rounded-full bg-[radial-gradient(circle_at_center,rgba(164,180,255,0.32)_0%,rgba(164,180,255,0.16)_38%,rgba(164,180,255,0.06)_58%,rgba(255,255,255,0)_76%)]"
          />

          <Button variant="ghost" size="icon-sm" className="absolute right-3 top-3"
            type="button"
            onClick={() => {
              void handleCloseUpdate();
            }}
            aria-label="Dismiss update"
          >
            <X className="size-4" strokeWidth={1.8} />
          </Button>

          <div className="relative flex flex-col gap-3 p-4">
            <div className="flex flex-col gap-3">
              <div className="flex min-h-4 items-center gap-1">
                {getPopupIcon(updateState, installBlocked)}
                <p className="text-[14px] font-semibold leading-6 text-[var(--omvra-color-text-secondary)]">
                  {title}
                </p>
              </div>

              {isAvailableDialog ? (
                <div className="rounded-[12px] bg-[linear-gradient(135deg,rgba(100,108,169,0.10)_0%,rgba(185,197,255,0.16)_100%)] p-3 text-[12px] leading-4 text-[#525965]">
                  <p className="font-bold text-[var(--omvra-color-text-secondary)]">Changes:</p>
                  <div className="mt-3 space-y-3">
                    {highlights.items.length > 0 ? (
                      <ul className="ml-[18px] list-disc space-y-0.5">
                        {highlights.items.map(item => (
                          <li key={item}>{item}</li>
                        ))}
                      </ul>
                    ) : (
                      <p>{highlights.summary || 'Latest Omvra improvements and update tooling polish.'}</p>
                    )}
                    {highlights.hasMore ? (
                      <p>...and more</p>
                    ) : null}
                  </div>
                </div>
              ) : null}

              {installBlocked ? (
                <div className="rounded-[12px] bg-[linear-gradient(135deg,rgba(100,108,169,0.10)_0%,rgba(185,197,255,0.16)_100%)] p-3 text-[12px] leading-4 text-[#525965]">
                  <p>
                    Your current channel is the {getChannelLabel(updateChannel)} channel.
                  </p>
                  <p className="mt-4">
                    As a consequence, prior to each update you will be asked to save a backup to prevent data-loss.
                  </p>
                </div>
              ) : null}

              {isDownloadingDialog ? (
                <div
                  aria-label={`Download progress ${progressPercent}%`}
                  className="relative h-9 overflow-hidden rounded-[12px] bg-[#aeadb7]"
                >
                  <div
                    className="absolute inset-y-0 left-0 rounded-[12px] bg-[var(--omvra-color-action-primary)]"
                    style={{ width: `${progressPercent}%` }}
                  />
                  <div className="relative flex h-full items-center justify-center">
                    <span className="text-[14px] font-bold leading-5 text-white">{progressPercent}%</span>
                  </div>
                </div>
              ) : null}
            </div>

            {updateState.error ? (
              <p className="text-[11px] leading-4 text-[#c40000]">{updateState.error}</p>
            ) : null}

            {showPrimaryButton ? (
              <Button variant="primary" className="self-center"
                type="button"
                disabled={isBusy}
                onClick={() => {
                  void handlePrimaryAction();
                }}
              >
                {buttonLabel}
              </Button>
            ) : null}

            {isAvailableDialog ? (
              <Button variant="ghost" className="self-center"
                type="button"
                onClick={() => {
                  void handleRemindLater();
                }}
              >
                Remind me later
              </Button>
            ) : null}
          </div>
        </section>
      </DialogContent>
    </Dialog>
  );
}

function shouldShowUpdatePopup(updateState: AppUpdateState, isAvailableDismissedForSession: boolean) {
  return (updateState.status === 'available' && !isAvailableDismissedForSession)
    || updateState.status === 'downloading'
    || updateState.status === 'downloaded';
}

function getPopupTitle(
  updateState: AppUpdateState,
  updateChannel: 'stable' | 'rc',
  installBlocked: boolean,
) {
  if (installBlocked) {
    return 'Data backup';
  }
  if (updateState.status === 'downloaded') {
    return 'Download ready';
  }
  if (updateState.status === 'downloading') {
    return 'Downloading update...';
  }

  return updateState.update?.version
    ? `Version ${updateState.update.version} available`
    : `Update available on ${getChannelLabel(updateChannel)}`;
}

function getPrimaryButtonLabel(updateState: AppUpdateState, installBlocked: boolean) {
  if (installBlocked) return 'Export Backup';
  if (updateState.status === 'downloading') {
    return updateState.progressPercent !== null
      ? `Downloading ${updateState.progressPercent}%`
      : 'Downloading...';
  }
  if (updateState.status === 'downloaded') {
    return 'Restart to install';
  }
  return 'Update Now';
}

function getPopupIcon(updateState: AppUpdateState, installBlocked: boolean) {
  if (installBlocked) return null;
  if (updateState.status === 'downloaded') {
    return <CheckCircle2 className="size-4 text-[var(--omvra-color-text-muted)]" strokeWidth={1.8} />;
  }
  if (updateState.status === 'downloading') {
    return <Download className="size-4 text-[var(--omvra-color-text-muted)]" strokeWidth={1.8} />;
  }
  return <Rocket className="size-4 text-[var(--omvra-color-text-muted)]" strokeWidth={1.8} />;
}

function getChannelLabel(channel: 'stable' | 'rc') {
  return channel === 'rc' ? 'release candidate' : 'stable release';
}
