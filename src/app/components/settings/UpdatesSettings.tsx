import { useAppUpdateState } from '../../hooks/useAppUpdateState.ts';
import { parseReleaseNotes } from '../../utils/updateReleaseNotes.ts';
import { ReleaseNoteList } from '../ReleaseNotes';
import { Button } from '../ui/button';
import { SettingsCard, SettingsPage } from './SettingsLayout';

type UpdateChannel = 'stable' | 'rc';

interface UpdatesSettingsProps {
  updateChannel: UpdateChannel;
  onUpdateChannelChange: (channel: UpdateChannel) => void;
  onExportWorkspaceBackup: () => Promise<boolean>;
}

const CHANNELS: Array<[UpdateChannel, string]> = [['stable', 'Stable releases'], ['rc', 'Early versions']];

export function UpdatesSettings({ updateChannel, onUpdateChannelChange, onExportWorkspaceBackup }: UpdatesSettingsProps) {
  const {
    updateState, backupExportedAt, installBlocked,
    handleCheckForUpdates, handleDownloadUpdate, handleDismissUpdate, handleInstallUpdate, handleExportBackup, handleUpdateChannelSelect,
  } = useAppUpdateState({ updateChannel, onUpdateChannelChange, onExportWorkspaceBackup });
  const { status, update, error } = updateState;
  const canDownload = status === 'available';
  const canInstall = status === 'downloaded';
  const sections = parseReleaseNotes(update?.releaseNotes);

  return (
    <SettingsPage title="Updates" description="See if there is a new version of Omvra.">
      <SettingsCard title="Which updates you get">
        <div className="settings-list" role="radiogroup" aria-label="Which updates you get">
          {CHANNELS.map(([channel, label]) => (
            <label key={channel} className="settings-list-row">
              <input type="radio" name="update-channel" className="omvra-radio" checked={updateChannel === channel} onChange={() => handleUpdateChannelSelect(channel)} />
              <span>{label}</span>
            </label>
          ))}
        </div>
      </SettingsCard>

      <SettingsCard
        tone="plain"
        title={getUpdateTitle(updateState)}
        description={<span role="status">{getUpdateSummary(updateState)}</span>}
        control={<Button type="button" variant="tertiary" disabled={status === 'checking' || !updateState.supported} onClick={() => { void handleCheckForUpdates(); }}>{status === 'checking' ? 'Checking…' : 'Check now'}</Button>}
        actions={(canDownload || canInstall || status === 'error') && (
          <>
            <Button type="button" variant="tertiary" onClick={() => { void handleDismissUpdate(); }}>Later</Button>
            {(canDownload || canInstall) && <Button type="button" variant="tertiary" onClick={() => { void handleExportBackup(); }}>Export backup</Button>}
            {canDownload && <Button type="button" variant="primary" onClick={() => { void handleDownloadUpdate(); }}>Download</Button>}
            {canInstall && <Button type="button" variant="primary" disabled={installBlocked} onClick={() => { void handleInstallUpdate(); }}>Restart and install</Button>}
          </>
        )}
      >
        {update && <p className="omvra-hint">Version {update.version}{update.releaseDate ? ` · ${formatUpdateDate(update.releaseDate)}` : ''}</p>}
        {sections.map(({ title, notes }, index) => (
          <section key={title ?? index} className="omvra-hint space-y-1.5">
            {title && <h5 className="font-medium text-[var(--omvra-color-text-heading)]">{title}</h5>}
            <ReleaseNoteList notes={notes} />
          </section>
        ))}
        {error && <p role="alert" className="settings-error">{error}</p>}
        {installBlocked && <p className="omvra-notice omvra-notice--sm omvra-tone-warning">Save a backup before you install this early version.</p>}
        {backupExportedAt && <p className="omvra-notice omvra-notice--sm omvra-tone-positive">Backup saved for this update.</p>}
      </SettingsCard>
    </SettingsPage>
  );
}

function getUpdateTitle({ packaged, supported, unsupportedReason, status, progressPercent }: AppUpdateState) {
  if (!packaged) return 'Not available here';
  if (!supported) return unsupportedReason === 'updater-unavailable' ? 'Updates aren’t working' : 'Updates aren’t available';
  switch (status) {
    case 'downloaded': return 'Ready to install';
    case 'available': return 'Update available';
    case 'downloading': return progressPercent === null ? 'Downloading' : `Downloading ${progressPercent}%`;
    case 'error': return 'Something went wrong';
    case 'checking': return 'Checking…';
    case 'not-available': return 'Up to date';
    default: return 'Not checked';
  }
}

function getUpdateSummary(updateState: AppUpdateState) {
  if (!updateState.packaged) {
    return 'Updates work only in the installed Omvra app.';
  }

  if (!updateState.supported) {
    const details = updateState.unsupportedDetails?.trim();
    return updateState.unsupportedReason === 'updater-unavailable'
      ? details
        ? `Omvra couldn’t start its updater. Download the latest version from the Omvra website instead. Details: ${details}`
        : 'Omvra couldn’t start its updater. Download the latest version from the Omvra website instead.'
      : 'This version of Omvra can’t check for updates.';
  }

  switch (updateState.status) {
    case 'checking':
      return 'Looking for a newer version of Omvra.';
    case 'available':
      return updateState.requiresBackup
        ? 'An early version is available. Save a backup before you install it.'
        : 'A new version is ready to download.';
    case 'downloading':
      return 'Downloading in the background. You can keep working.';
    case 'downloaded':
      return updateState.requiresBackup
        ? 'The early version is ready. Save a backup, then restart to install it.'
        : 'The update is ready. Restart Omvra to install it.';
    case 'not-available':
      return 'You have the latest version.';
    case 'error':
      if (/code signature|did not pass validation|code requirement/i.test(updateState.error || '')) {
        return 'macOS couldn’t confirm that this download is genuine, so Omvra didn’t install it. Please report this from Settings → About.';
      }
      if (updateState.update) {
        return 'The update couldn’t be installed. Try again, or report it from Settings → About if it keeps happening.';
      }
      return 'Omvra couldn’t check for updates. Check your internet connection and try again.';
    default:
      return 'Choose which updates you get, then check for a new version.';
  }
}

function formatUpdateDate(value: string) {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}
