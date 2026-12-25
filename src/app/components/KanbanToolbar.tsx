import { Filter } from 'lucide-react';
import type { Person, TaskPriority, TimelineSwimlane } from '../types';
import type { ArchiveVisibility } from '../utils/archiving';
import { UNASSIGNED_ASSIGNEE_FILTER_VALUE, type KanbanTaskFilterKey } from '../utils/taskFilters';
import type { KanbanTaskOrder } from '../utils/taskOrdering';
import { FilterSelect } from './FilterSelect';
import { RoundAddButton } from './RoundAddButton';
import { FolderIcon } from './icons/FolderIcon';
import { UsersIcon } from './icons/UsersIcon';
import { Button } from './ui/button';
import { SearchInput } from './ui/search-input';
import { SelectItem } from './ui/select';
import { Tooltip, TooltipContent, TooltipTrigger } from './ui/tooltip';

const ALL_FILTER_VALUE = '__omvra_all__';

const PRIORITY_FILTERS: { value: TaskPriority; label: string }[] = [
  { value: 'urgent', label: 'Urgent' },
  { value: 'moderate', label: 'Moderate' },
  { value: 'normal', label: 'Normal' },
  { value: 'low', label: 'Low' },
];

interface KanbanToolbarProps {
  searchQuery: string;
  projectFilterValue: string;
  priorityFilterValue: string;
  assigneeFilterValue: string;
  order: KanbanTaskOrder;
  condensedUI: boolean;
  hasActiveFilters: boolean;
  activeProjectId?: string;
  activePriority?: string;
  activeAssigneeId?: string;
  archiveVisibility: ArchiveVisibility;
  projects: TimelineSwimlane[];
  people: Person[];
  onSearchQueryChange: (value: string) => void;
  onOrderChange: (value: KanbanTaskOrder) => void;
  onFilterValueChange: (key: KanbanTaskFilterKey, value: string) => void;
  onClearFilter: (key: KanbanTaskFilterKey) => void;
  onClearAllFilters: () => void;
  onAddColumn?: () => void;
}

export function KanbanToolbar({
  searchQuery,
  projectFilterValue,
  priorityFilterValue,
  assigneeFilterValue,
  order,
  condensedUI,
  hasActiveFilters,
  activeProjectId,
  activePriority,
  activeAssigneeId,
  archiveVisibility,
  projects,
  people,
  onSearchQueryChange,
  onOrderChange,
  onFilterValueChange,
  onClearFilter,
  onClearAllFilters,
  onAddColumn,
}: KanbanToolbarProps) {
  return (
    <div className="kanban-toolbar">
      <div className="kanban-toolbar-search">
        <Tooltip>
          <TooltipTrigger asChild>
            <SearchInput value={searchQuery} onChange={(event) => onSearchQueryChange(event.target.value)} placeholder="Search" />
          </TooltipTrigger>
          <TooltipContent side="bottom">Search tasks</TooltipContent>
        </Tooltip>
      </div>

      <div className="kanban-toolbar-actions">
        <FilterSelect
          value={archiveVisibility}
          active={archiveVisibility !== 'active'}
          label="Archive"
          onValueChange={(value) => onFilterValueChange('archiveVisibility', value)}
          onClear={() => onClearFilter('archiveVisibility')}
        >
          <SelectItem value="active">Active</SelectItem>
          <SelectItem value="archived">Archived</SelectItem>
          <SelectItem value="all">All work</SelectItem>
        </FilterSelect>

        <FilterSelect
          value={projectFilterValue}
          active={Boolean(activeProjectId)}
          label="Project"
          icon={<FolderIcon className="size-4" aria-hidden="true" />}
          onValueChange={(value) => onFilterValueChange('projectId', value)}
          onClear={() => onClearFilter('projectId')}
        >
          <SelectItem value={ALL_FILTER_VALUE}>{condensedUI ? 'Projects' : 'All projects'}</SelectItem>
          {projects.map(project => (
            <SelectItem key={project.id} value={project.id}>
              {project.name}
            </SelectItem>
          ))}
        </FilterSelect>

        <FilterSelect value={order} label="Order" tooltip="Order cards" onValueChange={(value) => onOrderChange(value as KanbanTaskOrder)}>
          <SelectItem value="manual">Manual order</SelectItem>
          <SelectItem value="urgency">Urgency</SelectItem>
          <SelectItem value="project">Project</SelectItem>
          <SelectItem value="complexity">Complexity</SelectItem>
          <SelectItem value="newest">Newest first</SelectItem>
          <SelectItem value="oldest">Oldest first</SelectItem>
        </FilterSelect>

        <FilterSelect
          value={priorityFilterValue}
          active={Boolean(activePriority)}
          label="Priority"
          onValueChange={(value) => onFilterValueChange('priority', value)}
          onClear={() => onClearFilter('priority')}
        >
          <SelectItem value={ALL_FILTER_VALUE}>{condensedUI ? 'Priorities' : 'All priorities'}</SelectItem>
          {PRIORITY_FILTERS.map(priority => (
            <SelectItem key={priority.value} value={priority.value}>
              {priority.label}
            </SelectItem>
          ))}
        </FilterSelect>

        <FilterSelect
          value={assigneeFilterValue}
          active={Boolean(activeAssigneeId)}
          label="Assignee"
          icon={<UsersIcon className="size-4" aria-hidden="true" />}
          onValueChange={(value) => onFilterValueChange('assigneeId', value)}
          onClear={() => onClearFilter('assigneeId')}
        >
          <SelectItem value={ALL_FILTER_VALUE}>{condensedUI ? 'Assignees' : 'All assignees'}</SelectItem>
          <SelectItem value={UNASSIGNED_ASSIGNEE_FILTER_VALUE}>Unassigned</SelectItem>
          {people.map(person => (
            <SelectItem key={person.id} value={person.id}>
              {person.name}
            </SelectItem>
          ))}
        </FilterSelect>

        {hasActiveFilters && !condensedUI && (
          <Button
            type="button"
            variant="tertiary"
            onClick={onClearAllFilters}
          >
            <Filter className="size-4" />
            Clear
          </Button>
        )}

        <RoundAddButton label="Add column" onClick={onAddColumn} disabled={!onAddColumn} />
      </div>
    </div>
  );
}

export { ALL_FILTER_VALUE };
