import type { ReactNode } from 'react';
import { X } from 'lucide-react';
import { Button } from './ui/button';
import { Select, SelectContent, SelectTrigger, SelectValue } from './ui/select';
import { Tooltip, TooltipContent, TooltipTrigger } from './ui/tooltip';

interface FilterSelectProps {
  value: string;
  /** What the filter is about, such as "Project". Names the select and its tooltip. */
  label: string;
  icon?: ReactNode;
  /** Shows the clear button. */
  active?: boolean;
  clearLabel?: string;
  tooltip?: string;
  children: ReactNode;
  onValueChange: (value: string) => void;
  onClear?: () => void;
}

/** The compact select in the Kanban, Timeline and Milestones toolbars. Its options are SelectItems. */
export function FilterSelect({
  value,
  label,
  icon,
  active = false,
  clearLabel = `Clear ${label.toLowerCase()} filter`,
  tooltip = `Filter by ${label.toLowerCase()}`,
  children,
  onValueChange,
  onClear,
}: FilterSelectProps) {
  return (
    <div className="kanban-filter-control">
      <Select value={value} onValueChange={onValueChange}>
        <Tooltip>
          <TooltipTrigger asChild>
            <SelectTrigger size="filter" aria-label={label}>
              {icon}
              <SelectValue placeholder={label} />
            </SelectTrigger>
          </TooltipTrigger>
          <TooltipContent side="bottom">{tooltip}</TooltipContent>
        </Tooltip>
        <SelectContent className="omvra-filter-select-content">{children}</SelectContent>
      </Select>
      {active && onClear ? (
        <Tooltip>
          <TooltipTrigger asChild>
            <Button type="button" variant="ghost" size="icon-sm" onClick={onClear} aria-label={clearLabel}>
              <X className="size-4" />
            </Button>
          </TooltipTrigger>
          <TooltipContent side="bottom">{clearLabel}</TooltipContent>
        </Tooltip>
      ) : null}
    </div>
  );
}
