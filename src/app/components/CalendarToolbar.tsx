import type { TimelineSwimlane } from '../types';
import type { CalendarMode } from '../hooks/useViewState';
import { CalendarIcon } from './icons/CalendarIcon';
import { FolderIcon } from './icons/FolderIcon';
import { DateNav } from './DateNav';
import { Button } from './ui/button';
import { SearchInput } from './ui/search-input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './ui/select';

export const ALL_PROJECTS = '__omvra_all__';

interface CalendarToolbarProps {
  mode: CalendarMode;
  periodLabel: string;
  searchQuery: string;
  projectFilter: string;
  projects: TimelineSwimlane[];
  onModeChange: (mode: CalendarMode) => void;
  onSearchQueryChange: (value: string) => void;
  onProjectFilterChange: (value: string) => void;
  onStep: (direction: -1 | 1) => void;
  onToday: () => void;
}

export function CalendarToolbar({
  mode, periodLabel, searchQuery, projectFilter, projects,
  onModeChange, onSearchQueryChange, onProjectFilterChange, onStep, onToday,
}: CalendarToolbarProps) {
  return (
    <div className="kanban-toolbar">
      <div className="kanban-toolbar-search">
        <SearchInput
          value={searchQuery}
          onChange={event => onSearchQueryChange(event.target.value)}
          placeholder="Search tasks"
          aria-label="Search tasks"
        />
      </div>
      <div className="roadmap-toolbar-center">
        <DateNav label="Calendar dates" period={periodLabel} unit={mode} onStep={onStep} />
      </div>
      <div className="kanban-toolbar-actions">
        <Select value={projectFilter} onValueChange={onProjectFilterChange}>
          <SelectTrigger size="filter" aria-label="Project">
            <FolderIcon className="size-4" aria-hidden="true" />
            <SelectValue />
          </SelectTrigger>
          <SelectContent className="omvra-filter-select-content">
            <SelectItem value={ALL_PROJECTS}>All projects</SelectItem>
            {projects.map(project => <SelectItem key={project.id} value={project.id}>{project.name}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={mode} onValueChange={value => onModeChange(value as CalendarMode)}>
          <SelectTrigger size="filter" aria-label="Calendar view">
            <CalendarIcon className="size-4" aria-hidden="true" />
            <SelectValue />
          </SelectTrigger>
          <SelectContent className="omvra-filter-select-content">
            <SelectItem value="week">Week</SelectItem>
            <SelectItem value="month">Month</SelectItem>
          </SelectContent>
        </Select>
        <Button type="button" variant="primary" onClick={onToday}>Today</Button>
      </div>
    </div>
  );
}
