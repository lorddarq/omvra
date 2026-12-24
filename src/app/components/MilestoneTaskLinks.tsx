import { useMemo, useState } from 'react';
import { GitBranch } from 'lucide-react';
import type { Person, ProjectMilestone, StatusColumn, Task, TimelineSwimlane } from '../types';
import { getMilestoneForTask, getStatusVisual, getTaskProjectIds } from '../utils/roadmap';
import { parseISODateLocal } from '../utils/date';
import { TASK_PRIORITY_ICONS } from './taskPriorityIcons';
import { DependencyStatusPill } from './TaskSummarySection';
import { MilestoneDependencyEditor } from './MilestoneSections';
import { EmptyStateCard } from './EmptyStateCard';
import { noSearchMatch } from './emptyStates';
import { ProjectColorDot } from './ProjectColorDot';
import { TaskCheckboxControl } from './TaskCheckboxControl';
import { UserIcon } from './icons/UserIcon';
import { AgentIcon } from './icons/AgentIcon';
import { MagnifierIcon } from './icons/MagnifierIcon';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Popover, PopoverContent, PopoverTrigger } from './ui/popover';

const shortDate = (value?: string) => {
  const date = value ? parseISODateLocal(value) : null;
  return date ? date.toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) : 'No date';
};
const endsAfter = (task: Task, endDate: string) => Boolean(task.endDate && endDate && task.endDate > endDate);

/** One group per project. A task in several projects is listed once, under the first that the milestone has. */
function groupByProject(tasks: Task[], projectIds: string[], projects: TimelineSwimlane[]) {
  const groups = new Map<string, Task[]>();
  tasks.forEach(task => {
    const ids = getTaskProjectIds(task);
    const id = ids.find(item => projectIds.includes(item)) ?? ids[0] ?? '';
    groups.set(id, [...(groups.get(id) ?? []), task]);
  });
  return [...groups].map(([id, items]) => ({ id, project: projects.find(project => project.id === id), tasks: items }));
}

interface MilestoneLinkedTaskListProps {
  tasks: Task[];
  projects: TimelineSwimlane[];
  projectIds: string[];
  people: Person[];
  statusColumns: StatusColumn[];
  endDate: string;
  dependencyIdsOf: (taskId: string) => string[];
  onUnlink: (taskId: string) => void;
  onToggleDependency: (taskId: string, dependencyId: string) => void;
  wouldCreateDependencyCycle: (taskId: string, dependencyId: string) => boolean;
}

export function MilestoneLinkedTaskList({
  tasks, projects, projectIds, people, statusColumns, endDate, dependencyIdsOf, onUnlink, onToggleDependency, wouldCreateDependencyCycle,
}: MilestoneLinkedTaskListProps) {
  const [openTaskId, setOpenTaskId] = useState<string | null>(null);
  return (
    <div className="space-y-4">
      {groupByProject(tasks, projectIds, projects).map(group => (
        <section key={group.id} aria-label={group.project?.name ?? 'No project'}>
          <h4 className="flex items-center gap-2 pb-1 text-xs font-medium text-[var(--omvra-color-text-secondary)]">
            <ProjectColorDot project={group.project} className="size-2 rounded-full" />
            <span className="min-w-0 truncate">{group.project?.name ?? 'No project'}</span>
            <span className="tabular-nums text-[var(--omvra-color-text-muted)]">{group.tasks.length}</span>
          </h4>
          <ul>
            {group.tasks.map(task => {
              const person = people.find(item => item.id === task.assigneeId);
              const PersonIcon = person?.kind === 'agentic' ? AgentIcon : UserIcon;
              const priority = TASK_PRIORITY_ICONS[task.priority ?? 'normal'];
              const status = getStatusVisual(statusColumns, task.status);
              const dependencyCount = dependencyIdsOf(task.id).length;
              const late = endsAfter(task, endDate);
              const isOpen = openTaskId === task.id;
              const options = tasks.filter(item => item.id !== task.id);
              return (
                <li key={task.id} className="group border-t border-[var(--omvra-color-border-subtle)] py-1">
                  <div className="flex min-h-8 items-center gap-2 text-[13px]">
                    <img src={priority.src} alt={priority.label} className="size-4 shrink-0" />
                    <span className="min-w-0 flex-1 truncate text-[var(--omvra-color-text-body)]" title={task.title}>{task.title}</span>
                    {options.length > 0 && (
                      <Button
                        type="button" variant="ghost" size="sm"
                        className={`gap-1 px-1.5 text-xs ${dependencyCount > 0 || isOpen ? '' : 'opacity-0 focus-visible:opacity-100 group-hover:opacity-100'}`}
                        aria-expanded={isOpen}
                        aria-label={`Dependencies of ${task.title}: ${dependencyCount}`}
                        title="Dependencies"
                        onClick={() => setOpenTaskId(isOpen ? null : task.id)}
                      >
                        <GitBranch className="size-3.5" aria-hidden="true" />{dependencyCount || ''}
                      </Button>
                    )}
                    <DependencyStatusPill label={status.label} statusColor={status.color} />
                    <span className="flex w-24 shrink-0 items-center gap-1 text-xs text-[var(--omvra-color-text-secondary)]">
                      <PersonIcon className="size-4 shrink-0" aria-hidden="true" />
                      <span className="truncate">{person?.name ?? 'Unassigned'}</span>
                    </span>
                    <span className="relative flex w-16 shrink-0 justify-end text-xs">
                      <span
                        className={`tabular-nums group-focus-within:invisible group-hover:invisible ${late ? 'text-[var(--omvra-color-feedback-warning)]' : 'text-[var(--omvra-color-text-secondary)]'}`}
                        title={late ? 'Ends after the milestone' : undefined}
                      >
                        {shortDate(task.endDate)}{late && <span className="sr-only">, ends after the milestone</span>}
                      </span>
                      <button
                        type="button"
                        onClick={() => onUnlink(task.id)}
                        aria-label={`Unlink ${task.title}`}
                        title="Its dependencies in this milestone are cleared when you save"
                        className="absolute right-0 rounded px-1 font-medium text-[var(--omvra-color-feedback-danger)] opacity-0 outline-none focus-visible:shadow-[var(--omvra-focus-ring)] group-focus-within:opacity-100 group-hover:opacity-100"
                      >
                        Unlink
                      </button>
                    </span>
                  </div>
                  {isOpen && (
                    <div className="pb-2 pl-4">
                      <MilestoneDependencyEditor
                        task={task}
                        dependencyOptions={options}
                        selectedDependencyIds={dependencyIdsOf(task.id)}
                        onToggleDependency={onToggleDependency}
                        wouldCreateDependencyCycle={wouldCreateDependencyCycle}
                      />
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}

interface MilestoneLinkTasksPopoverProps {
  container: HTMLElement | null;
  milestoneId?: string;
  milestones: ProjectMilestone[];
  tasks: Task[];
  linkedTaskIds: string[];
  projects: TimelineSwimlane[];
  projectIds: string[];
  people: Person[];
  statusColumns: StatusColumn[];
  endDate: string;
  onLink: (taskIds: string[]) => void;
}

export function MilestoneLinkTasksPopover({
  container, milestoneId, milestones, tasks, linkedTaskIds, projects, projectIds, people, statusColumns, endDate, onLink,
}: MilestoneLinkTasksPopoverProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const candidates = useMemo(() => !open ? [] : tasks.filter(task => !task.archived
    && !linkedTaskIds.includes(task.id)
    && getTaskProjectIds(task).some(id => projectIds.includes(id))), [linkedTaskIds, open, projectIds, tasks]);
  const search = query.trim().toLowerCase();
  const visible = search ? candidates.filter(task => task.title.toLowerCase().includes(search)) : candidates;
  const chosen = candidates.filter(task => selected.includes(task.id));
  const lateCount = chosen.filter(task => endsAfter(task, endDate)).length;
  const scope = projectIds.length === 1 ? 'this project' : projectIds.length === 2 ? 'both projects' : `all ${projectIds.length} projects`;

  const change = (next: boolean) => {
    setOpen(next);
    setQuery('');
    setSelected([]);
  };

  return (
    <Popover open={open} onOpenChange={change}>
      <PopoverTrigger asChild>
        <Button type="button" variant="tertiary" size="sm" disabled={projectIds.length === 0}>Link tasks</Button>
      </PopoverTrigger>
      <PopoverContent
        container={container}
        align="end"
        collisionPadding={16}
        aria-label="Link tasks"
        className="flex max-h-[min(440px,var(--radix-popover-content-available-height))] w-[420px] max-w-[calc(100vw-3rem)] flex-col p-0"
      >
        <div className="relative p-3 pb-2">
          <MagnifierIcon className="pointer-events-none absolute left-5 top-1/2 z-10 size-[18px] -translate-y-[calc(50%-2px)]" />
          <Input
            type="search"
            value={query}
            onChange={event => setQuery(event.target.value)}
            placeholder={`Search tasks in ${scope}`}
            aria-label={`Search tasks in ${scope}`}
            className="pl-8"
          />
        </div>
        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain px-3 py-1">
          {visible.length === 0 && (search
            ? <EmptyStateCard compact {...noSearchMatch('tasks', query)} onAction={() => setQuery('')} />
            : <p className="py-4 text-center text-xs text-[var(--omvra-color-text-secondary)]">{`Every task in ${scope} is already linked.`}</p>
          )}
          {groupByProject(visible, projectIds, projects).map(group => (
            <fieldset key={group.id}>
              <legend className="flex items-center gap-2 pb-1 text-xs font-medium text-[var(--omvra-color-text-secondary)]">
                <ProjectColorDot project={group.project} className="size-2 rounded-full" />{group.project?.name ?? 'No project'}
              </legend>
              {group.tasks.map(task => {
                const other = getMilestoneForTask(task, milestones);
                const person = people.find(item => item.id === task.assigneeId);
                const late = endsAfter(task, endDate);
                return (
                  <label key={task.id} className="flex cursor-pointer items-start gap-2 rounded-lg px-2 py-1.5 focus-within:bg-[var(--omvra-color-surface-hover)] hover:bg-[var(--omvra-color-surface-hover)]">
                    <TaskCheckboxControl
                      checked={selected.includes(task.id)}
                      ariaLabel={`Link ${task.title}`}
                      onCheckedChange={checked => setSelected(previous => checked ? [...previous, task.id] : previous.filter(id => id !== task.id))}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] leading-4 text-[var(--omvra-color-text-body)]">{task.title}</span>
                      <span className="block text-xs leading-4 text-[var(--omvra-color-text-secondary)]">
                        {[getStatusVisual(statusColumns, task.status).label, person?.name, shortDate(task.endDate)].filter(Boolean).join(' · ')}
                        {late && <span className="text-[var(--omvra-color-feedback-warning)]"> · Ends after the milestone</span>}
                        {other && other.id !== milestoneId && <> · Moves here from “{other.title}”</>}
                      </span>
                    </span>
                  </label>
                );
              })}
            </fieldset>
          ))}
        </div>
        <div className="flex items-center justify-between gap-3 p-3">
          <p role="status" className="text-xs text-[var(--omvra-color-text-secondary)]">
            {chosen.length} selected{lateCount > 0 && ` · ${lateCount} ${lateCount === 1 ? 'ends' : 'end'} after the milestone`}
          </p>
          <Button type="button" variant="confirm" size="sm" disabled={chosen.length === 0} onClick={() => { onLink(chosen.map(task => task.id)); change(false); }}>
            {chosen.length === 0 ? 'Link tasks' : `Link ${chosen.length} ${chosen.length === 1 ? 'task' : 'tasks'}`}
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
