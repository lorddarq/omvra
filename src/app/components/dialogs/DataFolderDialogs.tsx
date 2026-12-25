import { useEffect, useId, useState } from 'react';
import { Dialog } from '../ui/dialog';
import { Button } from '../ui/button';
import { DialogHint, DialogSurface, DialogSurfaceBody, DialogSurfaceFooter, DialogSurfaceHeader } from './DialogSurface';
import { countsLabel, dayAndTime, fieldLabel, folderLabel } from '../../utils/dataFolder';
import { closePickedFolder, pickDataFolder, refreshDataFolder, setChoosingVersions, showDataFolderStatus, useDataFolder } from '../../hooks/useDataFolder';

/** Mounted once. Settings, the sync notice and first run only ask for them. */
export function DataFolderDialogs() {
  const { picked, choosing } = useDataFolder();
  return (
    <>
      {picked && <LinkFolderDialog key={picked.path} picked={picked} />}
      {choosing && <ChooseVersionDialog />}
    </>
  );
}

/** Says what linking does before anything happens. */
function LinkFolderDialog({ picked }: { picked: WorkspaceFolderCheck }) {
  const { status } = useDataFolder();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const linked = Boolean(status && status.state !== 'not-linked');
  const samePath = linked && status.path === picked.path;
  // The folder was moved or renamed, and this is where it went.
  const found = linked && !samePath && Boolean(picked.workspaceId) && picked.workspaceId === status.workspaceId;
  const joins = Boolean(picked.workspaceId) && !found;
  const preview = picked.preview;

  const link = async () => {
    const bridge = window.electron.workspaceFolder;
    setBusy(true);
    setError('');
    try {
      let result = await bridge.link({ path: picked.path, replaceWorkspaceId: picked.workspaceId });
      if (result.code === 'ALREADY_LINKED') {
        const unlinked = await bridge.unlink();
        if (!unlinked.ok) { setError(`${unlinked.message ?? ''} Unlink the current folder in Settings → Data & backup first.`.trim()); return; }
        result = await bridge.link({ path: picked.path, replaceWorkspaceId: picked.workspaceId });
      }
      showDataFolderStatus(result.status);
      if (result.ok) closePickedFolder();
      else await refreshDataFolder();
      if (!result.ok) setError(result.message ?? 'Omvra couldn’t link this folder. Your work on this computer was not changed.');
    } catch {
      setError('Omvra couldn’t link this folder. Your work on this computer was not changed.');
    } finally {
      setBusy(false);
    }
  };

  const rows = [
    ['Folder', folderLabel(picked.path)],
    ...(joins ? [
      ['Last saved', preview?.folder ? `${dayAndTime(preview.folder.savedAt)}${preview.folder.computer ? ` on ${preview.folder.computer}` : ''}` : 'Its work has not arrived in this folder yet'],
      ...(preview?.folder ? [['In the folder', preview.folder.counts ? countsLabel(preview.folder.counts) : 'Still downloading']] : []),
      ...(preview ? [['On this computer', countsLabel(preview.here)]] : []),
    ] : []),
  ];
  const usable = picked.usable && !samePath;

  return (
    <Dialog open onOpenChange={open => { if (!open && !busy) closePickedFolder(); }}>
      <DialogSurface nested data-draft-free tint={usable ? 'info' : 'warning'} className="w-[512px]">
        <DialogSurfaceHeader title={found ? 'Folder found' : usable ? 'Link this folder?' : 'This folder can’t be linked'} onClose={closePickedFolder} closeDisabled={busy} />
        <DialogSurfaceBody>
          <div className="space-y-2 text-[13px] leading-5 text-[var(--omvra-color-text-body)]">
            {samePath ? <p>This folder is already linked.</p> : !picked.usable ? <p>{picked.message}</p> : found ? <p>This is your linked workspace in a new place. Omvra carries on from here.</p> : joins ? (
              <>
                <p className="font-medium">This folder already has an Omvra workspace</p>
                <p>Omvra will open it on this computer, in place of the work that is here now. Your current workspace is backed up first, so you can go back to it.</p>
              </>
            ) : <p>Omvra sets up a workspace here and puts a copy of your work in it. Your work also stays on this computer.</p>}
            {usable && linked && !found && <p>Your current folder is unlinked. Its files stay where they are.</p>}
          </div>
          <dl className="omvra-data-folder-facts">
            {rows.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}
          </dl>
          {usable && <DialogHint>Anyone who can open the folder can read your tasks and attachments. Sign-ins, tokens and agent transcripts are never put there.</DialogHint>}
          <p role="alert" className="text-xs leading-4 text-[var(--omvra-color-feedback-danger,#cd0000)] empty:hidden">{error}</p>
        </DialogSurfaceBody>
        <DialogSurfaceFooter>
          <Button type="button" variant="tertiary" disabled={busy} onClick={closePickedFolder}>Cancel</Button>
          {usable
            ? <Button type="button" variant="primary" disabled={busy} onClick={() => { void link(); }}>{busy ? 'Linking…' : found ? 'Use this folder' : joins ? 'Back up and link' : 'Link folder'}</Button>
            : <Button type="button" variant="primary" onClick={() => { void pickDataFolder(); }}>Choose another</Button>}
        </DialogSurfaceFooter>
      </DialogSurface>
    </Dialog>
  );
}

/** One question at a time: the same text was changed on two computers. */
function ChooseVersionDialog() {
  const { status } = useDataFolder();
  const [choices, setChoices] = useState<WorkspaceTextChoice[] | null>(null);
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState<0 | 1 | null>(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const name = useId();
  const own = status?.sync?.computer;
  const choice = choices?.[index];
  const close = () => { void refreshDataFolder().finally(() => setChoosingVersions(false)); };

  useEffect(() => {
    let cancelled = false;
    void window.electron.workspaceFolder.getChoices().then(list => { if (!cancelled) setChoices(list); }).catch(() => { if (!cancelled) { setChoices([]); setError('Omvra couldn’t read the two versions. Try again.'); } });
    return () => { cancelled = true; };
  }, []);

  const inUse = choice ? choice.versions.findIndex(version => version.text === choice.current) : -1;
  useEffect(() => { setSelected(inUse < 0 && choice?.current ? null : inUse === 1 ? 1 : 0); }, [choice, inUse]);

  const next = () => {
    if (!choices || index + 1 >= choices.length) close();
    else setIndex(index + 1);
  };
  const keep = async () => {
    if (!choice) return;
    setBusy(true);
    setError('');
    try {
      const result = await window.electron.workspaceFolder.chooseVersion({ id: choice.id, version: selected });
      if (!result.ok && result.code !== 'CHOICE_NOT_FOUND') setError(result.message ?? 'Your choice was not saved. Try again.');
      else next();
    } catch {
      setError('Your choice was not saved. Try again.');
    } finally {
      setBusy(false);
    }
  };

  const options: Array<{ value: 0 | 1 | null; label: string; text: string }> = choice ? [
    ...choice.versions.map((version, position) => ({
      value: position as 0 | 1,
      label: `${version.computer === own ? 'This computer' : version.computer || 'Another computer'}${position === inUse ? ' · in use now' : ''}`,
      text: version.text,
    })),
    ...(inUse < 0 && choice.current ? [{ value: null, label: 'The text in use now', text: choice.current }] : []),
  ] : [];

  return (
    <Dialog open onOpenChange={open => { if (!open && !busy) close(); }}>
      <DialogSurface nested data-draft-free className="w-[680px]">
        <DialogSurfaceHeader title="Two versions of your work" onClose={close} closeDisabled={busy} />
        <DialogSurfaceBody>
          {!choices ? <p role="status" className="text-[13px] leading-5 text-[var(--omvra-color-text-secondary)]">Loading both versions…</p>
            : !choice ? <p className="text-[13px] leading-5 text-[var(--omvra-color-text-body)]">{error || 'Nothing is left to choose.'}</p> : (
              <>
                <div className="space-y-2 text-[13px] leading-5 text-[var(--omvra-color-text-body)]">
                  <p className="font-medium" aria-live="polite">{choices.length === 1 ? 'Choose which text to keep' : `Choose which text to keep, ${index + 1} of ${choices.length}`}</p>
                  <p>Work from your computers was combined. Only text changed in both places needs your choice.</p>
                </div>
                <fieldset disabled={busy}>
                  <legend className="mb-2 max-w-full break-words text-[13px] leading-5 text-[var(--omvra-color-text-body)] [overflow-wrap:anywhere]">{[choice.title, fieldLabel(choice.field)].filter(Boolean).join(' · ')}</legend>
                  <div className="omvra-version-options">
                    {options.map(option => (
                      <label key={String(option.value)} className="omvra-version-option">
                        <input type="radio" name={name} checked={selected === option.value} onChange={() => setSelected(option.value)} />
                        <span className="min-w-0 flex-1">
                          <span className="block text-[13px] leading-5 text-[var(--omvra-color-text-body)]">{option.label}</span>
                          <span className="omvra-version-text">{option.text}</span>
                        </span>
                      </label>
                    ))}
                  </div>
                </fieldset>
                <DialogHint>{choice.kind === 'tasks' && selected !== null ? 'The text you do not pick is kept as a comment on the task. Nothing is deleted.' : 'The text you do not pick is kept in your workspace for 90 days.'}</DialogHint>
                <p role="alert" className="text-xs leading-4 text-[var(--omvra-color-feedback-danger,#cd0000)] empty:hidden">{error}</p>
              </>
            )}
        </DialogSurfaceBody>
        <DialogSurfaceFooter>
          <Button type="button" variant="tertiary" disabled={busy} onClick={choice ? next : close}>{choice ? 'Decide later' : 'Close'}</Button>
          {choice && <Button type="button" variant="primary" disabled={busy} onClick={() => { void keep(); }}>Keep selected</Button>}
        </DialogSurfaceFooter>
      </DialogSurface>
    </Dialog>
  );
}
