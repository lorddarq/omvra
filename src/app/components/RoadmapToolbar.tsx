import { Filter } from 'lucide-react';
import type { TimelineSwimlane } from '../types';
import type { ArchiveVisibility } from '../utils/archiving';
import { MILESTONE_HEALTH_VISUALS, type MilestoneHealth } from '../utils/roadmap';
import { DateNav } from './DateNav';
import { FilterSelect } from './FilterSelect';
import { RoundAddButton } from './RoundAddButton';
import { TodayButton } from './TodayButton';
import { FolderIcon } from './icons/FolderIcon';
import { Button } from './ui/button';
import { SearchInput } from './ui/search-input';
import { SelectItem } from './ui/select';
import { Tooltip, TooltipContent, TooltipTrigger } from './ui/tooltip';

export type RoadmapDateWindow = 'all' | '30' | '90' | 'overdue';

interface RoadmapToolbarProps {
  searchQuery: string;
  projectFilter: string;
  healthFilter: MilestoneHealth | 'all';
  dateWindow: RoadmapDateWindow;
  archiveVisibility: ArchiveVisibility;
  condensedUI: boolean;
  hasActiveFilters: boolean;
  projects: TimelineSwimlane[];
  /** The month in the middle of the view. Empty while there are no dates to move through. */
  periodLabel: string;
  onSearchQueryChange: (value: string) => void;
  onProjectFilterChange: (value: string) => void;
  onHealthFilterChange: (value: MilestoneHealth | 'all') => void;
  onDateWindowChange: (value: RoadmapDateWindow) => void;
  onArchiveVisibilityChange: (value: ArchiveVisibility) => void;
  onResetFilters: () => void;
  onAddMilestone: () => void;
  onStepMonth: (direction: -1 | 1) => void;
  onScrollToToday: () => void;
}

export function RoadmapToolbar({
  searchQuery,
  projectFilter,
  healthFilter,
  dateWindow,
  archiveVisibility,
  condensedUI,
  hasActiveFilters,
  projects,
  periodLabel,
  onSearchQueryChange,
  onProjectFilterChange,
  onHealthFilterChange,
  onDateWindowChange,
  onArchiveVisibilityChange,
  onResetFilters,
  onAddMilestone,
  onStepMonth,
  onScrollToToday,
}: RoadmapToolbarProps) {
  return (
    <div className="kanban-toolbar">
      <div className="kanban-toolbar-search">
        <Tooltip>
          <TooltipTrigger asChild>
            <SearchInput value={searchQuery} onChange={(event) => onSearchQueryChange(event.target.value)} placeholder="Search" />
          </TooltipTrigger>
          <TooltipContent side="bottom">Search milestones, projects, or linked tasks</TooltipContent>
        </Tooltip>
      </div>
      <div className="roadmap-toolbar-center">
        {periodLabel ? (
          <>
            <DateNav label="Milestone dates" period={periodLabel} unit="month" onStep={onStepMonth} />
            <TodayButton onClick={onScrollToToday} />
          </>
        ) : null}
      </div>
      <div className="kanban-toolbar-actions">
        <FilterSelect
          value={archiveVisibility}
          active={archiveVisibility !== 'active'}
          label="Archive"
          clearLabel="Show active or archived work"
          onValueChange={(value) => onArchiveVisibilityChange(value as ArchiveVisibility)}
          onClear={() => onArchiveVisibilityChange('active')}
        >
          <SelectItem value="active">Active work</SelectItem>
          <SelectItem value="archived">Archived work</SelectItem>
          <SelectItem value="all">All work</SelectItem>
        </FilterSelect>

        <FilterSelect
          value={projectFilter}
          active={projectFilter !== 'all'}
          label="Project"
          icon={<FolderIcon className="size-4" aria-hidden="true" />}
          onValueChange={onProjectFilterChange}
          onClear={() => onProjectFilterChange('all')}
        >
          <SelectItem value="all">{condensedUI ? 'Projects' : 'All projects'}</SelectItem>
          {projects.map(project => (
            <SelectItem key={project.id} value={project.id}>
              {project.name}
            </SelectItem>
          ))}
        </FilterSelect>

        <FilterSelect
          value={healthFilter}
          active={healthFilter !== 'all'}
          label="Health"
          onValueChange={(value) => onHealthFilterChange(value as MilestoneHealth | 'all')}
          onClear={() => onHealthFilterChange('all')}
        >
          <SelectItem value="all">{condensedUI ? 'Health' : 'All health'}</SelectItem>
          {(Object.keys(MILESTONE_HEALTH_VISUALS) as MilestoneHealth[]).map(health => (
            <SelectItem key={health} value={health}>
              {MILESTONE_HEALTH_VISUALS[health].label}
            </SelectItem>
          ))}
        </FilterSelect>

        <FilterSelect
          value={dateWindow}
          active={dateWindow !== 'all'}
          label="Date"
          onValueChange={(value) => onDateWindowChange(value as RoadmapDateWindow)}
          onClear={() => onDateWindowChange('all')}
        >
          <SelectItem value="all">{condensedUI ? 'Dates' : 'All dates'}</SelectItem>
          <SelectItem value="30">Next 30 days</SelectItem>
          <SelectItem value="90">Next 90 days</SelectItem>
          <SelectItem value="overdue">Overdue</SelectItem>
        </FilterSelect>

        {hasActiveFilters && !condensedUI ? (
          <Button
            type="button"
            variant="tertiary"
            onClick={onResetFilters}
          >
            <Filter className="h-4 w-4" />
            Clear
          </Button>
        ) : null}

        <RoundAddButton label="Add milestone" onClick={onAddMilestone} />
      </div>
    </div>
  );
}
