/**
 * TimelineHeader Component
 *
 * Renders one row of days. The toolbar's stepper names the month on screen,
 * and each month's right edge can be dragged to make its days wider or narrower.
 *
 * Props should be passed from parent TimelineView after calculating
 * dates, month widths, and day widths.
 */

import React from 'react';
import type { TimelineViewportMonth } from '../../utils/timelineWindow';
import { formatMonthLabel } from '../../utils/dateRange';
import { DayHeaderCell } from './DayHeaderCell';

interface TimelineHeaderProps {
  months: TimelineViewportMonth[];
  dayWidths: number[];
  defaultDayWidth: number;
  totalTimelineWidth: number;
  endPadding: number;
  leadingSpacerWidth?: number;
  trailingSpacerWidth?: number;
  today: Date;
  headerRef: React.RefObject<HTMLDivElement>;
  onMonthResizeStart?: (monthKey: string, e: React.MouseEvent<HTMLDivElement>) => void;
  onMonthReset?: (monthKey: string) => void;
}

function isSameDate(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

export function TimelineHeader({
  months,
  dayWidths,
  defaultDayWidth,
  totalTimelineWidth,
  endPadding,
  leadingSpacerWidth = 0,
  trailingSpacerWidth = 0,
  today,
  headerRef,
  onMonthResizeStart,
  onMonthReset,
}: TimelineHeaderProps) {
  const timelineInnerStyle: React.CSSProperties = {
    minWidth: `${totalTimelineWidth + endPadding}px`,
    display: 'flex',
    flexDirection: 'column',
    position: 'relative',
  };

  return (
    <div
      ref={headerRef}
      className="hide-scrollbar"
      style={{ overflowX: 'visible', overflowY: 'visible', width: '100%' }}
    >
      <div style={timelineInnerStyle}>
        {/* Month headers and day rows */}
        <div style={{ display: 'flex', width: '100%' }}>
          <div style={{ display: 'flex', width: '100%' }}>
            {leadingSpacerWidth > 0 && (
              <div
                className="months-leading-spacer flex-shrink-0"
                style={{ width: `${leadingSpacerWidth}px` }}
                aria-hidden
              />
            )}
            {months.map(month => (
              <div
                key={month.monthKey}
                style={{ width: `${month.width}px` }}
                className="month-column"
              >
                {/* Day row */}
                <div
                  data-day-header
                  className="day-row timeline-day-scrub-handle"
                >
                  {month.dates.map((d, i) => {
                    const width = dayWidths[month.startDayIndex + i] ?? defaultDayWidth;
                    return <DayHeaderCell key={i} date={d} width={width} isToday={isSameDate(d, today)} />;
                  })}
                </div>
                <div
                  role="separator"
                  aria-orientation="vertical"
                  aria-label={`Width of ${formatMonthLabel(month.dates[0])}`}
                  className="timeline-month-resize-handle"
                  onMouseDown={(e) => onMonthResizeStart?.(month.monthKey, e)}
                  onDoubleClick={() => onMonthReset?.(month.monthKey)}
                  title="Drag to resize month. Double-click to reset."
                />
              </div>
            ))}

            {/* Trailing spacer */}
            <div
              className="months-end-spacer flex-shrink-0"
              style={{ width: `${trailingSpacerWidth + endPadding}px` }}
              aria-hidden
            />
          </div>
        </div>
      </div>
    </div>
  );
}
