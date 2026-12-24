import { type FormEvent, useRef, useState } from 'react';
import { X } from 'lucide-react';
import type { Person, ProjectMilestone, StatusColumn, Task, TimelineSwimlane } from '../../types';
import { resolveProjectColor } from '../../utils/projectVisual';
import { getStatusVisual, wouldCreateDependencyCycle } from '../../utils/roadmap';
import { parseISODateLocal } from '../../utils/date';
import { describeMilestoneDelete } from '../../utils/deleteSummaries';
import {
  createMilestoneDraft, editMilestoneField, getDraftFields, getDraftTaskIds, getMilestoneFields, getOutsideChanges, hasDraftChanges,
  linkDraftTasks, listFieldNames, takeSavedFields, unlinkDraftTask, type MilestoneFields,
} from '../../utils/milestoneDraft';
import { ColorField } from '../ColorField';
import { MilestoneStatusComposition } from '../MilestoneSections';
import { MilestoneLinkedTaskList, MilestoneLinkTasksPopover } from '../MilestoneTaskLinks';
import { ProjectColorDot } from '../ProjectColorDot';
import { Button } from '../ui/button';
import { Dialog } from '../ui/dialog';
import { Input } from '../ui/input';
import { Label } from '../ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '../ui/popover';
import { Textarea } from '../ui/textarea';
import { DeleteConfirmDialog } from './DeleteConfirmDialog';
import { DialogHint, DialogSurface, DialogSurfaceBody, DialogSurfaceFooter, DialogSurfaceHeader } from './DialogSurface';

const FALLBACK_COLOR = '#3B82F6';
const DAY = 24 * 60 * 60 * 1000;

interface MilestoneDialogProps {
  isOpen: boolean;
  /** The saved milestone as it is now, so changes made elsewhere show up while editing. */
  milestone?: ProjectMilestone | null;
  milestones: ProjectMilestone[];
  projects: TimelineSwimlane[];
  statusColumns: StatusColumn[];
  tasks: Task[];
  people: Person[];
  /** Chosen for a new milestone. Without it, the first project. */
  defaultProjectId?: string;
  onClose: () => void;
  onSave: (milestone: ProjectMilestone) => void;
  onUpdateTaskDependencies?: (updates: Array<{ taskId: string; dependencyIds: string[] }>) => void;
  onDelete?: (milestoneId: string) => void;
}

export function MilestoneDialog({ isOpen, milestone, onClose, ...props }: MilestoneDialogProps) {
  // Keep showing the same milestone while the panel animates out.
  const shown = useRef(milestone);
  if (isOpen) shown.current = milestone;
  const isDirty = useRef(false);

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogSurface
        aria-describedby={undefined}
        className="bottom-[5px] left-auto right-[5px] top-[5px] h-[calc(100vh-10px)] max-h-none w-[650px] translate-x-0 translate-y-0 overflow-hidden"
        onInteractOutside={event => { if (isDirty.current) event.preventDefault(); }}
      >
        <MilestoneForm
          key={shown.current?.id ?? 'new'}
          {...props}
          milestone={shown.current}
          onClose={onClose}
          onDirtyChange={dirty => { isDirty.current = dirty; }}
        />
      </DialogSurface>
    </Dialog>
  );
}

type MilestoneFormProps = Omit<MilestoneDialogProps, 'isOpen'> & { onDirtyChange: (dirty: boolean) => void };

function MilestoneForm({
  milestone = null, defaultProjectId, milestones, projects, statusColumns, tasks, people, onClose, onSave, onUpdateTaskDependencies, onDelete, onDirtyChange,
}: MilestoneFormProps) {
  const savedFields = (): MilestoneFields => {
    if (!milestone) {
      const project = projects.find(item => item.id === defaultProjectId) ?? projects[0];
      return { title: '', color: resolveProjectColor(project) || FALLBACK_COLOR, startDate: '', endDate: '', projectIds: project ? [project.id] : [], notes: '' };
    }
    const projectId = milestone.projectIds?.[0] ?? milestone.projectId;
    return getMilestoneFields(milestone, resolveProjectColor(projects.find(project => project.id === projectId)) || FALLBACK_COLOR);
  };
  const [draft, setDraft] = useState(() => createMilestoneDraft(savedFields()));
  const [dependencyEdits, setDependencyEdits] = useState<Record<string, string[]>>({});
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [addProjectOpen, setAddProjectOpen] = useState(false);
  const [container, setContainer] = useState<HTMLElement | null>(null);

  const saved = milestone ? savedFields() : draft.opened;
  const fields = getDraftFields(draft, saved);
  const { updated, clashes } = getOutsideChanges(draft, saved);
  const deletedElsewhere = Boolean(milestone) && !milestones.some(item => item.id === milestone?.id);
  const linkedTaskIds = getDraftTaskIds(draft, milestone, tasks);
  const linkedTasks = tasks.filter(task => linkedTaskIds.includes(task.id));
  const isDirty = hasDraftChanges(draft) || Object.keys(dependencyEdits).length > 0;
  onDirtyChange(isDirty);

  const edit = <K extends keyof MilestoneFields>(key: K, value: MilestoneFields[K]) => setDraft(previous => editMilestoneField(previous, saved, key, value));

  const counts = linkedTasks.reduce<Record<string, number>>((total, task) => ({ ...total, [task.status]: (total[task.status] ?? 0) + 1 }), {});
  const start = parseISODateLocal(fields.startDate);
  const end = parseISODateLocal(fields.endDate);
  const datesReversed = Boolean(start && end && end < start);
  const days = start && end && !datesReversed ? Math.round((end.getTime() - start.getTime()) / DAY) + 1 : null;
  const missing = [!fields.title.trim() && 'a name', !fields.endDate && 'an end date', fields.projectIds.length === 0 && 'a project'].filter(Boolean);
  const canSave = missing.length === 0 && !datesReversed;

  // Everything a task already depends on is kept, apart from tasks unlinked here.
  const dependencyIdsOf = (taskId: string) =>
    (dependencyEdits[taskId] ?? tasks.find(task => task.id === taskId)?.dependencyIds ?? []).filter(id => !draft.unlinked.includes(id));
  const createsCycle = (taskId: string, dependencyId: string) =>
    wouldCreateDependencyCycle(taskId, dependencyId, id => id === taskId ? [...dependencyIdsOf(id), dependencyId] : dependencyIdsOf(id));
  const toggleDependency = (taskId: string, dependencyId: string) => {
    const current = dependencyIdsOf(taskId);
    if (!current.includes(dependencyId) && createsCycle(taskId, dependencyId)) return;
    setDependencyEdits(previous => ({
      ...previous,
      [taskId]: current.includes(dependencyId) ? current.filter(id => id !== dependencyId) : [...current, dependencyId],
    }));
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!canSave) return;
    const dependencyUpdates = linkedTasks
      .map(task => ({ taskId: task.id, dependencyIds: dependencyIdsOf(task.id), before: task.dependencyIds ?? [] }))
      .filter(update => update.before.join('\n') !== update.dependencyIds.join('\n'))
      .map(({ taskId, dependencyIds }) => ({ taskId, dependencyIds }));
    if (dependencyUpdates.length > 0) onUpdateTaskDependencies?.(dependencyUpdates);
    onSave({
      ...milestone,
      id: milestone?.id || Date.now().toString(),
      title: fields.title.trim(),
      projectIds: fields.projectIds,
      projectId: fields.projectIds[0],
      startDate: fields.startDate || undefined,
      endDate: fields.endDate,
      notes: fields.notes.trim() || undefined,
      color: fields.color,
      linkedTaskIds,
    });
    onClose();
  };

  return (
    <div ref={setContainer} className="flex min-h-0 flex-1 flex-col">
      <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
        <DialogSurfaceHeader title={milestone ? 'Edit milestone' : 'New milestone'} onClose={onClose} />
        <div className="px-6 pt-3 empty:hidden">
          {deletedElsewhere ? (
            <p role="alert" className="omvra-notice omvra-notice--sm omvra-tone-warning">This milestone was deleted elsewhere. Updating it here creates it again.</p>
          ) : clashes.length > 0 ? (
            <div role="alert" className="omvra-notice omvra-notice--sm omvra-tone-warning flex items-center justify-between gap-3">
              <span>The {listFieldNames(clashes)} also changed elsewhere. Your version is kept and replaces it when you update.</span>
              <Button type="button" variant="tertiary" size="sm" onClick={() => setDraft(previous => takeSavedFields(previous, saved, clashes))}>Use the other version</Button>
            </div>
          ) : updated.length > 0 ? (
            <p role="status" className="omvra-notice omvra-notice--sm omvra-tone-info">The {listFieldNames(updated)} changed elsewhere and {updated.length === 1 && updated[0] !== 'projectIds' && updated[0] !== 'notes' ? 'is' : 'are'} shown here now. What you typed is kept.</p>
          ) : null}
        </div>
        <DialogSurfaceBody className="min-h-0 flex-1 space-y-6 overflow-y-auto pb-2">
          <div className="flex items-center gap-3">
            <ColorField label="Milestone color" value={fields.color} fallback={FALLBACK_COLOR} onChange={value => edit('color', value)} />
            <Input
              aria-label="Milestone name"
              value={fields.title}
              onChange={event => edit('title', event.target.value)}
              placeholder="Milestone name"
              className="h-11 text-lg"
              autoFocus={!milestone}
            />
          </div>

          <div className="space-y-2">
            <MilestoneStatusComposition counts={counts} totalTasks={linkedTasks.length} statusColumns={statusColumns} />
            <p className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-[var(--omvra-color-text-secondary)]">
              {linkedTasks.length === 0 ? 'Link tasks to see progress here.' : statusColumns.filter(column => counts[column.id]).map(column => {
                const visual = getStatusVisual(statusColumns, column.id);
                return (
                  <span key={column.id} className="inline-flex items-center gap-1.5 tabular-nums">
                    <span aria-hidden="true" className={`size-2 rounded-full ${visual.backgroundClassName || ''}`} style={visual.backgroundStyle} />
                    {counts[column.id]} {visual.label.toLowerCase()}
                  </span>
                );
              })}
            </p>
          </div>

          <fieldset className="space-y-2">
            <legend className="mb-2 text-xs font-medium text-[var(--omvra-color-text-body)]">Dates</legend>
            <div className="flex flex-wrap items-center gap-2 text-[13px] text-[var(--omvra-color-text-secondary)]">
              <Input type="date" aria-label="Start date" value={fields.startDate} onChange={event => edit('startDate', event.target.value)} className="w-40" />
              to
              <Input type="date" aria-label="End date" value={fields.endDate} min={fields.startDate || undefined} aria-invalid={datesReversed} aria-describedby={datesReversed ? 'milestone-dates-error' : undefined} onChange={event => edit('endDate', event.target.value)} className="w-40" />
              {days !== null && <span className="tabular-nums">{days} {days === 1 ? 'day' : 'days'}</span>}
            </div>
            {datesReversed && <p id="milestone-dates-error" className="text-xs text-[var(--omvra-color-feedback-danger)]">The end date is before the start date.</p>}
          </fieldset>

          <div className="space-y-2">
            <h3 className="text-xs font-medium text-[var(--omvra-color-text-body)]">Projects</h3>
            <div className="flex flex-wrap items-center gap-2">
              {fields.projectIds.map(id => {
                const project = projects.find(item => item.id === id);
                const name = project?.name ?? 'Unknown project';
                return (
                  <span key={id} className="omvra-pill omvra-tone-neutral max-w-60 gap-1.5 pr-1">
                    <ProjectColorDot project={project} className="size-2 shrink-0 rounded-full" />
                    <span className="truncate">{name}</span>
                    <button type="button" aria-label={`Remove ${name}`} onClick={() => edit('projectIds', fields.projectIds.filter(item => item !== id))} className="rounded-full p-0.5 outline-none hover:bg-ink/10 focus-visible:shadow-[var(--omvra-focus-ring)]"><X aria-hidden="true" /></button>
                  </span>
                );
              })}
              {projects.some(project => !fields.projectIds.includes(project.id)) && (
                <Popover open={addProjectOpen} onOpenChange={setAddProjectOpen}>
                  <PopoverTrigger asChild><Button type="button" variant="link" size="sm">Add project</Button></PopoverTrigger>
                  <PopoverContent container={container} align="start" aria-label="Add project" className="max-h-64 w-60 overflow-y-auto p-1">
                    {projects.filter(project => !fields.projectIds.includes(project.id)).map(project => (
                      <Button key={project.id} type="button" variant="ghost" size="sm" className="w-full justify-start" onClick={() => { edit('projectIds', [...fields.projectIds, project.id]); setAddProjectOpen(false); }}>
                        <ProjectColorDot project={project} className="size-2 shrink-0 rounded-full" /><span className="truncate">{project.name}</span>
                      </Button>
                    ))}
                  </PopoverContent>
                </Popover>
              )}
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="milestone-notes">Goals</Label>
            <Textarea id="milestone-notes" value={fields.notes} onChange={event => edit('notes', event.target.value)} placeholder="What should be true when this milestone is done?" className="min-h-32 resize-y" />
            <DialogHint>Supports Markdown</DialogHint>
          </div>

          <section className="space-y-3" aria-labelledby="milestone-linked-tasks">
            <div className="flex items-center justify-between gap-3">
              <h3 id="milestone-linked-tasks" className="text-xs font-medium text-[var(--omvra-color-text-body)]">Linked tasks <span className="tabular-nums text-[var(--omvra-color-text-muted)]">{linkedTasks.length}</span></h3>
              <MilestoneLinkTasksPopover
                container={container}
                milestoneId={milestone?.id}
                milestones={milestones}
                tasks={tasks}
                linkedTaskIds={linkedTaskIds}
                projects={projects}
                projectIds={fields.projectIds}
                people={people}
                statusColumns={statusColumns}
                endDate={fields.endDate}
                onLink={ids => setDraft(previous => linkDraftTasks(previous, ids))}
              />
            </div>
            <MilestoneLinkedTaskList
              tasks={linkedTasks}
              projects={projects}
              projectIds={fields.projectIds}
              people={people}
              statusColumns={statusColumns}
              endDate={fields.endDate}
              dependencyIdsOf={dependencyIdsOf}
              onUnlink={id => setDraft(previous => unlinkDraftTask(previous, id))}
              onToggleDependency={toggleDependency}
              wouldCreateDependencyCycle={createsCycle}
            />
          </section>
        </DialogSurfaceBody>
        <DialogSurfaceFooter className="items-center">
          {milestone && onDelete && <Button type="button" variant="destructive-subtle" className="mr-auto" onClick={() => setDeleteConfirmOpen(true)}>Delete</Button>}
          {missing.length > 0 && isDirty && <DialogHint>Add {missing.join(' and ')} to save.</DialogHint>}
          <Button type="button" variant="tertiary" onClick={onClose}>Cancel</Button>
          <Button type="submit" variant={milestone ? 'confirm' : 'primary'} disabled={!canSave}>{milestone ? 'Update' : 'Create'}</Button>
        </DialogSurfaceFooter>
      </form>
      {milestone && (
        <DeleteConfirmDialog
          isOpen={deleteConfirmOpen}
          title="Delete milestone?"
          description={describeMilestoneDelete(milestone, tasks)}
          confirmLabel="Delete milestone"
          onOpenChange={setDeleteConfirmOpen}
          onCancel={() => setDeleteConfirmOpen(false)}
          onConfirm={() => { setDeleteConfirmOpen(false); onDelete?.(milestone.id); onClose(); }}
        />
      )}
    </div>
  );
}
