import { useEffect, useRef, useState } from 'react';
import { FolderIcon } from '../icons/FolderIcon';
import { Button } from '../ui/button';

type Pending =
  | { kind: 'link'; path: string; name: string; workspaceId: string }
  | { kind: 'unlink'; count: number };

/** A plain surface to try folder linking with. The final screens are plan task 8. */
export function WorkspaceFolderSettings() {
  const [status, setStatus] = useState<WorkspaceFolderStatus | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const shownState = useRef<string | undefined>(undefined);
  const confirmButton = useRef<HTMLButtonElement | null>(null);
  const bridge = window.electron?.workspaceFolder;

  useEffect(() => {
    let cancelled = false;
    const refresh = () => {
      void bridge?.getStatus().then(next => {
        if (cancelled) return;
        setStatus(next);
        if (next.state !== shownState.current) setMessage('');
        shownState.current = next.state;
      }).catch(() => {
        if (!cancelled) setMessage('Omvra couldn’t check the linked folder. Try again.');
      });
    };
    refresh();
    // A drive or folder often comes back while the person is in another app.
    window.addEventListener('focus', refresh);
    return () => { cancelled = true; window.removeEventListener('focus', refresh); };
  }, [bridge]);

  useEffect(() => { if (pending) confirmButton.current?.focus(); }, [pending]);

  if (!bridge || !status || (!status.enabled && status.state === 'not-linked')) return null;

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setMessage('');
    try {
      await action();
    } catch {
      setMessage('Something went wrong. Your work on this computer was not changed.');
    } finally {
      setBusy(false);
    }
  };
  const show = (next?: WorkspaceFolderStatus) => {
    if (!next) return;
    setStatus(next);
    shownState.current = next.state;
  };
  const link = (path: string, replaceWorkspaceId?: string) => run(async () => {
    const result = await bridge.link({ path, replaceWorkspaceId });
    setPending(null);
    show(result.status);
    if (!result.ok && result.code === 'CONFIRM_REPLACE' && result.workspaceId) {
      setPending({ kind: 'link', path, name: path.split(/[\\/]/).pop() || path, workspaceId: result.workspaceId });
    } else setMessage(result.ok ? (result.backupPath ? `Folder linked. Backup: ${result.backupPath}` : 'Folder linked.') : result.message ?? '');
  });
  const choose = () => run(async () => {
    const check = await bridge.choose();
    if (!check) return;
    if (!check.usable) setMessage(check.message);
    else await link(check.path);
  });
  const unlink = (leaveAttachments = false) => run(async () => {
    const result = await bridge.unlink({ leaveAttachments });
    setPending(null);
    show(result.status);
    if (!result.ok && result.code === 'ATTACHMENTS_LEFT') setPending({ kind: 'unlink', count: result.count ?? 0 });
    else setMessage(result.ok ? 'Folder unlinked. Nothing was deleted from it.' : result.message ?? '');
  });

  return (
    <div className="space-y-3">
      <div className="text-sm font-semibold leading-5 text-[var(--omvra-color-text-secondary)]">Linked folder</div>
      <div className="omvra-surface space-y-2 p-3 text-xs leading-4 text-[var(--omvra-color-text-secondary)]">
        {status.name && (
          <div className="flex min-w-0 items-center gap-2 text-sm" title={status.path}>
            <FolderIcon className="size-4 shrink-0" />
            <span className="truncate font-semibold">{status.name}</span>
          </div>
        )}
        <p>{status.message}</p>
        {status.loadPending && <p>This version can’t load the work in this folder yet. Your own work is unchanged and backed up.</p>}
        {pending?.kind === 'link' && (
          <p>“{pending.name}” already holds a workspace. Linking it means its work will replace the work on this computer once Omvra can load it. Omvra backs up this computer’s work first.</p>
        )}
        {pending?.kind === 'unlink' && (
          <p>{pending.count} {pending.count === 1 ? 'attachment is' : 'attachments are'} only in the folder and can’t be copied to this computer now. They stay in the folder, but won’t open here after unlinking.</p>
        )}
        <p role="status" className="break-words empty:hidden [overflow-wrap:anywhere]">{message}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        {pending ? (
          <>
            <Button ref={confirmButton} type="button" size="sm" variant="primary" disabled={busy} onClick={() => { void (pending.kind === 'link' ? link(pending.path, pending.workspaceId) : unlink(true)); }}>
              {pending.kind === 'link' ? 'Back up and link' : 'Unlink anyway'}
            </Button>
            <Button type="button" size="sm" variant="tertiary" disabled={busy} onClick={() => setPending(null)}>Cancel</Button>
          </>
        ) : status.state === 'not-linked' ? (
          <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => { void choose(); }}>Choose folder</Button>
        ) : (
          <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => { void unlink(); }}>Unlink</Button>
        )}
      </div>
    </div>
  );
}
