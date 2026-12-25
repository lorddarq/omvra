import type { ReleaseNote } from '../utils/updateReleaseNotes.ts';

export function ReleaseNoteList({ notes }: { notes: ReleaseNote[] }) {
  return (
    <ul className="ml-4 list-disc space-y-1.5 text-[var(--omvra-color-text-muted)] marker:text-[var(--omvra-color-text-muted)]">
      {notes.map(({ lead, text }) => (
        <li key={`${lead} ${text}`} className="pl-0.5">
          {lead && <span className="font-medium text-[var(--omvra-color-text-heading)]">{lead}{text && ' '}</span>}
          {text}
        </li>
      ))}
    </ul>
  );
}
