import { parseISODateLocal } from '../../../electron/domain/task-dates.mjs';
import type { TaskDateFields } from '../../../electron/domain/task-dates.mjs';
import { addCalendarDays, daysBetweenLocal, startOfLocalDay } from './timeSurface.ts';
export { parseISODateLocal, getScheduledDateRange, hasScheduledDateRange } from '../../../electron/domain/task-dates.mjs';
export type { TaskDateFields } from '../../../electron/domain/task-dates.mjs';

export function toLocalISODate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** The Monday that starts the week. */
/** "21 Jan", in the person's own order. Null without a date. */
export function formatShortDate(value?: string): string | null {
  const date = value ? parseISODateLocal(value) : null;
  return date ? date.toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) : null;
}

export function startOfWeek(date: Date): Date {
  return addCalendarDays(startOfLocalDay(date), -((date.getDay() + 6) % 7));
}

export function buildWeekDays(date: Date): Date[] {
  const monday = startOfWeek(date);
  return Array.from({ length: 7 }, (_, index) => addCalendarDays(monday, index));
}

/** Six weeks, so the month keeps its height when the person moves to another one. */
export function buildMonthWeeks(date: Date): Date[][] {
  const monday = startOfWeek(new Date(date.getFullYear(), date.getMonth(), 1));
  return Array.from({ length: 6 }, (_, week) => buildWeekDays(addCalendarDays(monday, week * 7)));
}

/** Keeps the day of the month where it exists: 31 January goes to 28 or 29 February. */
export function addCalendarMonths(date: Date, months: number): Date {
  const lastDay = new Date(date.getFullYear(), date.getMonth() + months + 1, 0).getDate();
  return new Date(date.getFullYear(), date.getMonth() + months, Math.min(date.getDate(), lastDay));
}

export type TimelineKeyboardDateAction = 'move' | 'resize-start' | 'resize-end';

export function updateTimelineDateRangeByKeyboard(
  startDateISO: string | undefined,
  endDateISO: string | undefined,
  action: TimelineKeyboardDateAction,
  direction: -1 | 1,
  showWeekends: boolean,
): { startDate: string; endDate: string } | null {
  const startDate = parseISODateLocal(startDateISO);
  if (!startDate) return null;
  const endDate = parseISODateLocal(endDateISO) ?? new Date(startDate);

  const shiftVisibleDay = (date: Date) => {
    const shifted = new Date(date);
    do shifted.setDate(shifted.getDate() + direction);
    while (!showWeekends && (shifted.getDay() === 0 || shifted.getDay() === 6));
    return shifted;
  };

  if (action === 'move') {
    const nextStart = shiftVisibleDay(startDate);
    // Whole days, not hours: a day with a clock change is 23 or 25 hours long.
    return {
      startDate: toLocalISODate(nextStart),
      endDate: toLocalISODate(addCalendarDays(endDate, daysBetweenLocal(startDate, nextStart))),
    };
  }

  if (action === 'resize-start') {
    const nextStart = shiftVisibleDay(startDate);
    if (nextStart > endDate) return null;
    return { startDate: toLocalISODate(nextStart), endDate: toLocalISODate(endDate) };
  }

  const nextEnd = shiftVisibleDay(endDate);
  if (nextEnd < startDate) return null;
  return { startDate: toLocalISODate(startDate), endDate: toLocalISODate(nextEnd) };
}

/**
 * Normalizes task-editor date input for persistence. Both dates empty keeps the
 * task unscheduled; a single date becomes a one-day range instead of being
 * padded with today.
 */
export function normalizeTaskDateRangeForSave(startDate: string, endDate: string): TaskDateFields {
  const start = startDate.trim() || undefined;
  const end = endDate.trim() || undefined;
  return { startDate: start ?? end, endDate: end ?? start };
}
