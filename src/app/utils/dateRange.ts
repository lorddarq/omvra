import { parseISODateLocal } from './date.ts';

function formatDisplayDate(value?: string | null): string {
  if (!value) return 'No date';
  const date = parseISODateLocal(value);
  if (!date) return value;
  return date.toLocaleDateString('en-CA');
}

export function formatDateRangeLabel(startDate?: string | null, endDate?: string | null): string {
  const startLabel = formatDisplayDate(startDate || undefined);
  const endLabel = formatDisplayDate(endDate || undefined);

  if (!startDate && !endDate) return 'No date';
  if (!startDate || startDate === endDate) return endLabel;
  if (!endDate) return startLabel;
  return `${startLabel} to ${endLabel}`;
}

const ENGLISH = 'en-GB';

/** "9 – 15 March 2026". The month and year appear once when both days share them. */
export function formatDayRangeLabel(start: Date, end: Date): string {
  const sameYear = start.getFullYear() === end.getFullYear();
  const sameMonth = sameYear && start.getMonth() === end.getMonth();
  const startLabel = start.toLocaleDateString(ENGLISH, {
    day: 'numeric',
    ...(sameMonth ? {} : { month: 'long' }),
    ...(sameYear ? {} : { year: 'numeric' }),
  });
  return `${startLabel} – ${end.toLocaleDateString(ENGLISH, { day: 'numeric', month: 'long', year: 'numeric' })}`;
}

// Made once: this label is drawn again on every scroll step.
const MONTH_LABEL = new Intl.DateTimeFormat(ENGLISH, { month: 'long', year: 'numeric' });

/** "March 2026" */
export function formatMonthLabel(date: Date): string {
  return MONTH_LABEL.format(date);
}

/** "Monday, 9 March 2026", for screen readers and headings. */
export function formatFullDayLabel(date: Date): string {
  return date.toLocaleDateString(ENGLISH, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}

/** "Mar 02 – Mar 12, 2026". The year appears once when both days share it. */
export function formatShortRangeLabel(startDate?: string | null, endDate?: string | null): string {
  const start = startDate ? parseISODateLocal(startDate) : null;
  const end = endDate ? parseISODateLocal(endDate) : null;
  const label = (date: Date, withYear: boolean) => date.toLocaleDateString('en-US', { month: 'short', day: '2-digit', ...(withYear ? { year: 'numeric' } : {}) });
  if (!start && !end) return 'No date';
  if (!start || !end || startDate === endDate) return label((end ?? start) as Date, true);
  return `${label(start, start.getFullYear() !== end.getFullYear())} – ${label(end, true)}`;
}
