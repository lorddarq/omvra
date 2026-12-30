import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { TriangleAlert } from 'lucide-react';
import { AgentWorkGlow } from '../AgentWorkGlow';
import { ProjectMilestone, StatusColumn, Task, TimelineSwimlane } from '../../types';
import { getProjectVisual } from '../../utils/projectVisual';
import { LONG_BAR_WIDTH } from '../../utils/trackAllocation';
import { formatMonthLabel } from '../../utils/dateRange';
import {
  getStatusVisual,
  getMilestoneProjectIds,
  getTasksForMilestone,
  isMilestoneComplete,
  summarizeMilestone,
  type MilestoneHealth,
} from '../../utils/roadmap';
import { parseISODateLocal, toLocalISODate } from '../../utils/date';
import {
  addCalendarDays,
  buildDateRangeFromDates,
  buildDateSequence,
  daysBetweenLocal,
  findMonthInView,
  getMonthKey,
  getMonthScrollLeft,
  startOfLocalDay,
} from '../../utils/timeSurface';
import type { WorkspaceReadModel } from '../../domain/workspaceReadModel';
import { filterMilestonesByArchiveVisibility, filterTasksByArchiveVisibility } from '../../utils/archiving';
import { useFixedTimeSurfaceNavigation } from '../../hooks/useFixedTimeSurfaceNavigation.ts';
import { DayColumns } from '../DayColumns';
import { EmptyStateCard } from '../EmptyStateCard';
import { EMPTY_STATES } from '../emptyStates';
import { DayHeaderCell } from '../headers/DayHeaderCell';
import { RoadmapMilestoneSidebar } from '../RoadmapMilestoneSidebar';
import { RoadmapToolbar, type RoadmapDateWindow } from '../RoadmapToolbar';
import { HorizontalScrollbar } from '../HorizontalScrollbar';
import { TASK_PRIORITY_ICONS } from '../taskPriorityIcons';
import { getAttentionState, type AttentionKind } from '../../utils/attention';
import type { ArchiveVisibility } from '../../utils/archiving';

interface RoadmapViewProps {
  milestones: ProjectMilestone[];
  tasks: Task[];
  projects: TimelineSwimlane[];
  statusColumns: StatusColumn[];
  customScrollbarsEnabled?: boolean;
  readModel?: WorkspaceReadModel;
  showCompleted: boolean;
  onAddMilestone: () => void;
  /** Opens the milestone where its tasks can be linked. */
  onLinkTasks: (milestone: ProjectMilestone) => void;
  onMilestoneClick: (milestone: ProjectMilestone) => void;
  onTaskClick: (task: Task) => void;
  /** Where this view was when it was last open. Read once. */
  initialScroll?: { scrollLeft: number; scrollTop: number };
  onScroll?: (state: { scrollLeft: number; scrollTop: number }) => void;
}

interface RoadmapRow {
  milestone: ProjectMilestone;
  projects: TimelineSwimlane[];
  summary: ReturnType<typeof summarizeMilestone>;
  visibleLinkedTasks: Task[];
  top: number;
  height: number;
}

const DAY_WIDTH = 60;
const LEFT_WIDTH = 280;
/** On a small window the milestone column gives room to the dates. */
const NARROW_LEFT_WIDTH = 220;
const NARROW_VIEWPORT = 900;
const HEADER_HEIGHT = 48;
const BAR_HEIGHT = 34;
/** Space between a bar and the edges of its days. */
const BAR_GAP = 4;
const TASK_ROW_HEIGHT = 42;
const ROW_PADDING_TOP = 12;
/** Room under the bars for the deadline label. */
const DEADLINE_HEIGHT = 38;
const MIN_ROADMAP_ROW_HEIGHT = 152;
const CHART_PADDING_BOTTOM = 24;

/** From the end of a bar to the start of the bar that waits for it. The arrow always enters from the left. */
function getDependencyPath(fromX: number, fromY: number, toX: number, toY: number): string {
  if (toX - fromX >= 24) return `M ${fromX} ${fromY} H ${Math.min(toX - 12, fromX + 36)} V ${toY} H ${toX}`;
  // The waiting bar starts before the other one ends: go around, between the rows.
  const betweenY = toY + (toY > fromY ? -1 : 1) * TASK_ROW_HEIGHT / 2;
  return `M ${fromX} ${fromY} H ${fromX + 12} V ${betweenY} H ${toX - 14} V ${toY} H ${toX}`;
}

function isMilestoneInDateWindow(milestone: ProjectMilestone, dateWindow: RoadmapDateWindow): boolean {
  if (dateWindow === 'all') return true;
  const milestoneEnd = parseISODateLocal(milestone.endDate);
  if (!milestoneEnd) return false;

  const today = startOfLocalDay(new Date());

  if (dateWindow === 'overdue') {
    return milestoneEnd.getTime() < today.getTime();
  }

  const windowEnd = addCalendarDays(today, Number(dateWindow));
  return milestoneEnd.getTime() >= today.getTime() && milestoneEnd.getTime() <= windowEnd.getTime();
}

function getDateRange(milestones: ProjectMilestone[], tasks: Task[]): { start: Date; end: Date } {
  const dates: Date[] = [];

  milestones.forEach(milestone => {
    const start = milestone.startDate ? parseISODateLocal(milestone.startDate) : null;
    const end = parseISODateLocal(milestone.endDate);
    if (start) dates.push(start);
    if (end) dates.push(end);

    getTasksForMilestone(milestone, tasks).forEach(task => {
      const taskStart = task.startDate ? parseISODateLocal(task.startDate) : null;
      const taskEnd = task.endDate ? parseISODateLocal(task.endDate) : null;
      if (taskStart) dates.push(taskStart);
      if (taskEnd) dates.push(taskEnd);
    });
  });

  return buildDateRangeFromDates(dates, {
    includeToday: true,
    padStartDays: 7,
    padEndDays: 14,
    fallbackStartOffsetDays: -7,
    fallbackEndOffsetDays: 90,
  });
}

function getTaskLeft(task: Task, timelineStart: Date): number {
  const taskStart = task.startDate ? parseISODateLocal(task.startDate) : null;
  return Math.max(0, daysBetweenLocal(timelineStart, taskStart || timelineStart) * DAY_WIDTH);
}

function getTaskWidth(task: Task): number {
  const taskStart = task.startDate ? parseISODateLocal(task.startDate) : null;
  const taskEnd = task.endDate ? parseISODateLocal(task.endDate) : taskStart;
  if (!taskStart || !taskEnd) return DAY_WIDTH * 2;
  return Math.max(DAY_WIDTH * 1.5, (daysBetweenLocal(taskStart, taskEnd) + 1) * DAY_WIDTH);
}

function sortRoadmapTasks(tasks: Task[]): Task[] {
  const sortedByDate = [...tasks].sort((a, b) => {
    const dateCompare = (a.startDate || '').localeCompare(b.startDate || '');
    if (dateCompare !== 0) return dateCompare;
    return a.title.localeCompare(b.title);
  });
  const taskById = new Map(sortedByDate.map(task => [task.id, task]));
  const visitedTaskIds = new Set<string>();
  const visitingTaskIds = new Set<string>();
  const orderedTasks: Task[] = [];

  const visit = (task: Task) => {
    if (visitedTaskIds.has(task.id)) return;
    if (visitingTaskIds.has(task.id)) {
      orderedTasks.push(task);
      visitedTaskIds.add(task.id);
      return;
    }

    visitingTaskIds.add(task.id);
    (task.dependencyIds || []).forEach(dependencyId => {
      const dependencyTask = taskById.get(dependencyId);
      if (dependencyTask) visit(dependencyTask);
    });
    visitingTaskIds.delete(task.id);

    if (!visitedTaskIds.has(task.id)) {
      visitedTaskIds.add(task.id);
      orderedTasks.push(task);
    }
  };

  sortedByDate.forEach(visit);
  return orderedTasks;
}

function getRoadmapRowHeight(taskCount: number): number {
  return Math.max(MIN_ROADMAP_ROW_HEIGHT, ROW_PADDING_TOP + taskCount * TASK_ROW_HEIGHT + DEADLINE_HEIGHT);
}

export function RoadmapView({
  milestones,
  tasks,
  projects,
  statusColumns,
  customScrollbarsEnabled = true,
  readModel,
  showCompleted,
  onAddMilestone,
  onLinkTasks,
  onMilestoneClick,
  onTaskClick,
  initialScroll,
  onScroll,
}: RoadmapViewProps) {
  const chartScrollRef = useRef<HTMLDivElement>(null);
  const chartViewportRef = useRef<HTMLDivElement>(null);
  const roadmapHeaderSurfaceRef = useRef<HTMLDivElement>(null);
  const roadmapSidebarSurfaceRef = useRef<HTMLDivElement>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [projectFilter, setProjectFilter] = useState('all');
  const [healthFilter, setHealthFilter] = useState<MilestoneHealth | 'all'>('all');
  const [dateWindow, setDateWindow] = useState<RoadmapDateWindow>('all');
  const [archiveVisibility, setArchiveVisibility] = useState<ArchiveVisibility>('active');
  const [chartViewport, setChartViewport] = useState({ width: 0, height: 0 });
  const [monthInView, setMonthInView] = useState(0);
  const enrichedMilestoneById = readModel?.milestonesById;

  const filteredMilestones = useMemo(() => {
    const normalizedSearch = searchQuery.trim().toLowerCase();
    return filterMilestonesByArchiveVisibility(milestones, archiveVisibility)
      .filter(milestone => showCompleted || !isMilestoneComplete(milestone, tasks, statusColumns))
      .filter(milestone => {
        if (!normalizedSearch) return true;
        const enrichedMilestone = enrichedMilestoneById?.get(milestone.id);
        const milestoneProjects = enrichedMilestone?.projects
          ?? projects.filter(project => getMilestoneProjectIds(milestone).includes(project.id));
        const summary = enrichedMilestone?.summary ?? summarizeMilestone(milestone, tasks, statusColumns);
        const searchableText = [
          milestone.title,
          milestone.notes,
          ...milestoneProjects.map(project => project.name),
          ...summary.linkedTasks.map(task => `${task.title} ${task.notes || ''}`),
        ].join(' ').toLowerCase();
        return searchableText.includes(normalizedSearch);
      })
      .filter(milestone => {
        if (projectFilter === 'all') return true;
        const enrichedMilestone = enrichedMilestoneById?.get(milestone.id);
        return enrichedMilestone
          ? enrichedMilestone.projects.some(project => project.id === projectFilter)
          : getMilestoneProjectIds(milestone).includes(projectFilter);
      })
      .filter(milestone => {
        const summary = enrichedMilestoneById?.get(milestone.id)?.summary ?? summarizeMilestone(milestone, tasks, statusColumns);
        return healthFilter === 'all' || summary.health === healthFilter;
      })
      .filter(milestone => isMilestoneInDateWindow(milestone, dateWindow))
      .sort((a, b) => a.endDate.localeCompare(b.endDate));
  }, [archiveVisibility, dateWindow, enrichedMilestoneById, healthFilter, milestones, projectFilter, projects, searchQuery, showCompleted, statusColumns, tasks]);

  const hasActiveFilters = archiveVisibility !== 'active' || searchQuery.trim() !== '' || projectFilter !== 'all' || healthFilter !== 'all' || dateWindow !== 'all';
  const range = useMemo(() => getDateRange(filteredMilestones, tasks), [filteredMilestones, tasks]);
  const allDates = useMemo(() => buildDateSequence(range), [range]);
  const months = useMemo(() => {
    const groups: Array<{ key: string; date: Date; startPx: number; endPx: number; width: number }> = [];
    allDates.forEach((date, index) => {
      const key = getMonthKey(date);
      let month = groups[groups.length - 1];
      if (month?.key !== key) {
        month = { key, date, startPx: index * DAY_WIDTH, endPx: index * DAY_WIDTH, width: 0 };
        groups.push(month);
      }
      month.width += DAY_WIDTH;
      month.endPx += DAY_WIDTH;
    });
    return groups;
  }, [allDates]);
  const rowSummaries = useMemo(() => {
    return filteredMilestones.map(milestone => {
      const enrichedMilestone = enrichedMilestoneById?.get(milestone.id);
      const summary = enrichedMilestone?.summary ?? summarizeMilestone(milestone, tasks, statusColumns);
      return {
        milestone,
        projects: enrichedMilestone?.projects
          ?? projects.filter(project => getMilestoneProjectIds(milestone).includes(project.id)),
        summary,
        visibleLinkedTasks: filterTasksByArchiveVisibility(summary.linkedTasks, archiveVisibility === 'active' ? 'active' : 'all'),
      };
    });
  }, [archiveVisibility, enrichedMilestoneById, filteredMilestones, projects, statusColumns, tasks]);
  const rows = useMemo<RoadmapRow[]>(() => {
    let top = HEADER_HEIGHT;
    return rowSummaries.map(row => {
      const height = getRoadmapRowHeight(row.visibleLinkedTasks.length);
      const positionedRow = { ...row, top, height };
      top += height;
      return positionedRow;
    });
  }, [rowSummaries]);
  const leftWidth = chartViewport.width > 0 && chartViewport.width < NARROW_VIEWPORT ? NARROW_LEFT_WIDTH : LEFT_WIDTH;
  const timelineWidth = allDates.length * DAY_WIDTH;
  const chartContentHeight = rows.length === 0
    ? 360
    : rows[rows.length - 1].top + rows[rows.length - 1].height;
  const chartHeight = rows.length === 0
    ? 360
    : Math.max(
        chartViewport.height,
        chartContentHeight + (chartContentHeight > chartViewport.height ? CHART_PADDING_BOTTOM : 0)
      );
  const handleRoadmapScrollFrame = useCallback(({ scrollLeft, scrollTop }: { scrollLeft: number; scrollTop: number }) => {
    const headerSurface = roadmapHeaderSurfaceRef.current;
    const sidebarSurface = roadmapSidebarSurfaceRef.current;
    if (headerSurface) headerSurface.style.transform = `translate3d(${-scrollLeft}px, 0, 0)`;
    if (sidebarSurface) sidebarSurface.style.transform = `translate3d(0, ${-scrollTop}px, 0)`;
    const viewportWidth = chartScrollRef.current?.clientWidth ?? 0;
    setMonthInView(findMonthInView(months, scrollLeft, viewportWidth));
    onScroll?.({ scrollLeft, scrollTop });
  }, [months, onScroll]);
  const navigation = useFixedTimeSurfaceNavigation({
    scrollRef: chartScrollRef,
    rangeStart: range.start,
    dayCount: allDates.length,
    dayWidth: DAY_WIDTH,
    autoScrollKey: `${toLocalISODate(range.start)}:${toLocalISODate(range.end)}:${timelineWidth}`,
    initialScroll,
    onScrollFrame: handleRoadmapScrollFrame,
  });
  const todayIndex = navigation.todayMarker?.index ?? -1;
  const dayColumns = useMemo(
    () => allDates.map((date, index) => ({ date, left: index * DAY_WIDTH, width: DAY_WIDTH, isToday: index === todayIndex })),
    [allDates, todayIndex],
  );
  const dayHeader = useMemo(() => allDates.map((date, index) => (
    <DayHeaderCell key={date.getTime()} date={date} width={DAY_WIDTH} isToday={index === todayIndex} />
  )), [allDates, todayIndex]);
  const handleStepMonth = (direction: -1 | 1) => {
    const chart = chartScrollRef.current;
    if (chart) chart.scrollLeft = getMonthScrollLeft(months, monthInView + direction, chart.clientWidth);
  };

  const resetFilters = () => {
    setSearchQuery('');
    setProjectFilter('all');
    setHealthFilter('all');
    setDateWindow('all');
    setArchiveVisibility('active');
  };

  useLayoutEffect(() => {
    const viewportNode = chartViewportRef.current;
    if (!viewportNode) return;

    const updateViewport = () => {
      setChartViewport(current => current.width === viewportNode.clientWidth && current.height === viewportNode.clientHeight
        ? current
        : { width: viewportNode.clientWidth, height: viewportNode.clientHeight });
    };
    updateViewport();

    const observer = new ResizeObserver(updateViewport);
    observer.observe(viewportNode);

    return () => {
      observer.disconnect();
    };
  }, [filteredMilestones.length === 0]);

  return (
    <div className="flex h-full min-h-0 w-full flex-col bg-card">
      <RoadmapToolbar
        searchQuery={searchQuery}
        projectFilter={projectFilter}
        healthFilter={healthFilter}
        dateWindow={dateWindow}
        archiveVisibility={archiveVisibility}
        hasActiveFilters={hasActiveFilters}
        projects={projects}
        periodLabel={filteredMilestones.length > 0 && months[monthInView] ? formatMonthLabel(months[monthInView].date) : ''}
        onSearchQueryChange={setSearchQuery}
        onProjectFilterChange={setProjectFilter}
        onHealthFilterChange={setHealthFilter}
        onDateWindowChange={setDateWindow}
        onArchiveVisibilityChange={setArchiveVisibility}
        onResetFilters={resetFilters}
        onAddMilestone={onAddMilestone}
        onStepMonth={handleStepMonth}
        onScrollToToday={() => {
          navigation.scrollToToday();
        }}
      />

      <div className="min-h-0 flex-1 overflow-hidden">
        {milestones.length === 0 ? (
          <div className="empty-state-view"><EmptyStateCard {...EMPTY_STATES.milestones} onAction={onAddMilestone} /></div>
        ) : filteredMilestones.length === 0 ? (
          <div className="empty-state-view"><EmptyStateCard {...EMPTY_STATES.milestonesFiltered} onAction={resetFilters} /></div>
        ) : (
          <section className="flex h-full min-h-0 flex-col overflow-hidden bg-card">
            <div ref={chartViewportRef} className="relative min-h-0 flex-1 overflow-hidden">
              <RoadmapMilestoneSidebar
                rows={rows}
                leftWidth={leftWidth}
                headerHeight={HEADER_HEIGHT}
                chartHeight={chartHeight}
                scrollContentRef={roadmapSidebarSurfaceRef}
                statusColumns={statusColumns}
                onAddMilestone={onAddMilestone}
                onMilestoneClick={onMilestoneClick}
              />
              <div
                className={`day-row absolute right-0 top-0 z-30 select-none overflow-hidden bg-card ${
                  navigation.isHeaderScrubbing ? 'cursor-grabbing' : 'cursor-grab'
                }`}
                style={{ left: leftWidth, height: HEADER_HEIGHT }}
                onMouseDown={navigation.handleHeaderScrubStart}
              >
                <div
                  ref={roadmapHeaderSurfaceRef}
                  className="flex h-full"
                  style={{ width: timelineWidth }}
                >
                  {dayHeader}
                </div>
              </div>

              <div ref={chartScrollRef} className={`${customScrollbarsEnabled ? 'roadmap-native-horizontal-scrollbar-hidden ' : ''}roadmap-chart absolute bottom-0 right-0 top-0 overflow-auto`} style={{ left: leftWidth }} onScroll={navigation.handleScroll}>
                <div
                  className="relative"
                  style={{
                    width: timelineWidth,
                    height: chartHeight,
                  }}
                >
                <DayColumns days={dayColumns} />

                <svg
                  className="pointer-events-none absolute z-10"
                  style={{ left: 0, top: HEADER_HEIGHT, width: timelineWidth, height: chartHeight - HEADER_HEIGHT }}
                >
                  <defs>
                    <marker id="roadmap-arrow" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
                      <path d="M0,0 L8,4 L0,8 Z" fill="light-dark(#4b5563, var(--omvra-color-icon-default))" />
                    </marker>
                  </defs>
                  {rows.flatMap(row => {
                    const sortedTasks = sortRoadmapTasks(row.visibleLinkedTasks);
                    const taskById = new Map(sortedTasks.map(task => [task.id, task]));
                    const taskIndexById = new Map(sortedTasks.map((task, index) => [task.id, index]));
                    return sortedTasks.flatMap(task =>
                      (task.dependencyIds || [])
                        .filter(dependencyId => taskById.has(dependencyId))
                        .map(dependencyId => {
                      const dependencyTask = taskById.get(dependencyId) as Task;
                      const dependencyIndex = taskIndexById.get(dependencyId) || 0;
                      const taskIndex = taskIndexById.get(task.id) || 0;
                      const fromX = getTaskLeft(dependencyTask, range.start) + getTaskWidth(dependencyTask) - BAR_GAP;
                      const toX = getTaskLeft(task, range.start) + BAR_GAP;
                      const fromY = row.top - HEADER_HEIGHT + ROW_PADDING_TOP + dependencyIndex * TASK_ROW_HEIGHT + BAR_HEIGHT / 2;
                      const toY = row.top - HEADER_HEIGHT + ROW_PADDING_TOP + taskIndex * TASK_ROW_HEIGHT + BAR_HEIGHT / 2;
                      return (
                        <path
                          key={`${row.milestone.id}-${dependencyId}-${task.id}`}
                          d={getDependencyPath(fromX, fromY, toX, toY)}
                          fill="none"
                          stroke="light-dark(#4b5563, var(--omvra-color-icon-default))"
                          strokeWidth="1.5"
                          markerEnd="url(#roadmap-arrow)"
                        />
                      );
                        })
                    );
                  })}
                </svg>

                {rows.map(row => {
                  const milestoneLeft = daysBetweenLocal(range.start, parseISODateLocal(row.milestone.endDate) || range.start) * DAY_WIDTH + DAY_WIDTH / 2;
                  const lateTaskIds = new Set(row.summary.lateTasks.map(task => task.id));
                  const sortedTasks = sortRoadmapTasks(row.visibleLinkedTasks);
                  const milestoneProjectVisual = getProjectVisual(row.projects[0], {
                    explicitColor: row.milestone.color,
                  });

                  return (
                    <div key={row.milestone.id}>
                      <div
                        className="roadmap-row"
                        style={{ left: 0, top: row.top, width: timelineWidth, height: row.height }}
                      >
                        <AgentWorkGlow workKey={`milestone:${row.milestone.id}`} look="milestone" />
                        <button
                          type="button"
                          onClick={() => onMilestoneClick(row.milestone)}
                          className="roadmap-deadline"
                          title={`${row.milestone.title} is due here`}
                          style={{ left: milestoneLeft }}
                        >
                          <span className="size-2 rotate-45" style={milestoneProjectVisual.markerStyle} />
                          {row.milestone.title}
                        </button>

                        {sortedTasks.length === 0 ? (
                          <EmptyStateCard compact className="roadmap-row-empty" {...EMPTY_STATES.milestoneRow} onAction={() => onLinkTasks(row.milestone)} />
                        ) : sortedTasks.map((task, index) => {
                          const left = getTaskLeft(task, range.start);
                          const width = getTaskWidth(task);
                          const isLate = lateTaskIds.has(task.id);
                          const statusVisual = getStatusVisual(statusColumns, task.status);
                          const attentionKind: AttentionKind | undefined = task.blocked
                            ? 'blocked'
                            : task.status === 'under-review'
                              ? 'review'
                              : isLate
                                ? 'overdue'
                                : task.status === 'in-progress' ? 'active' : undefined;
                          const attention = attentionKind ? getAttentionState(attentionKind) : undefined;
                          return (
                            <button
                              key={task.id}
                              type="button"
                              onClick={() => onTaskClick(task)}
                              className={`timeline-task-bar roadmap-task-bar ${statusVisual.backgroundClassName || ''} ${statusVisual.textClassName}`}
                              data-late={isLate || undefined}
                              data-long={width > LONG_BAR_WIDTH || undefined}
                              style={{
                                ...statusVisual.backgroundStyle,
                                left: left + BAR_GAP,
                                top: ROW_PADDING_TOP + index * TASK_ROW_HEIGHT,
                                width: Math.max(8, width - BAR_GAP * 2),
                              }}
                              title={`${task.title} - ${attention?.label || statusVisual.label}${attention ? ` · ${attention.nextStep}` : ''}`}
                              aria-label={`${task.title}. Status: ${attention?.label || statusVisual.label}.${attention ? ` ${attention.description} Next step: ${attention.nextStep}` : ''}`}
                            >
                              <span className="timeline-task-label">
                                <span className="timeline-task-priority shrink-0">
                                  <img src={TASK_PRIORITY_ICONS[task.priority || 'normal'].src} alt="" aria-hidden="true" className="size-4" />
                                </span>
                                <span className="truncate">{task.title}</span>
                                {attention && (
                                  <span className="roadmap-task-attention" data-tone={attention.tone}>
                                    <span aria-hidden="true">{attention.symbol}</span>
                                    <span className="roadmap-task-attention-label">{attention.label}</span>
                                  </span>
                                )}
                                {isLate && <span className="roadmap-task-attention" data-tone="danger"><TriangleAlert className="size-3" aria-hidden="true" /></span>}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
              </div>
            </div>
            <HorizontalScrollbar
              scrollContainerRef={chartScrollRef}
              ariaLabel="Milestone timeline horizontal scroll"
              enabled={customScrollbarsEnabled}
            />
          </section>
        )}
      </div>
    </div>
  );
}
