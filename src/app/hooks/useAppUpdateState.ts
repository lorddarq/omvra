import { useEffect, useState } from 'react';

interface UseAppUpdateStateOptions {
  updateChannel: 'stable' | 'rc';
  onUpdateChannelChange: (channel: 'stable' | 'rc') => void;
  onExportWorkspaceBackup: () => Promise<boolean>;
}

const INITIAL_UPDATE_STATE: AppUpdateState = {
  supported: false,
  packaged: false,
  channel: 'stable',
  status: 'idle',
  unsupportedReason: 'unpackaged',
  unsupportedDetails: null,
  update: null,
  progressPercent: null,
  error: null,
  requiresBackup: false,
  lastCheckedAt: null,
};

export function useAppUpdateState({
  updateChannel,
  onUpdateChannelChange,
  onExportWorkspaceBackup,
}: UseAppUpdateStateOptions) {
  const [updateState, setUpdateState] = useState<AppUpdateState>({
    ...INITIAL_UPDATE_STATE,
    channel: updateChannel,
  });
  const [backupExportedAt, setBackupExportedAt] = useState<string | null>(null);
  const [backupPromptOpen, setBackupPromptOpen] = useState(false);
  const [dismissedAvailableUpdateKey, setDismissedAvailableUpdateKey] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    const syncUpdateState = async () => {
      if (!window.electron?.updates?.getState) return;

      try {
        const nextState = await window.electron.updates.getState();
        if (!cancelled) {
          setUpdateState(nextState);
        }
      } catch {
        if (!cancelled) {
          setUpdateState(previous => ({
            ...previous,
            supported: false,
            packaged: Boolean(window.electron?.app),
            error: 'Omvra couldn’t check for updates. Try again.',
            status: 'error',
          }));
        }
      }
    };

    void syncUpdateState();

    const unsubscribe = window.electron?.updates?.onStateChanged?.((nextState) => {
      if (!cancelled) {
        setUpdateState(nextState);
      }
    });

    return () => {
      cancelled = true;
      unsubscribe?.();
    };
  }, []);

  useEffect(() => {
    setUpdateState(previous => ({ ...previous, channel: updateChannel }));
  }, [updateChannel]);

  useEffect(() => {
    setBackupExportedAt(null);
    setBackupPromptOpen(false);
  }, [updateState.update?.version]);

  useEffect(() => {
    if (updateState.status !== 'available' && dismissedAvailableUpdateKey !== null) {
      setDismissedAvailableUpdateKey(null);
    }
  }, [dismissedAvailableUpdateKey, updateState.status]);

  const handleCheckForUpdates = async () => {
    try {
      const nextState = await window.electron?.updates?.check?.();
      if (nextState) {
        setUpdateState(nextState);
      }
    } catch {
      setUpdateState(previous => ({
        ...previous,
        status: 'error',
        error: 'Omvra couldn’t check for updates. Check your internet connection and try again.',
      }));
    }
  };

  const handleDownloadUpdate = async () => {
    try {
      const nextState = await window.electron?.updates?.download?.();
      if (nextState) {
        setUpdateState(nextState);
      }
    } catch {
      setUpdateState(previous => ({
        ...previous,
        status: 'error',
        error: 'The download didn’t start. Try again.',
      }));
    }
  };

  const handleDismissUpdate = async () => {
    setBackupPromptOpen(false);
    try {
      const nextState = await window.electron?.updates?.dismiss?.();
      if (nextState) {
        setUpdateState(nextState);
      }
    } finally {
      setBackupExportedAt(null);
    }
  };

  const handleRemindLater = async () => {
    if (updateState.status === 'available') {
      setDismissedAvailableUpdateKey(getAvailableUpdateKey(updateState));
      return;
    }

    await handleDismissUpdate();
  };

  const handleCloseUpdate = async () => {
    if (backupPromptOpen) {
      setBackupPromptOpen(false);
      if (updateState.status === 'available') {
        setDismissedAvailableUpdateKey(getAvailableUpdateKey(updateState));
        return;
      }

      await handleDismissUpdate();
      return;
    }

    await handleRemindLater();
  };

  const handleInstallUpdate = async () => {
    try {
      const result = await window.electron?.updates?.install?.();
      if (result && result.success === false) {
        setUpdateState(previous => ({
          ...previous,
          status: 'error',
          error: result.error || 'The update didn’t start installing. Try again.',
        }));
      }
    } catch {
      setUpdateState(previous => ({
        ...previous,
        status: 'error',
        error: 'The update didn’t start installing. Try again.',
      }));
    }
  };

  const handleUpdatePrimaryAction = async () => {
    if (updateState.requiresBackup && !backupExportedAt) {
      setBackupPromptOpen(true);
      return;
    }

    if (updateState.status === 'downloaded') {
      await handleInstallUpdate();
      return;
    }

    if (updateState.status === 'available') {
      await handleDownloadUpdate();
    }
  };

  const handleExportBackup = async () => {
    const didExport = await onExportWorkspaceBackup();
    if (didExport) {
      setBackupExportedAt(new Date().toISOString());
      setBackupPromptOpen(false);
    }
    return didExport;
  };

  const handleUpdateChannelSelect = (channel: 'stable' | 'rc') => {
    onUpdateChannelChange(channel);
  };

  return {
    updateState,
    backupExportedAt,
    installBlocked: backupPromptOpen && updateState.requiresBackup && !backupExportedAt,
    isAvailableDismissedForSession: updateState.status === 'available'
      && dismissedAvailableUpdateKey === getAvailableUpdateKey(updateState),
    handleCheckForUpdates,
    handleCloseUpdate,
    handleDownloadUpdate,
    handleDismissUpdate,
    handleInstallUpdate,
    handleUpdatePrimaryAction,
    handleExportBackup,
    handleRemindLater,
    handleUpdateChannelSelect,
  };
}

function getAvailableUpdateKey(updateState: AppUpdateState) {
  return updateState.update?.version
    || updateState.update?.releaseDate
    || updateState.update?.releaseName
    || 'available-update';
}
