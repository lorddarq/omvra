import { useId, useMemo, useRef, useState, type DragEvent } from 'react';
import { FileText } from 'lucide-react';
import type { PersonUpdates } from '../../hooks/usePeopleActions';
import type { Person } from '../../types';
import { createImportEntries, readAgentFiles, reviewImport, type ImportEntry, type ReviewedEntry } from '../../utils/agentImport';
import { AGENT_TEMPLATE, MAX_PROFILE_FILES, type AgentProfileDraft } from '../../utils/agentMarkdown';
import { saveMarkdownFile } from '../../utils/saveMarkdownFile';
import { countOf } from '../../domain/allocationReport';
import { Button } from '../ui/button';
import { Dialog } from '../ui/dialog';
import { Input } from '../ui/input';
import { Label } from '../ui/label';
import { DialogHint, DialogSurface, DialogSurfaceBody, DialogSurfaceFooter, DialogSurfaceHeader } from './DialogSurface';

export interface AgentImportResult { updates: Array<{ id: string; updates: PersonUpdates }>; added: PersonUpdates[] }

interface ImportAgentsDialogProps {
  people: Person[];
  /** Set to replace this one agent from a file. */
  target?: Person;
  workingIds: ReadonlySet<string>;
  onImport: (result: AgentImportResult) => void;
  onClose: () => void;
}

export function ImportAgentsDialog({ people, target, workingIds, onImport, onClose }: ImportAgentsDialogProps) {
  const [entries, setEntries] = useState<ImportEntry[] | null>(null);
  const [selectedId, setSelectedId] = useState('0');
  const [message, setMessage] = useState('');
  const [isOver, setIsOver] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const reviews = useMemo(() => reviewImport(entries ?? [], people), [entries, people]);
  const ready = reviews.filter(review => review.updates);
  const skipped = reviews.filter(review => !review.updates);
  const selected = reviews.find(review => review.entry.id === selectedId) ?? reviews[0];

  const read = async (list: FileList | null) => {
    const files = Array.from(list ?? []);
    if (files.length === 0) return;
    const most = target ? 1 : MAX_PROFILE_FILES;
    if (files.length > most) {
      setMessage(target ? 'Choose one file.' : `Choose up to ${MAX_PROFILE_FILES} files at a time.`);
      return;
    }
    const next = createImportEntries(await readAgentFiles(files), target?.id);
    setMessage('');
    setEntries(next);
    setSelectedId('0');
  };
  const drop = (event: DragEvent) => {
    event.preventDefault();
    setIsOver(false);
    void read(event.dataTransfer.files);
  };
  const change = (changes: Partial<ImportEntry>, profile?: Partial<AgentProfileDraft>) => setEntries(previous => previous?.map(entry => (
    entry.id === selected.entry.id ? { ...entry, ...changes, ...(profile && entry.profile ? { profile: { ...entry.profile, ...profile } } : {}) } : entry
  )) ?? null);
  const save = () => onImport({
    updates: ready.filter(review => review.status === 'update').map(review => ({ id: review.match!.id, updates: review.updates! })),
    added: ready.filter(review => review.status === 'new').map(review => review.updates!),
  });

  return (
    <Dialog open onOpenChange={open => { if (!open) onClose(); }}>
      {entries && selected ? (
        <DialogSurface className="h-[36.5rem] w-[60rem] overflow-hidden" aria-describedby={undefined} onOpenAutoFocus={event => event.preventDefault()}>
          <DialogSurfaceHeader title={`Review ${countOf(entries.length, 'profile')}`} onClose={onClose} />
          <div className="import-review">
            <ul className="import-files" aria-label="Files">
              {reviews.map(review => (
                <li key={review.entry.id}>
                  <button type="button" aria-current={review === selected || undefined} onClick={() => setSelectedId(review.entry.id)}>
                    <FileText className="size-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />
                    <span className="min-w-0 flex-1"><span className="people-person-name">{review.entry.profile?.name || review.entry.fileName}</span><span className="people-person-role">{review.entry.fileName}</span></span>
                    <span className="people-pill" data-tone={review.tone}>{review.label}</span>
                  </button>
                </li>
              ))}
            </ul>
            <ImportDetails key={selected.entry.id} review={selected} isTargeted={Boolean(target)} isWorking={Boolean(selected.match && workingIds.has(selected.match.id))} onChange={change} />
          </div>
          <DialogSurfaceFooter className="items-center">
            <p className="person-dialog-load" role="status">{skipped.length === 1 ? skipped[0].reason : skipped.length > 1 ? `${skipped.length} files are skipped. Choose one to see why.` : ''}</p>
            <Button type="button" variant="tertiary" onClick={onClose}>Cancel</Button>
            <Button type="button" variant="primary" disabled={ready.length === 0} onClick={save}>
              {target ? `Replace ${target.name}` : ready.length === 0 ? 'Import' : `Import ${countOf(ready.length, 'agent')}`}
            </Button>
          </DialogSurfaceFooter>
        </DialogSurface>
      ) : (
        <DialogSurface className="w-[35rem]">
          <DialogSurfaceHeader
            title={target ? `Replace ${target.name} from Markdown` : 'Import agents'}
            description={target ? 'Add a Markdown file. You review every change before anything is saved.' : 'Add Markdown files, or the file you got from Export profiles. You review every profile before anything is saved.'}
            onClose={onClose}
          />
          <DialogSurfaceBody className="pb-6">
            <div
              className="import-drop"
              data-over={isOver || undefined}
              onDragOver={event => { event.preventDefault(); setIsOver(true); }}
              onDragLeave={() => setIsOver(false)}
              onDrop={drop}
            >
              <FileText className="size-4" strokeWidth={1.5} aria-hidden="true" />
              <p>Drop {target ? 'an .md file' : '.md or .json files'} here</p>
              <Button type="button" variant="tertiary" autoFocus onClick={() => inputRef.current?.click()}>Choose {target ? 'a file' : 'files'}</Button>
              <input
                ref={inputRef}
                type="file"
                accept={target ? '.md,.markdown,text/markdown' : '.md,.markdown,.json,text/markdown,application/json'}
                multiple={!target}
                className="hidden"
                aria-label="Agent profile files"
                onChange={event => { void read(event.target.files); event.target.value = ''; }}
              />
            </div>
            {message && <p role="alert" className="text-xs leading-4 text-[var(--omvra-color-feedback-danger)]">{message}</p>}
            <div>
              <div className="flex items-center justify-between">
                <h3 className="omvra-label">File format</h3>
                <Button type="button" variant="link" onClick={() => { void saveMarkdownFile(AGENT_TEMPLATE, 'agent-template.md'); }}>Save a template</Button>
              </div>
              <pre className="import-format" tabIndex={0} aria-label="Example file">{AGENT_TEMPLATE.trim()}</pre>
            </div>
            <DialogHint>No matching headings? The text goes into Behaviour, and you can move it during review.</DialogHint>
          </DialogSurfaceBody>
        </DialogSurface>
      )}
    </Dialog>
  );
}

function ImportDetails({ review, isTargeted, isWorking, onChange }: {
  review: ReviewedEntry;
  isTargeted: boolean;
  isWorking: boolean;
  onChange: (changes: Partial<ImportEntry>, profile?: Partial<AgentProfileDraft>) => void;
}) {
  const id = useId();
  const { entry, match, changes } = review;
  const { profile } = entry;
  if (!profile) return <div className="import-details"><p role="alert" className="omvra-notice omvra-notice--sm omvra-tone-danger">{entry.error} Nothing from it is imported.</p></div>;
  const isUpdate = Boolean(match) && entry.choice === 'update';
  const both = [profile.agentInstructions, profile.agentOperationalInstructions].filter(Boolean).join('\n\n');
  return (
    <div className="import-details" role="group" aria-label={`Review of ${entry.fileName}`}>
      {match && !isTargeted && (
        <fieldset className="import-choices">
          <legend className="sr-only">What to do with {entry.fileName}</legend>
          {([['update', `Update ${match.name}`, 'Keeps tasks, history and assignments'], ['add', 'Add as a new agent', `${match.name} stays as it is`]] as const).map(([value, title, detail]) => (
            <label key={value} data-checked={entry.choice === value || undefined}>
              <input type="radio" className="omvra-radio" name={`${id}-choice`} checked={entry.choice === value} onChange={() => onChange({ choice: value })} />
              <span>{title}<span>{detail}</span></span>
            </label>
          ))}
        </fieldset>
      )}
      {review.reason && <p role="status" className="omvra-notice omvra-notice--sm omvra-tone-warning">{review.reason}</p>}
      {isUpdate && isWorking && <DialogHint>{match!.name} is working. Changes apply when its work next starts or continues.</DialogHint>}
      {!isUpdate && (
        <div className="flex gap-3">
          <div className="min-w-0 flex-1 space-y-1.5"><Label htmlFor={`${id}-name`}>Name</Label><Input id={`${id}-name`} value={profile.name} maxLength={160} onChange={event => onChange({}, { name: event.target.value })} /></div>
          <div className="min-w-0 flex-1 space-y-1.5"><Label htmlFor={`${id}-role`}>Role</Label><Input id={`${id}-role`} value={profile.role ?? ''} maxLength={160} placeholder="What this agent does" onChange={event => onChange({}, { role: event.target.value })} /></div>
        </div>
      )}
      {changes.map(change => (
        <section key={change.id} aria-label={change.title}>
          <div className="import-section-heading">
            <h3>{change.title}</h3>
            {isUpdate && <span className="people-pill" data-tone={change.changed ? 'info' : undefined}>{change.kept ? 'Not in the file, kept' : change.changed ? 'Changed' : 'No change'}</span>}
            {!isUpdate && change.id !== 'details' && change.after && (
              <Button type="button" variant="link" onClick={() => onChange({}, change.id === 'agentInstructions'
                ? { agentInstructions: undefined, agentOperationalInstructions: both }
                : { agentInstructions: both, agentOperationalInstructions: undefined })}
              >
                Move to {change.id === 'agentInstructions' ? 'Operational instructions' : 'Behaviour'}
              </Button>
            )}
          </div>
          {/* Shown as plain text: what is in a file is never run or loaded. */}
          {isUpdate && change.changed ? (
            <div className="import-compare">
              <div><h4>Current</h4><p>{change.before || 'Empty'}</p></div>
              <div><h4>From {entry.fileName}</h4><p>{change.after || 'Empty'}</p></div>
            </div>
          ) : <p className="import-text">{change.after || 'Empty'}</p>}
        </section>
      ))}
      {isUpdate && !profile.agentOperationalInstructions && profile.agentInstructions && (
        <Button type="button" variant="link" className="self-start" onClick={() => onChange({}, { agentInstructions: undefined, agentOperationalInstructions: both })}>Use the text as Operational instructions</Button>
      )}
      {entry.notes.map(note => <DialogHint key={note}>{note}</DialogHint>)}
    </div>
  );
}
