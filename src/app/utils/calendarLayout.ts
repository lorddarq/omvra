/**
 * Places dated tasks on a week or month calendar.
 *
 * Which tasks have dates, and which are hidden, is decided by the Timeline's own
 * rules, so both views always agree.
 */

import type { Person, StatusColumn, Task, TimelineSwimlane } from '../types.ts';
import { getScheduledDateRange } from './date.ts';
import { getTaskProjectIds } from './roadmap.ts';
import { filterTimelineTasks } from './statusColumnSemantics.ts';
import { addCalendarDays, daysBetweenLocal } from './timeSurface.ts';

export interface CalendarItem {
  task: Task;
  start: Date;
  end: Date;
}

/** The part of a task that falls in one week. */
export interface CalendarSegment extends CalendarItem {
  /** 0 is Monday. */
  column: number;
  span: number;
  /** The same row on every day of the week. */
  lane: number;
  continuesBefore: boolean;
  continuesAfter: boolean;
}

/** Tasks the Timeline can show: dated, not archived, and in a project or people row. */
export function getCalendarItems(
  tasks: Task[],
  statusColumns: StatusColumn[],
  projects: Array<Pick<TimelineSwimlane, 'id'>>,
  people: Array<Pick<Person, 'id'>>,
  showCompleted: boolean,
): CalendarItem[] {
  const projectIds = new Set(projects.map(project => project.id));
  const personIds = new Set(people.map(person => person.id));
  return filterTimelineTasks(tasks, statusColumns, showCompleted)
    .filter(task => projectIds.has(task.swimlaneId ?? '') || personIds.has(task.assigneeId ?? ''))
    .flatMap(task => {
      const range = getScheduledDateRange(task);
      return range ? [{ task, start: range.start, end: range.end }] : [];
    });
}

export function filterCalendarItems(items: CalendarItem[], search: string, projectId?: string): CalendarItem[] {
  const query = search.trim().toLowerCase();
  if (!query && !projectId) return items;
  return items.filter(({ task }) => (
    (!projectId || getTaskProjectIds(task).includes(projectId))
    && (!query || task.title.toLowerCase().includes(query))
  ));
}

export function isMultiDay(item: CalendarItem): boolean {
  return daysBetweenLocal(item.start, item.end) > 0;
}

/** Earlier and longer tasks first, so a task that carries on keeps a high row. */
function compareItems(left: CalendarItem, right: CalendarItem): number {
  return left.start.getTime() - right.start.getTime()
    || right.end.getTime() - left.end.getTime()
    || left.task.title.localeCompare(right.task.title)
    || left.task.id.localeCompare(right.task.id);
}

/** Gives every task in the week the first row that is free on all its days. */
export function layoutCalendarWeek(items: CalendarItem[], monday: Date): CalendarSegment[] {
  const sunday = addCalendarDays(monday, 6);
  const laneEnds: number[] = [];
  return items
    .filter(item => item.start <= sunday && item.end >= monday)
    .sort(compareItems)
    .map(item => {
      const column = Math.max(0, daysBetweenLocal(monday, item.start));
      const lastColumn = Math.min(6, daysBetweenLocal(monday, item.end));
      const freeLane = laneEnds.findIndex(end => end < column);
      const lane = freeLane === -1 ? laneEnds.length : freeLane;
      laneEnds[lane] = lastColumn;
      return {
        ...item,
        column,
        span: lastColumn - column + 1,
        lane,
        continuesBefore: item.start < monday,
        continuesAfter: item.end > sunday,
      };
    });
}

export function getSegmentsOnColumn(segments: CalendarSegment[], column: number): CalendarSegment[] {
  return segments.filter(segment => segment.column <= column && column < segment.column + segment.span);
}

export function getLaneCount(segments: CalendarSegment[]): number {
  return segments.reduce((count, segment) => Math.max(count, segment.lane + 1), 0);
}

export interface CalendarRoom {
  /** Rows that fit on a day. */
  lanes: number;
  /** Rows that fit above the line that says "2 more". */
  lanesWithMore: number;
}

export function getVisibleLaneCount(segments: CalendarSegment[], room: CalendarRoom): number {
  const lanes = getLaneCount(segments);
  return lanes <= room.lanes ? lanes : room.lanesWithMore;
}
