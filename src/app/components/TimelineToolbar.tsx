import type { ArchiveVisibility } from '../utils/archiving';
import { DateNav } from './DateNav';
import { FilterSelect } from './FilterSelect';
import { FolderIcon } from './icons/FolderIcon';
import { UsersIcon } from './icons/UsersIcon';
import { Button } from './ui/button';
import { SelectItem } from './ui/select';
import { Tooltip, TooltipContent, TooltipTrigger } from './ui/tooltip';

type TimelineMode = 'projects' | 'people';

const MODES = [
  { value: 'projects', label: 'Projects', tooltip: 'Show projects', Icon: FolderIcon },
  { value: 'people', label: 'People', tooltip: 'Show people', Icon: UsersIcon },
] as const;

interface TimelineToolbarProps {
  mode: TimelineMode;
  /** The month in the middle of the view. */
  periodLabel: string;
  showWeekends: boolean;
  archiveVisibility: ArchiveVisibility;
  /** False while there are no rows, when there are no dates to move through. */
  hasRows: boolean;
  onModeChange: (mode: TimelineMode) => void;
  onShowWeekendsChange: (showWeekends: boolean) => void;
  onArchiveVisibilityChange: (visibility: ArchiveVisibility) => void;
  onStepMonth: (direction: -1 | 1) => void;
  onScrollToToday: () => void;
}

export function TimelineToolbar({
  mode,
  periodLabel,
  showWeekends,
  archiveVisibility,
  hasRows,
  onModeChange,
  onShowWeekendsChange,
  onArchiveVisibilityChange,
  onStepMonth,
  onScrollToToday,
}: TimelineToolbarProps) {
  return (
    <div className="kanban-toolbar">
      <div className="timeline-mode-toggle" role="tablist" aria-label="Timeline mode">
        {MODES.map(({ value, label, tooltip, Icon }) => (
          <Tooltip key={value}>
            <TooltipTrigger asChild>
              <Button type="button" variant="ghost" size="sm" onClick={() => onModeChange(value)} className="timeline-mode-button" role="tab" aria-selected={mode === value}>
                <Icon className="size-4" />
                {label}
              </Button>
            </TooltipTrigger>
            <TooltipContent side="bottom">{tooltip}</TooltipContent>
          </Tooltip>
        ))}
      </div>

      <div className="roadmap-toolbar-center">
        {hasRows ? <DateNav label="Timeline dates" period={periodLabel} unit="month" onStep={onStepMonth} /> : null}
      </div>

      <div className="kanban-toolbar-actions">
        <FilterSelect value={archiveVisibility} label="Archive" tooltip="Show active or archived work" onValueChange={value => onArchiveVisibilityChange(value as ArchiveVisibility)}>
          <SelectItem value="active">Active work</SelectItem>
          <SelectItem value="archived">Archived work</SelectItem>
          <SelectItem value="all">All work</SelectItem>
        </FilterSelect>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button type="button" variant="tertiary" onClick={() => onShowWeekendsChange(!showWeekends)} className="timeline-week-toggle" aria-pressed={!showWeekends}>
              {showWeekends ? '7 days' : '5 days'}
            </Button>
          </TooltipTrigger>
          <TooltipContent side="bottom">{showWeekends ? 'Hide weekends' : 'Show weekends'}</TooltipContent>
        </Tooltip>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button type="button" variant="primary" onClick={onScrollToToday} disabled={!hasRows}>Today</Button>
          </TooltipTrigger>
          <TooltipContent side="bottom">Scroll to today</TooltipContent>
        </Tooltip>
      </div>
    </div>
  );
}
