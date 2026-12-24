import { useId, useMemo, useState, type FormEvent } from 'react';
import {
  DEFAULT_PERSON_ROLE, describeLoadChange, describePersonDelete, getHumans, getLoad, getTasksLedBy, previewLoad, type LoadStatuses,
} from '../../domain/people';
import type { Person, ProjectMilestone, StatusColumn, Task } from '../../types';
import { formatShortDate } from '../../utils/date';
import { getMilestoneForTask } from '../../utils/roadmap';
import { getTaskLoadContributionPercent } from '../../utils/taskLoad';
import { EmptyStateCard } from '../EmptyStateCard';
import { noSearchMatch } from '../emptyStates';
import { ContributorAvatar } from '../PersonAvatar';
import { TaskCheckboxControl } from '../TaskCheckboxControl';
import { Button } from '../ui/button';
import { Dialog } from '../ui/dialog';
import { Input } from '../ui/input';
import { Label } from '../ui/label';
import { NativeSelect } from '../ui/native-select';
import { SearchInput } from '../ui/search-input';
import { DialogHint, DialogSurface, DialogSurfaceBody, DialogSurfaceFooter, DialogSurfaceHeader } from './DialogSurface';

const SIZE_LABELS: Record<string, string> = { xs: 'Extra small', s: 'Small', m: 'Medium', l: 'Large' };
const FIRST_TASKS = 4;

interface PersonDialogProps {
  onClose: () => void;
  /** Where focus goes when what opened the dialog is gone. */
  onCloseAutoFocus?: (event: Event) => void;
}

export function AddPersonDialog({ kind = 'human', onClose, onCloseAutoFocus, onAdd }: PersonDialogProps & { kind?: Person['kind']; onAdd: (name: string, role: string) => void }) {
  const what = kind === 'agentic' ? 'agent' : 'person';
  const [name, setName] = useState('');
  const [role, setRole] = useState('');
  const id = useId();
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (name.trim()) onAdd(name.trim(), role.trim() || DEFAULT_PERSON_ROLE);
  };
  return (
    <Dialog open onOpenChange={open => { if (!open) onClose(); }}>
      <DialogSurface className="w-[28rem]" aria-describedby={undefined} onCloseAutoFocus={onCloseAutoFocus}>
        <form onSubmit={submit}>
          <DialogSurfaceHeader title={`Add ${what}`} onClose={onClose} />
          <DialogSurfaceBody className="flex gap-3 space-y-0">
            <ContributorAvatar name={name} kind={kind} size="profile" />
            <div className="flex min-w-0 flex-1 flex-col gap-4">
              <div className="space-y-1.5">
                <Label htmlFor={`${id}-name`}>Name</Label>
                <Input id={`${id}-name`} value={name} autoFocus onChange={event => setName(event.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor={`${id}-role`}>Role</Label>
                <Input id={`${id}-role`} value={role} aria-describedby={`${id}-hint`} onChange={event => setRole(event.target.value)} />
              </div>
              <DialogHint id={`${id}-hint`}>Leave the role empty to use {DEFAULT_PERSON_ROLE}.</DialogHint>
            </div>
          </DialogSurfaceBody>
          <DialogSurfaceFooter>
            <Button type="button" variant="tertiary" onClick={onClose}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={!name.trim()}>Add {what}</Button>
          </DialogSurfaceFooter>
        </form>
      </DialogSurface>
    </Dialog>
  );
}

interface AssignTasksDialogProps extends PersonDialogProps {
  person: Person;
  tasks: Task[];
  /** Tasks without an owner, in the order to show them. */
  assignable: Task[];
  milestones: ProjectMilestone[];
  loadStatuses: LoadStatuses;
  onAssign: (taskIds: string[]) => void;
}

export function AssignTasksDialog({ person, tasks, assignable, milestones, loadStatuses, onAssign, onClose, onCloseAutoFocus }: AssignTasksDialogProps) {
  const [query, setQuery] = useState('');
  const [showAll, setShowAll] = useState(false);
  const [chosenIds, setChosenIds] = useState<ReadonlySet<string>>(new Set());
  // Read from the live list, so a task someone else takes meanwhile drops out.
  const chosen = assignable.filter(task => chosenIds.has(task.id));
  const search = query.trim().toLocaleLowerCase();
  const matches = assignable.filter(task => !search || task.title.toLocaleLowerCase().includes(search));
  const isShort = !showAll && !search && matches.length > FIRST_TASKS;
  const change = previewLoad(tasks, person.id, chosen, loadStatuses);
  const counts = (task: Task) => loadStatuses.execution.includes(task.status) || loadStatuses.pipeline.includes(task.status);
  const toggle = (taskId: string, isChosen: boolean) => setChosenIds(previous => {
    const next = new Set(previous);
    if (isChosen) next.add(taskId);
    else next.delete(taskId);
    return next;
  });

  return (
    <Dialog open onOpenChange={open => { if (!open) onClose(); }}>
      <DialogSurface className="w-[36.25rem] overflow-hidden" aria-describedby={undefined} onCloseAutoFocus={onCloseAutoFocus}>
        <DialogSurfaceHeader title={`Assign tasks to ${person.name}`} onClose={onClose} />
        <DialogSurfaceBody className="flex min-h-0 flex-col gap-3 space-y-0">
          {assignable.length > 0 && (
            <SearchInput className="!h-9" value={query} autoFocus placeholder="Search unassigned tasks" aria-label="Search unassigned tasks" onChange={event => setQuery(event.target.value)} />
          )}
          {assignable.length > 0 && matches.length === 0 && <EmptyStateCard compact {...noSearchMatch('tasks', query)} onAction={() => setQuery('')} />}
          {assignable.length === 0 && (
            <EmptyStateCard compact picture="tasks-small" title="No unassigned tasks" description="Every unfinished task already has an owner. Change the owner on a task to move it." />
          )}
          {matches.length > 0 && (
            <div className="flex min-h-0 flex-col">
              <div className="flex min-h-6 items-center justify-between px-2 text-xs text-[var(--omvra-color-text-secondary)]">
                <span id="assign-tasks-heading">Unassigned</span>
                {isShort && <Button type="button" variant="link" onClick={() => setShowAll(true)}>Show all {matches.length}</Button>}
              </div>
              <ul className="assign-list" aria-labelledby="assign-tasks-heading">
                {(isShort ? matches.slice(0, FIRST_TASKS) : matches).map(task => (
                  <li key={task.id}>
                    <label className="assign-row">
                      <TaskCheckboxControl checked={chosenIds.has(task.id)} ariaLabel={task.title} onCheckedChange={checked => toggle(task.id, checked)} />
                      <span className="min-w-0 flex-1">
                        <span className="assign-title">{task.title}</span>
                        <span className="assign-details">
                          {[getMilestoneForTask(task, milestones)?.title, SIZE_LABELS[task.size || 'm'], formatShortDate(task.endDate) ?? 'No date'].filter(Boolean).join(' · ')}
                        </span>
                      </span>
                      <span className="assign-load">+{counts(task) ? getTaskLoadContributionPercent(task) : 0}%</span>
                    </label>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </DialogSurfaceBody>
        <DialogSurfaceFooter className="items-center">
          <p className="person-dialog-load" data-over={change?.overCapacity || undefined} aria-live="polite">
            {chosen.length === 0 ? '' : change?.text ?? 'This does not change the load.'}
          </p>
          <Button type="button" variant="tertiary" onClick={onClose}>Cancel</Button>
          <Button type="button" variant="primary" disabled={chosen.length === 0} onClick={() => onAssign(chosen.map(task => task.id))}>
            {chosen.length === 0 ? 'Assign tasks' : `Assign ${chosen.length} ${chosen.length === 1 ? 'task' : 'tasks'}`}
          </Button>
        </DialogSurfaceFooter>
      </DialogSurface>
    </Dialog>
  );
}

interface DeletePersonDialogProps extends PersonDialogProps {
  person: Person;
  people: Person[];
  tasks: Task[];
  statusColumns: StatusColumn[];
  loadStatuses: LoadStatuses;
  /** What else depends on them. */
  note?: string;
  /** False when nothing was changed. */
  onDelete: (handOverTo?: string) => boolean;
}

export function DeletePersonDialog({ person, people, tasks, statusColumns, loadStatuses, note, onDelete, onClose, onCloseAutoFocus }: DeletePersonDialogProps) {
  const isAgent = person.kind === 'agentic';
  // Work goes to someone of the same kind: an agent cannot take over from a person by itself.
  const receivers = useMemo(() => (isAgent ? people.filter(item => item.kind === 'agentic') : getHumans(people))
    .filter(item => item.id !== person.id)
    .map(item => ({ person: item, load: getLoad(getTasksLedBy(tasks, item.id), loadStatuses) }))
    .sort((left, right) => left.load.execution - right.load.execution || left.load.pipeline - right.load.pipeline), [isAgent, loadStatuses, people, person.id, tasks]);
  // The person with the most room, until someone else is chosen. Empty means nobody.
  const [receiverId, setReceiverId] = useState(() => receivers[0]?.person.id ?? '');
  const [failed, setFailed] = useState(false);
  const summary = describePersonDelete(person, tasks, statusColumns, receivers.length > 0);
  const canHandOver = summary.unfinished.length > 0 && receivers.length > 0;
  const receiver = receivers.find(item => item.person.id === receiverId);
  const change = canHandOver && receiver
    ? describeLoadChange(receiver.load, getLoad([...getTasksLedBy(tasks, receiverId), ...summary.unfinished], loadStatuses), receiver.person.name)
    : null;
  const id = useId();

  return (
    <Dialog open onOpenChange={open => { if (!open) onClose(); }}>
      <DialogSurface className="w-[28rem]" tint="danger" role="alertdialog" onCloseAutoFocus={onCloseAutoFocus}>
        <DialogSurfaceHeader title={`Delete ${person.name}?`} description={summary.intro} onClose={onClose} />
        <DialogSurfaceBody>
          {canHandOver && (
            <div className="space-y-1.5">
              <Label htmlFor={`${id}-receiver`}>Hand unfinished tasks to</Label>
              <NativeSelect
                id={`${id}-receiver`}
                className="w-full"
                value={receiverId}
                aria-describedby={`${id}-load`}
                onChange={event => { setReceiverId(event.target.value); setFailed(false); }}
              >
                {receivers.map(item => <option key={item.person.id} value={item.person.id}>{item.person.name}, {item.person.role || DEFAULT_PERSON_ROLE}</option>)}
                <option value="">No one, leave them without an owner</option>
              </NativeSelect>
              <p id={`${id}-load`} className="person-dialog-load" data-over={change?.overCapacity || undefined} aria-live="polite">
                {receiverId ? change?.text ?? 'This does not change their load.' : `You can assign them later${isAgent ? ' from each task' : ' from the People view'}.`}
              </p>
            </div>
          )}
          {note && <DialogHint>{note}</DialogHint>}
          <DialogHint>{summary.outcome}</DialogHint>
          {failed && (
            <p role="alert" className="text-xs leading-4 text-[var(--omvra-color-feedback-danger)]">
              Nothing was changed. One of these {isAgent ? 'agents' : 'people'} is no longer here. Choose again, or close this.
            </p>
          )}
        </DialogSurfaceBody>
        <DialogSurfaceFooter>
          <Button type="button" variant="tertiary" autoFocus onClick={onClose}>Cancel</Button>
          <Button type="button" variant="destructive" onClick={() => setFailed(!onDelete(canHandOver && receiverId ? receiverId : undefined))}>Delete {isAgent ? 'agent' : 'person'}</Button>
        </DialogSurfaceFooter>
      </DialogSurface>
    </Dialog>
  );
}
