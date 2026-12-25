import { useRef, useState } from 'react';
import { Button } from '../ui/button';
import { DeleteConfirmDialog } from '../dialogs/DeleteConfirmDialog';
import { FolderStateIcon } from '../FolderStateIcon';
import { describeFolder, folderLabel, type FolderAction } from '../../utils/dataFolder';
import { pickDataFolder, setChoosingVersions, showDataFolderStatus, useDataFolder } from '../../hooks/useDataFolder';

const ACTION_LABELS: Record<FolderAction, string> = { open: 'Open folder', find: 'Find folder', retry: 'Try again', update: 'Check for updates' };
const PRIVACY = 'Anyone who can open the folder can read your tasks and attachments. Sign-ins, tokens and agent transcripts are never put there.';

/** Settings, Data & backup: the folder that carries the workspace to the person's other computers. */
export function WorkspaceFolderSettings() {
  const { status } = useDataFolder();
  const [busy, setBusy] = useState(false);
  const running = useRef(false);
  const [message, setMessage] = useState('');
  const [unlinking, setUnlinking] = useState<{ missing: number } | null>(null);
  const bridge = window.electron?.workspaceFolder;
  if (!bridge) return null;

  const view = describeFolder(status);
  const sync = status?.sync;
  const choices = sync?.choices ?? 0;
  const otherComputer = sync?.schedules && !sync.schedules.here ? sync.schedules.computer || 'your other computer' : null;

  // Busy buttons stay focusable, because a disabled one drops keyboard focus.
  const run = async (action: () => Promise<string | void>) => {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setMessage('');
    try {
      setMessage(await action() || '');
    } catch {
      setMessage('Something went wrong. Your work on this computer was not changed.');
    } finally {
      running.current = false;
      setBusy(false);
    }
  };
  const pick = () => run(async () => { await pickDataFolder(); });
  const act = (action: FolderAction) => run(async () => {
    if (action === 'find') { await pickDataFolder(); return; }
    if (action === 'open') return (await bridge.openFolder()).ok ? '' : 'Omvra couldn’t open this folder.';
    if (action === 'retry') { showDataFolderStatus(await bridge.checkNow()); return; }
    const update = await window.electron.updates.check();
    return update.status === 'available' ? '' : 'No update was found. Look in Updates for details.';
  });
  const unlink = () => run(async () => {
    const result = await bridge.unlink({ leaveAttachments: (unlinking?.missing ?? 0) > 0 });
    showDataFolderStatus(result.status);
    if (!result.ok && result.code === 'ATTACHMENTS_LEFT') { setUnlinking({ missing: result.count ?? 0 }); return; }
    setUnlinking(null);
    return result.ok ? 'Folder unlinked. Nothing was deleted from it.' : result.message;
  });

  return (
    <section aria-labelledby="data-folder-title" data-focus-home tabIndex={-1} className="omvra-data-folder">
      <div className="space-y-2 text-[13px] leading-5 text-[var(--omvra-color-text-body)]">
        <h4 id="data-folder-title" className="flex items-center gap-2 text-[13px] leading-5 font-medium">
          Data folder
          <span className="rounded-full border border-ink/10 px-1.5 text-[11px] leading-4 text-[var(--omvra-color-text-secondary)]">Beta</span>
        </h4>
        <p>{view
          ? 'Your work is always saved on this computer first. A few seconds after you stop making changes, Omvra also saves a copy to this folder, so you can carry on from another computer.'
          : 'Your workspace is saved on this computer only. Link a folder, such as one in iCloud Drive, to carry on from another computer.'}</p>
        {view && <p className="text-xs leading-4 text-[var(--omvra-color-text-secondary)]">While you or an agent keep working, the copy is updated about every 30 seconds. It is also updated when you switch to another app, quit Omvra or put your computer to sleep.</p>}
        {view && <p className="text-xs leading-4 text-[var(--omvra-color-text-secondary)]">Your tasks, projects, people, agent profiles and workflows are shared. So are your choices for auto-archive, workload columns, missing skills and Markdown style. Other settings, skill files and agent sign-ins stay on each computer.</p>}
      </div>

      {view && (
        <>
          <div className="flex items-start gap-3 border-b border-[var(--omvra-color-border-subtle)] py-3">
            <FolderStateIcon tone={view.tone} className="mt-0.5" />
            <div className="min-w-0 flex-1">
              <p className="text-[13px] leading-5 text-[var(--omvra-color-text-body)]">{view.title}</p>
              <p className="text-xs leading-4 text-[var(--omvra-color-text-secondary)]">{view.detail}</p>
              {status.waitingAttachments ? <p className="mt-1 text-xs leading-4 text-[var(--omvra-color-text-secondary)]">{status.waitingAttachments} {status.waitingAttachments === 1 ? 'attachment is' : 'attachments are'} still waiting to be copied.</p> : null}
              {sync?.unknownFiles ? <p className="mt-1 text-xs leading-4 text-[var(--omvra-color-text-secondary)]">{sync.unknownFiles} {sync.unknownFiles === 1 ? 'file' : 'files'} in the copies folder {sync.unknownFiles === 1 ? 'was' : 'were'} not made by Omvra. {sync.unknownFiles === 1 ? 'It is' : 'They are'} left alone.</p> : null}
            </div>
          </div>
          {choices > 0 && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <p className="min-w-0 flex-1 text-xs leading-4 text-[var(--omvra-color-text-body)]">{choices} {choices === 1 ? 'text was' : 'texts were'} changed on two computers. Choose which to keep.</p>
              <Button type="button" size="sm" variant="primary" onClick={() => setChoosingVersions(true)}>Compare</Button>
            </div>
          )}
          <div className="flex gap-2.5">
            <div className="omvra-data-folder-path" title={status.path}>
              <span className="sr-only">Linked folder: </span>
              <span className="truncate">{folderLabel(status.path)}</span>
            </div>
            <Button type="button" variant="outline" className="h-10 shrink-0" aria-disabled={busy || undefined} onClick={() => { void pick(); }}>Choose folder</Button>
          </div>
        </>
      )}

      <div className="flex flex-wrap gap-3">
        {view ? (
          <>
            <Button type="button" variant="outline" aria-disabled={busy || undefined} onClick={() => { void act(view.action); }}>{ACTION_LABELS[view.action]}</Button>
            <Button type="button" variant="outline" aria-disabled={busy || undefined} onClick={() => setUnlinking({ missing: 0 })}>Unlink</Button>
          </>
        ) : <Button type="button" variant="outline" disabled={!status} aria-disabled={busy || undefined} onClick={() => { void pick(); }}>Link a folder</Button>}
      </div>
      {otherComputer && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <p className="min-w-0 flex-1 text-xs leading-4 text-[var(--omvra-color-text-secondary)]">Goal schedules run on {otherComputer}, so none starts twice.</p>
          <Button type="button" size="sm" variant="outline" aria-disabled={busy || undefined} onClick={() => { void run(async () => { await bridge.runSchedulesHere(); showDataFolderStatus(await bridge.getStatus()); return 'Goal schedules now run on this computer.'; }); }}>Run them here</Button>
        </div>
      )}
      <p role="status" className="break-words text-xs leading-4 text-[var(--omvra-color-text-body)] empty:hidden [overflow-wrap:anywhere]">{message}</p>
      <p className="text-xs leading-4 text-[var(--omvra-color-text-muted)]">{view?.hint ? `${view.hint} ` : ''}{PRIVACY}</p>

      <DeleteConfirmDialog
        isOpen={unlinking !== null}
        destructive={false}
        title={unlinking?.missing ? 'Some attachments are only in the folder' : 'Unlink this folder?'}
        description={unlinking?.missing
          ? `${unlinking.missing} ${unlinking.missing === 1 ? 'attachment' : 'attachments'} can’t be copied to this computer now. ${unlinking.missing === 1 ? 'It stays' : 'They stay'} in the folder, but won’t open here after unlinking.`
          : 'All your work stays on this computer, and nothing is deleted from the folder. New changes no longer reach your other computers.'}
        confirmLabel={unlinking?.missing ? 'Unlink anyway' : 'Unlink'}
        onOpenChange={open => { if (!open) setUnlinking(null); }}
        onCancel={() => setUnlinking(null)}
        onConfirm={() => { void unlink(); }}
      />
    </section>
  );
}
