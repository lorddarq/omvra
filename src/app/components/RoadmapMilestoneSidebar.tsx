import type { RefObject } from 'react';
import type { ProjectMilestone, StatusColumn, TaskStatus, TimelineSwimlane } from '../types';
import { formatShortRangeLabel } from '../utils/dateRange';
import { getMilestoneHealthVisual, getStatusVisual, type MilestoneHealth } from '../utils/roadmap';
import { AgentWorkGlow } from './AgentWorkGlow';
import { MilestoneStatusComposition } from './MilestoneSections';
import { ProjectBadge } from './ProjectBadge';
import { Button } from './ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from './ui/tooltip';

interface RoadmapMilestoneSummary {
  health: MilestoneHealth;
  totalTasks: number;
  completedTasks: number;
  counts: Record<TaskStatus, number>;
}

interface RoadmapMilestoneSidebarRow {
  milestone: ProjectMilestone;
  projects: TimelineSwimlane[];
  summary: RoadmapMilestoneSummary;
  top: number;
  height: number;
}

interface RoadmapMilestoneSidebarProps {
  rows: RoadmapMilestoneSidebarRow[];
  leftWidth: number;
  headerHeight: number;
  chartHeight: number;
  scrollContentRef?: RefObject<HTMLDivElement | null>;
  statusColumns: StatusColumn[];
  onAddMilestone: () => void;
  onMilestoneClick: (milestone: ProjectMilestone) => void;
}

export function RoadmapMilestoneSidebar({
  rows,
  leftWidth,
  headerHeight,
  chartHeight,
  scrollContentRef,
  statusColumns,
  onAddMilestone,
  onMilestoneClick,
}: RoadmapMilestoneSidebarProps) {
  return (
    <div className="roadmap-sidebar" style={{ width: leftWidth }}>
      <div className="roadmap-sidebar-header" style={{ height: headerHeight }}>
        <span>Milestones</span>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button type="button" variant="link" onClick={onAddMilestone} aria-label="Add milestone">Add</Button>
          </TooltipTrigger>
          <TooltipContent side="bottom">Add milestone</TooltipContent>
        </Tooltip>
      </div>

      <div className="min-h-0 flex-1 overflow-hidden">
        <div ref={scrollContentRef} className="relative" style={{ height: Math.max(0, chartHeight - headerHeight) }}>
          {rows.map(({ milestone, projects, summary, top, height }) => {
            const health = getMilestoneHealthVisual(summary.health);
            const counts = [...statusColumns].reverse()
              .map(column => ({ label: getStatusVisual(statusColumns, column.id).label.toLowerCase(), count: summary.counts[column.id as TaskStatus] || 0 }))
              .filter(item => item.count > 0);
            // Tasks whose status has no column on the board any more.
            const others = Math.max(0, summary.totalTasks - counts.reduce((sum, item) => sum + item.count, 0));
            if (others > 0) counts.push({ label: 'other', count: others });

            return (
              <button
                key={milestone.id}
                type="button"
                onClick={() => onMilestoneClick(milestone)}
                className="roadmap-sidebar-row"
                style={{ top: top - headerHeight, height }}
              >
                <AgentWorkGlow workKey={`milestone:${milestone.id}`} look="milestone" />
                <span className="roadmap-sidebar-heading">
                  <span className="roadmap-sidebar-title" title={milestone.title}>{milestone.title}</span>
                  <span className="roadmap-sidebar-dates">{formatShortRangeLabel(milestone.startDate, milestone.endDate)}</span>
                </span>
                {summary.totalTasks > 0 ? (
                  <>
                    <MilestoneStatusComposition counts={summary.counts} totalTasks={summary.totalTasks} statusColumns={statusColumns} />
                    <span className="roadmap-sidebar-counts">{counts.map(item => `${item.count} ${item.label}`).join(' · ')}</span>
                  </>
                ) : null}
                <span className="roadmap-sidebar-footer">
                  <span className="roadmap-sidebar-health">
                    <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: health.dotColor }} aria-hidden="true" />
                    {health.label}
                  </span>
                  <span className="roadmap-sidebar-projects" title={projects.map(project => project.name).join(', ')}>
                    {projects.length > 0
                      ? projects.map(project => <ProjectBadge key={project.id} project={project} className="roadmap-sidebar-project" />)
                      : <ProjectBadge label="Unknown project" showDot={false} className="roadmap-sidebar-project" />}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
