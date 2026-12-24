import type { CSSProperties } from 'react';

// Below these widths the weekday, and then the number, no longer fits.
const MIN_WEEKDAY_WIDTH = 32;
const MIN_NUMBER_WIDTH = 16;

// Made once: building a formatter for every day on every scroll step is slow.
const FULL_DATE = new Intl.DateTimeFormat('en-GB', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
const WEEKDAY = new Intl.DateTimeFormat('en-GB', { weekday: 'short' });

/** One day in the header of the Timeline and of Milestones. */
export function DayHeaderCell({ date, width, isToday, style }: { date: Date; width: number; isToday: boolean; style?: CSSProperties }) {
  const day = date.getDay();
  const isWeekend = day === 0 || day === 6;
  return (
    <div
      role="img"
      title={isToday ? 'Today' : isWeekend ? 'Weekend' : undefined}
      aria-label={`${FULL_DATE.format(date)}${isToday ? ', Today' : ''}${isWeekend ? ', Weekend' : ''}`}
      className={`day-cell ${isWeekend ? 'weekend' : ''} ${day === 1 ? 'week-start' : ''} ${isToday ? 'today' : ''}`}
      style={{ width, ...style }}
    >
      {width >= MIN_NUMBER_WIDTH && <span className="day-number">{date.getDate()}</span>}
      {width >= MIN_WEEKDAY_WIDTH && <span className="day-weekday">{WEEKDAY.format(date)}</span>}
    </div>
  );
}
