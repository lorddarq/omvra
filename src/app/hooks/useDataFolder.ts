import { useSyncExternalStore } from 'react';

/** One picture of the linked folder for Settings, the sync notice and the dialogs. */
interface DataFolderState {
  status: WorkspaceFolderStatus | null;
  /** A folder the person picked, waiting for their yes. */
  picked: WorkspaceFolderCheck | null;
  choosing: boolean;
}

let state: DataFolderState = { status: null, picked: null, choosing: false };
const listeners = new Set<() => void>();
let stop: (() => void) | null = null;

const bridge = () => window.electron?.workspaceFolder;

function update(next: Partial<DataFolderState>) {
  state = { ...state, ...next };
  listeners.forEach(listener => listener());
}

export async function refreshDataFolder(): Promise<void> {
  const status = await bridge()?.getStatus().catch(() => null);
  if (status) update({ status });
}

function isEditing(): boolean {
  const active = document.activeElement;
  if (active instanceof HTMLTextAreaElement || (active instanceof HTMLElement && active.isContentEditable)) return true;
  if (active instanceof HTMLInputElement && !['button', 'checkbox', 'radio', 'search'].includes(active.type)) return true;
  // An open form keeps its draft in the dialog, also while a button has focus.
  return Array.from(document.querySelectorAll('[role="dialog"]')).some(dialog => !dialog.matches('[data-draft-free]')
    && dialog.querySelector('textarea, [contenteditable="true"], input:not([type="search"]):not([type="checkbox"]):not([type="radio"]):not([type="hidden"]):not([type="file"])'));
}

function start() {
  const folder = bridge();
  if (!folder) return () => {};
  const refresh = () => { void refreshDataFolder(); };
  refresh();
  const stopChanges = folder.onChanged(refresh);
  const stopAsking = folder.onAskEditing(isEditing);
  // A drive or newer work often arrives while the person is in another app.
  const checkNow = () => { void folder.checkNow().then(status => update({ status })).catch(() => undefined); };
  window.addEventListener('focus', checkNow);
  return () => { stopChanges(); stopAsking(); window.removeEventListener('focus', checkNow); };
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  stop ??= start();
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) { stop?.(); stop = null; }
  };
}

export function useDataFolder(): DataFolderState {
  return useSyncExternalStore(subscribe, () => state);
}

/** Opens the system folder picker. The dialog then says what linking will do. */
export async function pickDataFolder(): Promise<boolean> {
  const picked = await bridge()?.choose();
  if (picked) update({ picked });
  return Boolean(picked);
}

export const closePickedFolder = () => update({ picked: null });
export const setChoosingVersions = (choosing: boolean) => update({ choosing });
export const showDataFolderStatus = (status?: WorkspaceFolderStatus) => { if (status) update({ status }); };
