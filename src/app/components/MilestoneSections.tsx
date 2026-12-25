import { TriangleAlert } from 'lucide-react';
import {
  getMilestoneHealthVisual,
  getStatusVisual,
  type RoadmapMilestoneSummary,
} from '../utils/roadmap';
import { DateRangeLabel } from './DateRangeLabel';
import { ProjectBadge } from './ProjectBadge';
import type { StatusColumn, Task, TaskStatus, TimelineSwimlane } from '../types';
import { EmptyStateCard } from './EmptyStateCard';
import { EMPTY_STATES, noSearchMatch } from './emptyStates';
import { DependencyStatusPill } from './TaskSummarySection';
import { DialogSurfaceSection } from './dialogs/DialogSurface';
import { TaskCheckboxControl } from './TaskCheckboxControl';
import { Badge } from './ui/badge';
import { Input } from './ui/input';
import { Label } from './ui/label';
import { CalendarIcon } from './icons/CalendarIcon';
import { MagnifierIcon } from './icons/MagnifierIcon';

type MilestoneStatusColumn = StatusColumn[];

const MAX_PROGRESS_PIECES = 24;

export function MilestoneStatusComposition({
  counts,
  totalTasks,
  statusColumns,
}: {
  counts: Record<string, number>;
  totalTasks: number;
  statusColumns: MilestoneStatusColumn;
}) {
  const listed = [...statusColumns].reverse().filter(column => counts[column.id]);
  const label = listed.map(column => `${counts[column.id]} ${getStatusVisual(statusColumns, column.id).label.toLowerCase()}`).join(', ');
  // One piece per task, until the pieces get too small to count.
  const showsEachTask = totalTasks <= MAX_PROGRESS_PIECES;

  return (
    <div className="milestone-progress" role="img" aria-label={totalTasks === 0 ? 'No linked tasks' : `Progress: ${label}`}>
      {listed.flatMap(column => {
        const count = counts[column.id];
        const visual = getStatusVisual(statusColumns, column.id);
        return Array.from({ length: showsEachTask ? count : 1 }, (_, index) => (
          <span
            key={`${column.id}-${index}`}
            className={visual.backgroundClassName}
            style={{ ...visual.backgroundStyle, flexGrow: showsEachTask ? 1 : count }}
            title={`${count} ${visual.label} task${count === 1 ? '' : 's'}`}
          />
        ));
      })}
    </div>
  );
}

export function MilestoneSummaryCard({
  projects,
  summary,
  statusColumns,
  startDate,
  endDate,
}: {
  projects: TimelineSwimlane[];
  summary: RoadmapMilestoneSummary;
  statusColumns: MilestoneStatusColumn;
  startDate?: string;
  endDate?: string;
}) {
  const healthVisual = getMilestoneHealthVisual(summary.health);

  return (
    <>
      <section className="space-y-4">
        <h3 className="text-[14px] font-semibold text-[var(--omvra-color-text-secondary)]">Basic Information</h3>
        <DialogSurfaceSection className="grid grid-cols-1 gap-3 rounded-smooth-[12px] border-0 bg-[rgba(113,113,122,0.05)] px-4 py-4 shadow-none sm:grid-cols-2 sm:gap-x-10 sm:gap-y-3">
          <div className="space-y-3">
            <div>
              <div className="text-[12px] font-medium text-[var(--omvra-color-text-secondary)]">Projects:</div>
              <div className="mt-2 flex flex-wrap gap-2">
                {projects.length > 0 ? projects.map(project => (
                  <ProjectBadge
                    key={project.id}
                    project={project}
                    className="inline-flex items-center gap-1.5 rounded-full border border-ink/10 bg-card px-2 py-0.5 text-[11px] font-semibold text-[var(--omvra-color-text-secondary)]"
                  />
                )) : (
                  <span className="text-[12px] text-[var(--omvra-color-text-secondary)]">Unknown project</span>
                )}
              </div>
            </div>
            <div>
              <div className="text-[12px] font-medium text-[var(--omvra-color-text-secondary)]">Start Date</div>
              <div className="mt-2 flex items-center gap-1.5">
                <CalendarIcon className="size-4 text-[var(--omvra-color-text-secondary)]" />
                <span className="rounded-full border border-ink/10 bg-card px-2 py-0.5 text-[11px] font-semibold text-[var(--omvra-color-text-secondary)]">
                  <DateRangeLabel startDate={startDate} className="" />
                </span>
              </div>
            </div>
            <div>
              <div className="text-[12px] font-medium text-[var(--omvra-color-text-secondary)]">End Date</div>
              <div className="mt-2 flex items-center gap-1.5">
                <CalendarIcon className="size-4 text-[var(--omvra-color-text-secondary)]" />
                <span className="rounded-full border border-ink/10 bg-card px-2 py-0.5 text-[11px] font-semibold text-[var(--omvra-color-text-secondary)]">
                  <DateRangeLabel endDate={endDate} className="" />
                </span>
              </div>
            </div>
          </div>
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <div className="text-[12px] font-medium text-[var(--omvra-color-text-secondary)]">Health</div>
                <Badge variant="outline" className={`mt-2 ${healthVisual.className}`}>
                  {healthVisual.label}
                </Badge>
              </div>
              <div className="shrink-0 rounded-full border border-ink/10 bg-card px-2 py-0.5 text-[11px] font-semibold text-[var(--omvra-color-text-secondary)]">
                {summary.completedTasks} / {summary.totalTasks}
              </div>
            </div>
            <div>
              <div className="text-[12px] font-medium text-[var(--omvra-color-text-secondary)]">Completion</div>
              <div className="mt-2 text-[14px] font-medium text-[light-dark(#1f2937,var(--omvra-color-text-body))]">
                {summary.completionPercent}% ({summary.completedTasks} of {summary.totalTasks} tasks)
              </div>
            </div>
          </div>
        </DialogSurfaceSection>
      </section>

      <section className="space-y-4">
        <h3 className="text-[14px] font-semibold text-[var(--omvra-color-text-secondary)]">Status Composition</h3>
        <DialogSurfaceSection className="rounded-smooth-[12px] border-0 bg-[rgba(113,113,122,0.05)] px-4 py-4 shadow-none">
          <MilestoneStatusComposition
            counts={summary.counts}
            totalTasks={summary.totalTasks}
            statusColumns={statusColumns}
          />
          <div className="mt-4 flex flex-wrap gap-1.5">
            {(['open', 'in-progress', 'under-review', 'done'] as TaskStatus[]).map(status => {
              const count = summary.counts[status] || 0;
              if (count === 0) return null;
              const visual = getStatusVisual(statusColumns, status);
              return (
                <span
                  key={status}
                  className="inline-flex items-center gap-1 rounded-full border border-ink/5 bg-card px-2 py-0.5 text-[12px] font-bold text-[var(--omvra-color-text-secondary)]"
                >
                  <span className={`size-2 rounded-full ${visual.backgroundClassName || ''}`} style={visual.backgroundStyle} />
                  {count}
                </span>
              );
            })}
          </div>
        </DialogSurfaceSection>
      </section>
    </>
  );
}

export function MilestoneLinkedTasksSection({
  tasks,
  lateTaskIds,
  statusColumns,
  searchQuery,
  onSearchQueryChange,
  onTaskClick,
  onLinkTasks,
}: {
  tasks: Task[];
  lateTaskIds: Set<string>;
  statusColumns: MilestoneStatusColumn;
  searchQuery: string;
  onSearchQueryChange: (value: string) => void;
  onTaskClick: (task: Task) => void;
  onLinkTasks?: () => void;
}) {
  return (
    <section className="space-y-6">
      <h3 className="text-[14px] font-semibold text-[var(--omvra-color-text-secondary)]">Dependencies</h3>

      <div className="space-y-1">
        <label htmlFor="milestone-task-search" className="text-[12px] font-medium text-[var(--omvra-color-text-secondary)]">
          Search task:
        </label>
        <div className="relative">
          <MagnifierIcon className="pointer-events-none absolute left-3 top-1/2 z-10 size-[18px] -translate-y-1/2" />
          <Input
            type="search"
            id="milestone-task-search"
            value={searchQuery}
            onChange={(event) => onSearchQueryChange(event.target.value)}
            placeholder="Task name"
            className="pl-8"
          />
        </div>
      </div>

      {tasks.length === 0 ? (
        searchQuery.trim()
          ? <EmptyStateCard compact {...noSearchMatch('linked tasks', searchQuery)} onAction={() => onSearchQueryChange('')} />
          : <EmptyStateCard compact {...EMPTY_STATES.milestoneTasks} onAction={onLinkTasks} />
      ) : (
        <DialogSurfaceSection className="omvra-surface relative h-[320px] overflow-hidden !p-0">
          <div className="feathered-scrollbar h-full overflow-y-scroll">
            <div className="pointer-events-none sticky top-[calc(100%-1.5rem)] z-10 -mb-6 h-6 bg-gradient-to-t from-card via-card/92 to-transparent" />
            <div className="divide-y divide-ink/5">
              {tasks.map(task => {
                const isLate = lateTaskIds.has(task.id);
                const statusVisual = getStatusVisual(statusColumns, task.status);
                const dependencyTasks = (task.dependencyIds || [])
                  .map(dependencyId => tasks.find(item => item.id === dependencyId))
                  .filter((item): item is Task => Boolean(item));
                return (
                  <button
                    key={task.id}
                    type="button"
                    onClick={() => onTaskClick(task)}
                    className="flex w-full items-start justify-between gap-3 p-3 text-left transition-colors hover:bg-[light-dark(#f8fafc,var(--omvra-color-surface-subtle))] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--omvra-color-focus)]"
                  >
                    <span className="min-w-0 pl-1">
                      <span className="block break-words text-[12px] font-medium leading-5 text-[var(--omvra-color-text-body)] [overflow-wrap:anywhere]">
                        {task.title}
                      </span>
                      <span className="mt-1 block text-xs leading-5 text-[light-dark(#7b8190,var(--omvra-color-text-secondary))]">
                        <DateRangeLabel startDate={task.startDate} endDate={task.endDate} />
                      </span>
                      {dependencyTasks.length > 0 && (
                        <span className="mt-1 block break-words text-xs leading-5 text-[light-dark(#7b8190,var(--omvra-color-text-secondary))] [overflow-wrap:anywhere]">
                          Depends on {dependencyTasks.map(item => item.title).join(', ')}
                        </span>
                      )}
                    </span>
                    <span className="flex shrink-0 items-center gap-2">
                      {isLate && <TriangleAlert className="size-4 text-red-700" />}
                      <DependencyStatusPill
                        label={statusVisual.label}
                        statusColor={statusVisual.color}
                      />
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </DialogSurfaceSection>
      )}
    </section>
  );
}

export function MilestoneDependencyEditor({
  task,
  dependencyOptions,
  selectedDependencyIds,
  onToggleDependency,
  wouldCreateDependencyCycle,
}: {
  task: Task;
  dependencyOptions: Task[];
  selectedDependencyIds: string[];
  onToggleDependency: (taskId: string, dependencyId: string) => void;
  wouldCreateDependencyCycle: (taskId: string, dependencyId: string) => boolean;
}) {
  return (
    <div className="mt-3 border-l border-[light-dark(#dbe4f1,var(--omvra-color-border-default))] pl-7">
      <div className="mb-2 text-xs font-medium uppercase tracking-wide text-[light-dark(#7b8190,var(--omvra-color-text-secondary))]">
        Depends on
      </div>
      <div className="grid gap-1.5">
        {dependencyOptions.map(option => {
          const isSelected = selectedDependencyIds.includes(option.id);
          const createsCycle = !isSelected && wouldCreateDependencyCycle(task.id, option.id);

          return (
            <label
              key={option.id}
              className={`flex items-center gap-2 text-xs text-[light-dark(#4b5563,var(--omvra-color-text-body))] ${
                createsCycle ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'
              }`}
            >
              <TaskCheckboxControl
                checked={isSelected}
                disabled={createsCycle}
                ariaLabel={`${task.title} depends on ${option.title}`}
                onCheckedChange={() => onToggleDependency(task.id, option.id)}
              />
              <span className="min-w-0 flex-1 truncate">{option.title}</span>
              {createsCycle && (
                <span className="group relative shrink-0">
                  <span
                    tabIndex={0}
                    aria-label="Why this dependency is blocked"
                    className="inline-flex min-h-5 items-center rounded-full border border-ink/10 bg-card px-2 py-0.5 text-[11px] font-semibold leading-none text-[var(--omvra-color-text-secondary)] outline-none transition-colors hover:bg-[light-dark(#f5f5f5,var(--omvra-color-surface-subtle))] focus-visible:ring-2 focus-visible:ring-[var(--omvra-color-focus)]"
                  >
                    Blocked
                  </span>
                  <span
                    role="tooltip"
                    className="pointer-events-none absolute bottom-full right-0 z-50 mb-2 hidden w-max max-w-[260px] rounded-xl bg-[light-dark(#303038,#4a4a52)] px-3 py-2 text-[11px] leading-4 text-white shadow-lg group-hover:block group-focus-within:block"
                  >
                    This dependency cannot be added because it would create a circular dependency chain where these tasks end up blocking each other.
                  </span>
                </span>
              )}
            </label>
          );
        })}
      </div>
    </div>
  );
}
