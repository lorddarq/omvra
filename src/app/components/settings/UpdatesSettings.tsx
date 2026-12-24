import { useAppUpdateState } from '../../hooks/useAppUpdateState.ts';
import { parseUpdateReleaseNotes } from '../../utils/updateReleaseNotes.ts';
import { Button } from '../ui/button';
import { SettingsCard, SettingsPage } from './SettingsLayout';

type UpdateChannel = 'stable' | 'rc';

interface UpdatesSettingsProps {
  updateChannel: UpdateChannel;
  onUpdateChannelChange: (channel: UpdateChannel) => void;
  onExportWorkspaceBackup: () => Promise<boolean>;
}

const CHANNELS: Array<[UpdateChannel, string]> = [['stable', 'Stable releases'], ['rc', 'Release candidates']];

export function UpdatesSettings({ updateChannel, onUpdateChannelChange, onExportWorkspaceBackup }: UpdatesSettingsProps) {
  const {
    updateState, backupExportedAt, installBlocked,
    handleCheckForUpdates, handleDownloadUpdate, handleDismissUpdate, handleInstallUpdate, handleExportBackup, handleUpdateChannelSelect,
  } = useAppUpdateState({ updateChannel, onUpdateChannelChange, onExportWorkspaceBackup });
  const { status, update, error } = updateState;
  const canDownload = status === 'available';
  const canInstall = status === 'downloaded';
  const notes = parseUpdateReleaseNotes(update?.releaseNotes, { maxItems: 4 });

  return (
    <SettingsPage title="Updates" description="Check if there is a new version available to download.">
      <SettingsCard title="Release channel">
        <div className="settings-list" role="radiogroup" aria-label="Release channel">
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
        {(notes.summary || notes.items.length > 0) && (
          <div className="omvra-hint space-y-2">
            {notes.summary && !notes.items.includes(notes.summary) && <p>{notes.summary}</p>}
            {notes.items.length > 0 && <ul className="ml-[18px] list-disc space-y-1">{notes.items.map(item => <li key={item}>{item}</li>)}</ul>}
            {notes.hasMore && <p>There is more in the full release notes.</p>}
          </div>
        )}
        {error && <p role="alert" className="settings-error">{error}</p>}
        {installBlocked && <p className="omvra-notice omvra-notice--sm omvra-tone-warning">Export a backup before installing this release candidate.</p>}
        {backupExportedAt && <p className="omvra-notice omvra-notice--sm omvra-tone-positive">Backup exported for this update.</p>}
      </SettingsCard>
    </SettingsPage>
  );
}

function getUpdateTitle({ packaged, supported, unsupportedReason, status, progressPercent }: AppUpdateState) {
  if (!packaged) return 'Packaged builds only';
  if (!supported) return unsupportedReason === 'updater-unavailable' ? 'Updater failed to load' : 'Updater unavailable';
  switch (status) {
    case 'downloaded': return 'Ready to install';
    case 'available': return 'Update available';
    case 'downloading': return progressPercent === null ? 'Downloading' : `Downloading ${progressPercent}%`;
    case 'error': return 'Update issue';
    case 'checking': return 'Checking…';
    case 'not-available': return 'Up to date';
    default: return 'Not checked';
  }
}

function getUpdateSummary(updateState: AppUpdateState) {
  if (!updateState.packaged) {
    return 'Auto-update checks run only in packaged Omvra builds.';
  }

  if (!updateState.supported) {
    const details = updateState.unsupportedDetails?.trim();
    return updateState.unsupportedReason === 'updater-unavailable'
      ? details
        ? `This packaged Omvra build could not load electron-updater: ${details}`
        : 'This packaged Omvra build could not load electron-updater.'
      : 'Auto-update checks are unavailable in this build.';
  }

  switch (updateState.status) {
    case 'checking':
      return 'Checking GitHub Releases for a newer Omvra build.';
    case 'available':
      return updateState.requiresBackup
        ? 'A release candidate is available. Export a backup before installing it.'
        : 'A newer stable build is available to download.';
    case 'downloading':
      return 'Downloading the update package in the background.';
    case 'downloaded':
      return updateState.requiresBackup
        ? 'The release candidate is ready. Export a backup, then restart to install.'
        : 'The update is ready. Restart Omvra to install it.';
    case 'not-available':
      return 'This Omvra build is up to date for the selected channel.';
    case 'error':
      if (/code signature|did not pass validation|code requirement/i.test(updateState.error || '')) {
        return 'The downloaded macOS build failed code-signature validation. Rebuild and republish the signed release artifact before retrying this update.';
      }
      if (updateState.update) {
        return 'The downloaded update could not be installed. You can retry the install after the release artifact or installer issue is fixed.';
      }
      return 'The update check hit an error. You can retry from here.';
    default:
      return 'Choose stable releases or release candidates, then check for updates when needed.';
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
