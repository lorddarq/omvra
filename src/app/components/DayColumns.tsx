import { memo } from 'react';

export interface DayColumn {
  date: Date;
  left: number;
  width: number;
  isToday: boolean;
}

/** Weekends, week lines and today, drawn once behind every row of the Timeline or of Milestones. */
export const DayColumns = memo(function DayColumns({ days }: { days: DayColumn[] }) {
  return (
    <div className="timeline-day-columns" aria-hidden="true">
      {days.map(({ date, left, width, isToday }) => {
        const day = date.getDay();
        const isWeekend = day === 0 || day === 6;
        if (!isWeekend && !isToday && day !== 1) return null;
        return (
          <div
            key={left}
            data-weekend={isWeekend || undefined}
            data-today={isToday || undefined}
            data-week-start={day === 1 || undefined}
            style={{ left, width }}
          />
        );
      })}
    </div>
  );
});
