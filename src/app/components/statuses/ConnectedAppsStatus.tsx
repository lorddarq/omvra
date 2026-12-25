import type { getMcpStatusSummary } from '../../utils/statusBar';
import { FiltersIcon } from '../icons/SettingsIcons';

export interface ConnectedAppsStatusProps {
  status: ReturnType<typeof getMcpStatusSummary>;
  onOpen: () => void;
}

/** Below the list of agents: whether AI apps can reach this workspace. Opens the settings for it. */
export function ConnectedAppsStatus({ status, onOpen }: ConnectedAppsStatusProps) {
  return (
    <button type="button" className="agents-connected-apps" aria-haspopup="dialog" onClick={onOpen}>
      <FiltersIcon className="size-4 shrink-0" aria-hidden="true" />
      <span className="min-w-0 flex-1 truncate">Connected apps</span>
      <span className="agents-connected-apps-state" data-tone={status.tone}>{status.label}</span>
    </button>
  );
}
