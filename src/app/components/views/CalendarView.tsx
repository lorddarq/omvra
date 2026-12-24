import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { toast } from 'sonner';
import type { Person, StatusColumn, Task, TimelineSwimlane } from '../../types';
import type { CalendarMode, CalendarViewState } from '../../hooks/useViewState';
import { useLocalToday } from '../../hooks/useLocalToday';
import {
  filterCalendarItems, getCalendarItems, getLaneCount, getSegmentsOnColumn, getVisibleLaneCount, isMultiDay, layoutCalendarWeek, type CalendarItem, type CalendarSegment,
} from '../../utils/calendarLayout';
import { addCalendarMonths, buildMonthWeeks, buildWeekDays, parseISODateLocal, startOfWeek, toLocalISODate } from '../../utils/date';
import { formatDayRangeLabel, formatFullDayLabel, formatMonthLabel } from '../../utils/dateRange';
import { getStatusLabel, getStatusVisual, getTaskProjectIds } from '../../utils/roadmap';
import { addCalendarDays } from '../../utils/timeSurface';
import { ALL_PROJECTS, CalendarToolbar } from '../CalendarToolbar';
import { EmptyStateCard } from '../EmptyStateCard';
import { AgentIcon } from '../icons/AgentIcon';
import { CalendarIcon } from '../icons/CalendarIcon';
import { PlusIcon } from '../icons/PlusIcon';
import { TASK_PRIORITY_ICONS } from '../taskPriorityIcons';
import { Button } from '../ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '../ui/popover';

interface CalendarViewProps {
  tasks: Task[];
  projects: TimelineSwimlane[];
  people: Person[];
  statusColumns: StatusColumn[];
  showCompleted: boolean;
  initialState: CalendarViewState;
  onStateChange: (state: CalendarViewState) => void;
  onTaskClick: (task: Task) => void;
  onAddTask: (date: Date, projectId?: string) => void;
}

/** What a day needs to draw its tasks. */
interface TaskContext {
  statusColumns: StatusColumn[];
  peopleById: Map<string, Person>;
  projectNames: Map<string, string>;
  onTaskClick: (task: Task) => void;
  onAddTask: (day: Date) => void;
}

// Heights in the month grid, in pixels. calendar.css draws the same ones.
const MONTH_DATE_HEIGHT = 28;
const MONTH_LANE_HEIGHT = 25;
const MONTH_MORE_HEIGHT = 19;

export function CalendarView({
  tasks, projects, people, statusColumns, showCompleted, initialState, onStateChange, onTaskClick, onAddTask,
}: CalendarViewProps) {
  const today = useLocalToday();
  const [state, setState] = useState(initialState);
  const [searchQuery, setSearchQuery] = useState('');
  const [projectFilter, setProjectFilter] = useState(ALL_PROJECTS);
  const { mode } = state;
  const date = useMemo(() => parseISODateLocal(state.date) ?? today, [state.date, today]);
  // A project can be deleted while it is chosen here.
  const activeProjectId = projects.some(project => project.id === projectFilter) ? projectFilter : undefined;

  const change = (next: CalendarViewState) => {
    setState(next);
    onStateChange(next);
  };
  const isSamePeriod = (left: Date, right: Date) => (mode === 'week'
    ? startOfWeek(left).getTime() === startOfWeek(right).getTime()
    : left.getFullYear() === right.getFullYear() && left.getMonth() === right.getMonth());
  // No saved date means "now", so tomorrow the calendar opens on tomorrow.
  const goTo = (day: Date) => change({ mode, date: isSamePeriod(day, today) ? '' : toLocalISODate(day) });

  const allItems = useMemo(
    () => getCalendarItems(tasks, statusColumns, projects, people, showCompleted),
    [people, projects, showCompleted, statusColumns, tasks],
  );
  const items = useMemo(() => filterCalendarItems(allItems, searchQuery, activeProjectId), [activeProjectId, allItems, searchQuery]);
  const weeks = useMemo(() => (mode === 'week' ? [buildWeekDays(date)] : buildMonthWeeks(date)), [date, mode]);
  const isFiltered = Boolean(searchQuery.trim() || activeProjectId);

  // A task added here can be one the calendar does not show. Say so, or it looks lost.
  const knownTaskIds = useRef<Set<string> | null>(null);
  useEffect(() => {
    const known = knownTaskIds.current;
    const added = known ? tasks.find(task => !known.has(task.id)) : undefined;
    if (!added) return;
    knownTaskIds.current = null;
    if (items.some(item => item.task.id === added.id)) return;
    toast.info(allItems.some(item => item.task.id === added.id)
      ? 'Task added. The search or project filter hides it here.'
      : 'Task added. It needs dates, and a timeline project or an assignee, to show here.');
  }, [allItems, items, tasks]);

  const context: TaskContext = {
    statusColumns,
    peopleById: useMemo(() => new Map(people.map(person => [person.id, person])), [people]),
    projectNames: useMemo(() => new Map(projects.map(project => [project.id, project.name])), [projects]),
    onTaskClick,
    onAddTask: day => {
      knownTaskIds.current = new Set(tasks.map(task => task.id));
      onAddTask(day, activeProjectId);
    },
  };

  const firstDay = weeks[0][0];
  const lastDay = weeks[weeks.length - 1][6];
  const hasItemsInPeriod = items.some(item => item.start <= lastDay && item.end >= firstDay);

  return (
    <div className="calendar-view">
      <CalendarToolbar
        mode={mode}
        periodLabel={mode === 'week' ? formatDayRangeLabel(firstDay, lastDay) : formatMonthLabel(date)}
        searchQuery={searchQuery}
        projectFilter={activeProjectId ?? ALL_PROJECTS}
        projects={projects}
        onModeChange={(nextMode: CalendarMode) => change({ ...state, mode: nextMode })}
        onSearchQueryChange={setSearchQuery}
        onProjectFilterChange={setProjectFilter}
        onStep={direction => goTo(mode === 'week'
          ? addCalendarDays(date, direction * 7)
          : addCalendarMonths(new Date(date.getFullYear(), date.getMonth(), 1), direction))}
        onToday={() => goTo(today)}
      />
      {isFiltered && !hasItemsInPeriod ? (
        <CalendarNotice
          title={items.length ? `No matching tasks this ${mode}` : 'No tasks match'}
          description={items.length
            ? `${items.length} matching ${items.length === 1 ? 'task is' : 'tasks are'} on other dates.`
            : 'Change the search or the project to see more.'}
        />
      ) : null}
      {!isFiltered && allItems.length === 0 ? (
        <CalendarNotice title="No scheduled tasks yet" description="Add a task from any day, or give a task dates to see it here." />
      ) : null}
      {mode === 'week'
        ? <CalendarWeek days={weeks[0]} today={today} items={items} context={context} />
        : <CalendarMonth weeks={weeks} date={date} today={today} items={items} context={context} onNavigate={goTo} />}
    </div>
  );
}

function CalendarNotice({ title, description }: { title: string; description: string }) {
  return (
    <div className="calendar-notice" role="status">
      <EmptyStateCard compact icon={<CalendarIcon className="size-4" />} title={title} description={description} />
    </div>
  );
}

function dayAttributes(day: Date, today: Date) {
  return {
    'data-today': day.getTime() === today.getTime() || undefined,
    'data-weekend': day.getDay() === 0 || day.getDay() === 6 || undefined,
  };
}

function weekdayName(day: Date, length: 'long' | 'short' = 'long') {
  return day.toLocaleDateString('en-GB', { weekday: length });
}

function CalendarWeek({ days, today, items, context }: { days: Date[]; today: Date; items: CalendarItem[]; context: TaskContext }) {
  const segments = useMemo(() => layoutCalendarWeek(items.filter(isMultiDay), days[0]), [days, items]);
  const lanes = getLaneCount(segments);

  return (
    <div className="calendar-week-scroll">
      <div className="calendar-week" style={{ '--calendar-lanes': lanes } as CSSProperties}>
        {days.map((day, column) => {
          const dayItems = items.filter(item => !isMultiDay(item) && item.start.getTime() === day.getTime());
          const count = dayItems.length + getSegmentsOnColumn(segments, column).length;
          const label = formatFullDayLabel(day);
          return (
            <section
              key={column}
              className="calendar-week-day"
              aria-label={`${label}${day.getTime() === today.getTime() ? ', today' : ''}, ${taskCount(count)}`}
              {...dayAttributes(day, today)}
            >
              <header className="calendar-week-heading" aria-hidden="true">
                <span>{day.getDate()}</span>
                <small>{weekdayName(day)}</small>
              </header>
              {segments.filter(segment => segment.column === column).map(segment => (
                <CalendarBar key={segment.task.id} segment={segment} context={context} />
              ))}
              <div className="calendar-week-cards">
                {dayItems.map(item => <CalendarCard key={item.task.id} item={item} context={context} />)}
                <Button
                  type="button"
                  variant="create"
                  className="calendar-week-add"
                  aria-label={`Add task on ${label}`}
                  onClick={() => context.onAddTask(day)}
                >
                  <PlusIcon className="size-4" aria-hidden="true" />
                  Add Task
                </Button>
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}

interface CalendarMonthProps {
  weeks: Date[][];
  date: Date;
  today: Date;
  items: CalendarItem[];
  context: TaskContext;
  onNavigate: (day: Date) => void;
}

function CalendarMonth({ weeks, date, today, items, context, onNavigate }: CalendarMonthProps) {
  const gridRef = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState({ lanes: 3, lanesWithMore: 2 });
  const [openDay, setOpenDay] = useState<string | null>(null);
  const [focusDay, setFocusDay] = useState<string | null>(null);
  const moveFocus = useRef(false);
  const visibleDays = useMemo(() => new Set(weeks.flat().map(toLocalISODate)), [weeks]);
  const layouts = useMemo(() => weeks.map(week => layoutCalendarWeek(items, week[0])), [items, weeks]);

  // The grid has one tab stop among its days. Arrow keys move it.
  const isTodayInMonth = today.getFullYear() === date.getFullYear() && today.getMonth() === date.getMonth();
  const tabDay = focusDay && visibleDays.has(focusDay)
    ? focusDay
    : toLocalISODate(isTodayInMonth ? today : new Date(date.getFullYear(), date.getMonth(), 1));

  useLayoutEffect(() => {
    const row = gridRef.current?.querySelector<HTMLElement>('.calendar-month-week');
    if (!row) return;
    const measure = () => {
      const fit = (height: number) => Math.max(0, Math.floor((height - MONTH_DATE_HEIGHT) / MONTH_LANE_HEIGHT));
      const next = { lanes: fit(row.clientHeight), lanesWithMore: fit(row.clientHeight - MONTH_MORE_HEIGHT) };
      setRoom(current => (current.lanes === next.lanes && current.lanesWithMore === next.lanesWithMore ? current : next));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(row);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!moveFocus.current) return;
    moveFocus.current = false;
    gridRef.current?.querySelector<HTMLElement>(`[data-day="${tabDay}"]`)?.focus();
  }, [tabDay, weeks]);

  const handleDayKeyDown = (event: KeyboardEvent, day: Date) => {
    const weekday = (day.getDay() + 6) % 7;
    const target = {
      ArrowLeft: () => addCalendarDays(day, -1),
      ArrowRight: () => addCalendarDays(day, 1),
      ArrowUp: () => addCalendarDays(day, -7),
      ArrowDown: () => addCalendarDays(day, 7),
      Home: () => addCalendarDays(day, -weekday),
      End: () => addCalendarDays(day, 6 - weekday),
      PageUp: () => addCalendarMonths(day, -1),
      PageDown: () => addCalendarMonths(day, 1),
    }[event.key]?.();
    if (!target) return;
    event.preventDefault();
    moveFocus.current = true;
    setFocusDay(toLocalISODate(target));
    if (event.key.startsWith('Page') || !visibleDays.has(toLocalISODate(target))) onNavigate(target);
  };

  return (
    <div className="calendar-month" role="grid" aria-label={formatMonthLabel(date)} ref={gridRef}>
      <div className="calendar-month-weekdays" role="row">
        {weeks[0].map((day, column) => (
          <span key={column} role="columnheader" aria-label={weekdayName(day)} data-weekend={column > 4 || undefined}>{weekdayName(day, 'short')}</span>
        ))}
      </div>
      {weeks.map((week, weekIndex) => {
        const segments = layouts[weekIndex];
        const visibleLanes = getVisibleLaneCount(segments, room);
        return (
          <div key={weekIndex} className="calendar-month-week" role="row">
            {week.map((day, column) => {
              const iso = toLocalISODate(day);
              const label = formatFullDayLabel(day);
              const daySegments = getSegmentsOnColumn(segments, column);
              const hiddenCount = daySegments.filter(segment => segment.lane >= visibleLanes).length;
              const isOutside = day.getMonth() !== date.getMonth();
              return (
                <div key={column} className="calendar-month-day" role="gridcell" data-outside={isOutside || undefined} {...dayAttributes(day, today)}>
                  <Popover open={openDay === iso} onOpenChange={open => setOpenDay(open ? iso : null)}>
                    <PopoverTrigger asChild>
                      <button
                        type="button"
                        className="calendar-month-date"
                        data-day={iso}
                        tabIndex={iso === tabDay ? 0 : -1}
                        aria-label={`${label}, ${taskCount(daySegments.length)}`}
                        aria-current={day.getTime() === today.getTime() ? 'date' : undefined}
                        onFocus={() => setFocusDay(iso)}
                        onKeyDown={event => handleDayKeyDown(event, day)}
                      >
                        {isOutside && day.getDate() === 1 ? day.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : day.getDate()}
                      </button>
                    </PopoverTrigger>
                    <PopoverContent align="start" className="calendar-day-list" aria-label={label}>
                      <h3>{label}</h3>
                      {daySegments.length ? (
                        <ul>
                          {daySegments.map(({ task }) => (
                            <li key={task.id}>
                              <button
                                type="button"
                                className="omvra-menu-item"
                                onClick={() => { setOpenDay(null); context.onTaskClick(task); }}
                              >
                                <PriorityIcon task={task} />
                                <span>{task.title}</span>
                                <small>{getStatusLabel(context.statusColumns, task.status)}</small>
                              </button>
                            </li>
                          ))}
                        </ul>
                      ) : <p>No tasks</p>}
                      <Button type="button" variant="create" onClick={() => { setOpenDay(null); context.onAddTask(day); }}>
                        <PlusIcon className="size-4" aria-hidden="true" />
                        Add Task
                      </Button>
                    </PopoverContent>
                  </Popover>
                  {/* A shortcut for the mouse. The keyboard adds a task from the day's list. */}
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    tabIndex={-1}
                    className="calendar-month-add"
                    aria-label={`Add task on ${label}`}
                    onClick={() => context.onAddTask(day)}
                  >
                    <PlusIcon className="size-3.5" aria-hidden="true" />
                  </Button>
                  {segments.filter(segment => segment.column === column && segment.lane < visibleLanes).map(segment => (
                    <CalendarBar key={segment.task.id} segment={segment} context={context} />
                  ))}
                  {hiddenCount ? (
                    <button type="button" className="calendar-month-more" aria-label={`${hiddenCount} more on ${label}`} onClick={() => setOpenDay(iso)}>
                      {hiddenCount} more
                    </button>
                  ) : null}
                </div>
              );
            })}
          </div>
        );
      })}
    </div>
  );
}

function CalendarBar({ segment, context }: { segment: CalendarSegment; context: TaskContext }) {
  const { task } = segment;
  const visual = getStatusVisual(context.statusColumns, task.status);
  const label = describeTask(segment, context);
  return (
    <button
      type="button"
      className={`calendar-bar ${visual.backgroundClassName ?? ''} ${visual.textClassName}`}
      style={{ ...visual.backgroundStyle, '--calendar-span': segment.span, '--calendar-lane': segment.lane } as CSSProperties}
      data-continues-before={segment.continuesBefore || undefined}
      data-continues-after={segment.continuesAfter || undefined}
      aria-label={label}
      title={label}
      onClick={() => context.onTaskClick(task)}
    >
      <span className="calendar-bar-priority"><PriorityIcon task={task} /></span>
      <span className="calendar-bar-title">{task.title}</span>
    </button>
  );
}

function CalendarCard({ item, context }: { item: CalendarItem; context: TaskContext }) {
  const { task } = item;
  const person = task.assigneeId ? context.peopleById.get(task.assigneeId) : undefined;
  const projectName = getProjectNames(task, context);
  return (
    <button type="button" className="calendar-card" aria-label={describeTask(item, context)} onClick={() => context.onTaskClick(task)}>
      <span className="calendar-card-title">
        <PriorityIcon task={task} />
        <span>{task.title}</span>
      </span>
      {projectName || person ? (
        <span className="calendar-card-footer">
          {projectName ? <span className="calendar-card-project">{projectName}</span> : null}
          {person ? (
            <span className="calendar-card-person" title={person.name}>
              {person.kind === 'agentic' ? <AgentIcon className="size-3" aria-hidden="true" /> : getInitials(person.name)}
            </span>
          ) : null}
        </span>
      ) : null}
    </button>
  );
}

function PriorityIcon({ task }: { task: Task }) {
  return <img src={TASK_PRIORITY_ICONS[task.priority ?? 'normal'].src} alt="" aria-hidden="true" />;
}

function taskCount(count: number) {
  return count === 0 ? 'no tasks' : `${count} ${count === 1 ? 'task' : 'tasks'}`;
}

function getInitials(name: string) {
  const words = name.trim().split(/\s+/);
  return [words[0], words.length > 1 ? words[words.length - 1] : ''].map(word => Array.from(word)[0] ?? '').join('').toUpperCase();
}

function getProjectNames(task: Task, context: TaskContext) {
  return getTaskProjectIds(task).map(id => context.projectNames.get(id)).filter(Boolean).join(', ');
}

/** Everything a sighted person reads from the place, colour and icons of a task. */
function describeTask({ task, start, end }: CalendarItem, context: TaskContext) {
  return [
    task.title,
    isMultiDay({ task, start, end }) ? formatDayRangeLabel(start, end) : formatFullDayLabel(start),
    getStatusLabel(context.statusColumns, task.status),
    TASK_PRIORITY_ICONS[task.priority ?? 'normal'].label,
    getProjectNames(task, context),
    task.assigneeId ? context.peopleById.get(task.assigneeId)?.name : undefined,
  ].filter(Boolean).join(', ');
}
