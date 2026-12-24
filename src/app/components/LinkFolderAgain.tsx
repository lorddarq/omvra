import { useEffect, useState } from 'react';

/** Folder paths differ on every computer, so a project or task that has one elsewhere asks for it here. */
export function LinkFolderAgain({ record, folder }: { record?: { needsFolder?: boolean } | null; folder: string }) {
  const path = folder.trim();
  const [missingPath, setMissingPath] = useState('');

  useEffect(() => {
    let cancelled = false;
    // Waits for a pause in typing before looking at the disk.
    const timer = setTimeout(() => {
      void (path ? window.electron?.attachments?.verify?.(path) : undefined)?.then(result => {
        if (!cancelled) setMissingPath(result.exists ? '' : path);
      }).catch(() => {});
    }, 400);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [path]);

  const message = !path && record?.needsFolder
    ? 'This folder was chosen on another computer. Link it again by entering where it is on this one.'
    : path && missingPath === path
      ? 'This folder isn’t on this computer. Enter where it is now to link it again.'
      : '';
  return <p role="status" className="text-xs leading-4 text-[var(--omvra-color-feedback-danger)] empty:hidden">{message}</p>;
}
