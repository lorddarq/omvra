import assert from 'node:assert/strict';
import test from 'node:test';
import type { Task } from '../types.ts';
import {
  filterCalendarItems, getCalendarItems, getSegmentsOnColumn, getVisibleLaneCount, layoutCalendarWeek,
} from './calendarLayout.ts';
import {
  addCalendarMonths, buildMonthWeeks, buildWeekDays, getScheduledDateRange, startOfWeek, toLocalISODate, updateTimelineDateRangeByKeyboard,
} from './date.ts';
import { formatDayRangeLabel, formatMonthLabel } from './dateRange.ts';

// A place where the clocks change, on 29 March and 25 October 2026.
process.env.TZ = 'Europe/Berlin';

const columns = [
  { id: 'open', title: 'Open', color: '#d1d5db' },
  { id: 'done', title: 'Done', color: '#10b981', roadmapStage: 'complete' },
] as any;
const projects = [{ id: 'web' }];
const people = [{ id: 'ana' }];
const task = (id: string, startDate?: string, endDate?: string, extra: Partial<Task> = {}) => ({
  id, title: `Task ${id}`, status: 'open', startDate, endDate, swimlaneId: 'web', projectIds: ['web'], ...extra,
}) as Task;
const items = (...tasks: Task[]) => getCalendarItems(tasks, columns, projects, people, false);
const week = (iso: string, ...tasks: Task[]) => layoutCalendarWeek(items(...tasks), startOfWeek(getScheduledDateRange({ startDate: iso })!.start));
const place = (segments: ReturnType<typeof layoutCalendarWeek>) => Object.fromEntries(
  segments.map(({ task: { id }, column, span, lane, continuesBefore, continuesAfter }) => [id, { column, span, lane, continuesBefore, continuesAfter }]),
);

test('weeks start on Monday and keep seven different days when the clocks change', () => {
  for (const [day, monday, sunday] of [
    ['2026-03-29', '2026-03-23', '2026-03-29'],
    ['2026-10-25', '2026-10-19', '2026-10-25'],
    ['2027-01-01', '2026-12-28', '2027-01-03'],
  ]) {
    const days = buildWeekDays(new Date(`${day}T12:00:00`)).map(toLocalISODate);
    assert.equal(days[0], monday);
    assert.equal(days[6], sunday);
    assert.equal(new Set(days).size, 7);
  }
});

test('a month always has six weeks and includes a leap day', () => {
  const days = buildMonthWeeks(new Date(2028, 1, 15)).flat().map(toLocalISODate);
  assert.equal(days.length, 42);
  assert.equal(days[0], '2028-01-31');
  assert.ok(days.includes('2028-02-29'));
  assert.equal(new Set(days).size, 42);
  assert.equal(toLocalISODate(addCalendarMonths(new Date(2028, 0, 31), 1)), '2028-02-29');
  assert.equal(toLocalISODate(addCalendarMonths(new Date(2026, 0, 31), -2)), '2025-11-30');
});

test('a task covers the same days as on the Timeline, over month ends, leap days and clock changes', () => {
  for (const [startDate, endDate] of [
    ['2026-01-30', '2026-02-02'], ['2028-02-28', '2028-03-01'], ['2026-03-28', '2026-03-30'], ['2026-10-24', '2026-10-26'], ['2026-12-31', '2027-01-01'],
  ]) {
    const range = getScheduledDateRange({ startDate, endDate })!;
    const covered: string[] = [];
    for (let monday = startOfWeek(range.start); monday <= range.end; monday = buildWeekDays(new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 7))[0]) {
      const days = buildWeekDays(monday).map(toLocalISODate);
      for (const segment of layoutCalendarWeek(items(task('a', startDate, endDate)), monday)) covered.push(...days.slice(segment.column, segment.column + segment.span));
    }
    assert.equal(covered[0], startDate);
    assert.equal(covered.at(-1), endDate);
    assert.equal(covered.length, Math.round((Date.parse(endDate) - Date.parse(startDate)) / 86400000) + 1);
  }
});

test('a task over several weeks continues on both sides', () => {
  const long = task('long', '2026-03-05', '2026-03-18');
  assert.deepEqual(place(week('2026-03-05', long)).long, { column: 3, span: 4, lane: 0, continuesBefore: false, continuesAfter: true });
  assert.deepEqual(place(week('2026-03-09', long)).long, { column: 0, span: 7, lane: 0, continuesBefore: true, continuesAfter: true });
  assert.deepEqual(place(week('2026-03-16', long)).long, { column: 0, span: 3, lane: 0, continuesBefore: true, continuesAfter: false });
});

test('tasks never share a row on the same day, and reuse a row when it is free', () => {
  const segments = week('2026-03-09',
    task('short', '2026-03-09', '2026-03-10'), task('long', '2026-03-09', '2026-03-12'),
    task('middle', '2026-03-10', '2026-03-13'), task('late', '2026-03-13', '2026-03-13'));
  const { long, short, middle, late } = place(segments);
  assert.deepEqual([long.lane, short.lane, middle.lane, late.lane], [0, 1, 2, 0]);
  for (let column = 0; column < 7; column += 1) {
    const lanes = getSegmentsOnColumn(segments, column).map(segment => segment.lane);
    assert.equal(new Set(lanes).size, lanes.length);
  }
});

test('a full day leaves room for the number of tasks left out', () => {
  const segments = week('2026-03-09', ...['a', 'b', 'c', 'd'].map(id => task(id, '2026-03-11')));
  assert.equal(getVisibleLaneCount(segments, { lanes: 4, lanesWithMore: 3 }), 4);
  assert.equal(getVisibleLaneCount(segments, { lanes: 3, lanesWithMore: 2 }), 2);
  assert.equal(getVisibleLaneCount([], { lanes: 0, lanesWithMore: 0 }), 0);
});

test('tasks hidden from the Timeline are hidden here too', () => {
  const shown = (showCompleted: boolean) => getCalendarItems([
    task('project', '2026-03-09'),
    task('person', '2026-03-09', undefined, { swimlaneId: undefined, projectIds: [], assigneeId: 'ana' }),
    task('no-dates'),
    task('backwards', '2026-03-09', '2026-03-01'),
    task('board-only', '2026-03-09', undefined, { swimlaneId: undefined, projectIds: [], swimlaneOnly: true }),
    task('archived', '2026-03-09', undefined, { archived: true }),
    task('done', '2026-03-09', undefined, { status: 'done' }),
  ], columns, projects, people, showCompleted).map(item => item.task.id);
  assert.deepEqual(shown(false), ['project', 'person']);
  assert.deepEqual(shown(true), ['project', 'person', 'done']);
});

test('search and project filter work together', () => {
  const all = items(task('one', '2026-03-09'), task('two', '2026-03-09', undefined, { projectIds: ['web', 'app'] }));
  const ids = (search: string, projectId?: string) => filterCalendarItems(all, search, projectId).map(item => item.task.id);
  assert.deepEqual(ids(' TASK '), ['one', 'two']);
  assert.deepEqual(ids('', 'app'), ['two']);
  assert.deepEqual(ids('one', 'app'), []);
});

test('range labels name the month and year once when both days share them', () => {
  assert.equal(formatDayRangeLabel(new Date(2026, 2, 9), new Date(2026, 2, 15)), '9 – 15 March 2026');
  assert.equal(formatDayRangeLabel(new Date(2026, 2, 30), new Date(2026, 3, 5)), '30 March – 5 April 2026');
  assert.equal(formatDayRangeLabel(new Date(2026, 11, 28), new Date(2027, 0, 3)), '28 December 2026 – 3 January 2027');
  assert.equal(formatMonthLabel(new Date(2026, 2, 9)), 'March 2026');
});

test('moving a task over a clock change keeps its length', () => {
  assert.deepEqual(updateTimelineDateRangeByKeyboard('2026-03-29', '2026-04-02', 'move', 1, true), { startDate: '2026-03-30', endDate: '2026-04-03' });
  assert.deepEqual(updateTimelineDateRangeByKeyboard('2026-10-26', '2026-10-28', 'move', -1, true), { startDate: '2026-10-25', endDate: '2026-10-27' });
});
