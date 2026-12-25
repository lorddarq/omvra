import type { ComponentType, SVGProps } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { ViewType } from '../hooks/useViewState';
import { AgentIcon } from './icons/AgentIcon';
import { CalendarIcon } from './icons/CalendarIcon';
import { FolderIcon } from './icons/FolderIcon';
import { KanbanIcon, MilestoneIcon, OmvraMark, SettingsIcon, TimelineIcon } from './icons/NavigationIcons';
import { NotificationsIcon } from './icons/NotificationsIcon';
import { UsersIcon } from './icons/UsersIcon';
import { WorkflowsIcon } from './icons/WorkflowsIcon';
import { Tooltip, TooltipContent, TooltipTrigger } from './ui/tooltip';

interface AppSidebarProps {
  currentView: ViewType;
  onViewChange: (view: ViewType) => void;
  collapsed: boolean;
  /** Notifications that wait for an answer. */
  needsYou?: number;
  onCollapsedChange: (collapsed: boolean) => void;
  onOpenPreferences: () => void;
}

interface SidebarEntry {
  label: string;
  icon: ComponentType<SVGProps<SVGSVGElement>>;
  /** A view of the workspace. Entries without one open a settings window. */
  view?: ViewType;
  count?: number;
  onSelect: () => void;
}

export function AppSidebar({
  currentView,
  onViewChange,
  collapsed,
  needsYou = 0,
  onCollapsedChange,
  onOpenPreferences,
}: AppSidebarProps) {
  const viewEntry = (view: ViewType, label: string, icon: SidebarEntry['icon']): SidebarEntry => ({
    label, icon, view, onSelect: () => onViewChange(view),
  });
  // Dashboard joins its group when its view works.
  const groups: SidebarEntry[][] = [
    [{ ...viewEntry('notifications', 'Notifications', NotificationsIcon), count: needsYou }],
    [viewEntry('timeline', 'Timeline', TimelineIcon), viewEntry('calendar', 'Calendar', CalendarIcon), viewEntry('kanban', 'Kanban', KanbanIcon)],
    [viewEntry('roadmap', 'Milestones', MilestoneIcon), viewEntry('projects', 'Projects', FolderIcon)],
    [
      viewEntry('people', 'People', UsersIcon),
      viewEntry('agents', 'Agents', AgentIcon),
    ],
    [viewEntry('loops', 'Workflows', WorkflowsIcon)],
  ];
  const toggleLabel = collapsed ? 'Expand sidebar' : 'Collapse sidebar';
  const ToggleIcon = collapsed ? ChevronRight : ChevronLeft;

  return (
    <nav className="app-sidebar" data-collapsed={collapsed || undefined} aria-label="Main">
      <div className="app-sidebar-top">
        {collapsed ? null : <OmvraMark />}
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              className="app-sidebar-toggle"
              aria-label={toggleLabel}
              aria-expanded={!collapsed}
              onClick={() => onCollapsedChange(!collapsed)}
            >
              <ToggleIcon className="size-[18px]" strokeWidth={1.25} aria-hidden="true" />
            </button>
          </TooltipTrigger>
          <TooltipContent side="right">{toggleLabel}</TooltipContent>
        </Tooltip>
      </div>
      <div className="app-sidebar-groups">
        {groups.map(entries => (
          <ul key={entries[0].label} className="app-sidebar-group">
            {entries.map(entry => (
              <li key={entry.label}>
                <SidebarButton entry={entry} active={entry.view === currentView} collapsed={collapsed} />
              </li>
            ))}
          </ul>
        ))}
      </div>
      <div className="app-sidebar-bottom">
        <SidebarButton entry={{ label: 'Settings', icon: SettingsIcon, onSelect: onOpenPreferences }} active={false} collapsed={collapsed} />
      </div>
    </nav>
  );
}

function SidebarButton({ entry, active, collapsed }: { entry: SidebarEntry; active: boolean; collapsed: boolean }) {
  const Icon = entry.icon;
  const label = entry.count ? `${entry.label}, ${entry.count} ${entry.count === 1 ? 'needs' : 'need'} you` : entry.label;
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          className="app-sidebar-button"
          aria-label={label}
          aria-current={active ? 'page' : undefined}
          aria-haspopup={entry.view ? undefined : 'dialog'}
          onClick={entry.onSelect}
        >
          <span className="app-sidebar-icon" aria-hidden="true"><Icon /></span>
          {collapsed ? null : <span>{entry.label}</span>}
          {entry.count ? <span className="app-sidebar-count" aria-hidden="true">{entry.count > 9 ? '9+' : entry.count}</span> : null}
        </button>
      </TooltipTrigger>
      <TooltipContent side="right" hidden={!collapsed}>{entry.label}</TooltipContent>
    </Tooltip>
  );
}
