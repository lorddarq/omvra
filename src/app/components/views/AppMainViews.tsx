import React, { type RefObject } from 'react';
import { DndProvider } from 'react-dnd';
import { HTML5Backend } from 'react-dnd-html5-backend';
import { Task, TimelineSwimlane, Person, TaskStatus, StatusColumn, ProjectMilestone } from '../../types';
import type { ConnectedAppsStatusProps } from '../statuses/ConnectedAppsStatus';
import type { AgentsViewState, CalendarViewState, LoopsViewState, PeopleViewState, ProjectsViewState, RoadmapViewState, ViewType } from '../../hooks/useViewState';
import type { KanbanTaskFilters } from '../../utils/taskFilters';
import type { TimelineLayoutState } from '../../services/uiState';
import type { PersonUpdates } from '../../hooks/usePeopleActions';
import type { LoadStatuses } from '../../domain/people';
import { buildWorkspaceReadModel } from '../../domain/workspaceReadModel';
import { useWorkspaceSelector } from '../../store/workspaceStore';
import { areShallowValuesEqual } from '../../store/workspaceSelectors.ts';
import { areAppMainViewsPropsEqual } from './appMainViewsMemo';

const NotificationsView = React.lazy(() => import('./NotificationsView').then(module => ({ default: module.NotificationsView })));
const TimelineView = React.lazy(() => import('./TimelineView').then(module => ({ default: module.TimelineView })));
const CalendarView = React.lazy(() => import('./CalendarView').then(module => ({ default: module.CalendarView })));
const KanbanView = React.lazy(() => import('./KanbanView').then(module => ({ default: module.KanbanView })));
const RoadmapView = React.lazy(() => import('./RoadmapView').then(module => ({ default: module.RoadmapView })));
const ProjectsView = React.lazy(() => import('./ProjectsView').then(module => ({ default: module.ProjectsView })));
const AgentsView = React.lazy(() => import('./AgentsView').then(module => ({ default: module.AgentsView })));
const PeopleView = React.lazy(() => import('./PeopleView').then(module => ({ default: module.PeopleView })));
const GoalsView = React.lazy(() => import('./GoalsView').then(module => ({ default: module.GoalsView })));

export interface AppViewFrameProps {
  timelineContainerRef: RefObject<HTMLDivElement>;
  kanbanContainerRef: RefObject<HTMLDivElement>;
  viewRefreshKey: number;
}

export interface NotificationsViewController {
  onOpenTask: (task: Task) => void;
  onMoveTask: (taskId: string, status: TaskStatus) => void;
  onAddComment: (taskId: string, content: string) => void;
}

export interface TimelineViewController {
  timelineInitialScrollLeft: number;
  timelineInitialLayoutState: TimelineLayoutState;
  onTimelineLayoutStateChange: (layout: TimelineLayoutState) => void;
  onTimelineTaskClick: (task: Task) => void;
  onTimelineTaskEdit: (task: Task) => void;
  onTimelineTaskDelete: (taskId: string) => void;
  onTimelineTaskDuplicate: (task: Task) => void;
  onTimelineAddTask: (date: Date, swimlaneId: string, endDate?: Date, mode?: 'projects' | 'people') => void;
  onTimelineUpdateTaskDates: (taskId: string, startDate: string, endDate: string) => void;
  onTimelineEditSwimlane: (swimlane: TimelineSwimlane) => void;
  onTimelineAddSwimlane: () => void;
  onTimelineAddPerson: () => void;
  onTimelineReorderSwimlanes: (swimlanes: TimelineSwimlane[]) => void;
  onTimelineReorderPeople: (people: Person[]) => void;
  onTimelineReorderTasks: (tasks: Task[]) => void;
  onTimelineScroll: (state: { scrollLeft: number; scrollTop: number }) => void;
}

export interface CalendarViewController {
  showCompleted: boolean;
  calendarInitialState: CalendarViewState;
  onCalendarStateChange: (state: CalendarViewState) => void;
  onCalendarTaskClick: (task: Task) => void;
  onCalendarAddTask: (date: Date, projectId?: string) => void;
}

export interface KanbanViewController {
  kanbanInitialFilters: KanbanTaskFilters;
  kanbanInitialScrollLeft: number;
  kanbanInitialScrollTop: number;
  onKanbanTaskClick: (task: Task) => void;
  onKanbanEditTask: (task: Task) => void;
  onKanbanAddTask: (status: TaskStatus, projectId?: string, assigneeId?: string) => void;
  onKanbanMoveTask: (taskId: string, newStatus: TaskStatus) => void;
  onKanbanReorderTasks: (tasks: Task[]) => void;
  onKanbanReorderColumns: (fromIndex: number, toIndex: number) => void;
  onKanbanUpdateColumn: (colId: string, updates: Partial<Omit<StatusColumn, 'id'>>) => void;
  onKanbanAddColumn: (col: any) => void;
  onKanbanDeleteColumn: (colId: string) => void;
}

export interface RoadmapViewController {
  showCompleted: boolean;
  onRoadmapAddMilestone: () => void;
  onRoadmapLinkTasks: (milestone: ProjectMilestone) => void;
  onRoadmapMilestoneClick: (milestone: ProjectMilestone) => void;
  onRoadmapTaskClick: (task: Task) => void;
  roadmapInitialScroll: RoadmapViewState;
  onRoadmapScroll: (state: RoadmapViewState) => void;
}

export interface ProjectsViewController {
  projectsInitialState: ProjectsViewState;
  onProjectsStateChange: (state: ProjectsViewState) => void;
  onAddProject: () => void;
  onEditProject: (project: TimelineSwimlane) => void;
  onDeleteProject: (projectId: string) => void;
  onAddProjectTask: (projectId: string) => void;
  onAddProjectMilestone: (projectId: string) => void;
  onProjectMilestoneClick: (milestone: ProjectMilestone) => void;
  onProjectTaskClick: (task: Task) => void;
  onOpenAgentSettings: () => void;
}

export interface PeopleViewController {
  loadStatuses: LoadStatuses;
  peopleInitialState: PeopleViewState;
  onPeopleStateChange: (state: PeopleViewState) => void;
  /** Also opened from other views that ask for a first person. */
  isAddPersonOpen: boolean;
  onAddPersonOpenChange: (open: boolean) => void;
  onAddPerson: (person: Omit<Person, 'id'>) => string;
  onUpdatePerson: (personId: string, updates: PersonUpdates) => void;
  onDeletePerson: (personId: string, handOverTo?: string) => boolean;
  onAssignTasks: (taskIds: string[], personId: string) => void;
  onPeopleTaskClick: (task: Task) => void;
}

export interface AgentsViewController {
  loadStatuses: LoadStatuses;
  agentsInitialState: AgentsViewState;
  onAgentsStateChange: (state: AgentsViewState) => void;
  connectedApps: ConnectedAppsStatusProps;
  onAddPerson: (person: Omit<Person, 'id'>) => string;
  onUpdatePerson: (personId: string, updates: PersonUpdates) => void;
  onDeletePerson: (personId: string, handOverTo?: string) => boolean;
}

export interface WorkflowsViewController {
  workflowsInitialState: LoopsViewState;
  onWorkflowsStateChange: (state: LoopsViewState) => void;
}

export interface AppMainViewsProps {
  currentView: ViewType;
  frame: AppViewFrameProps;
  notifications: NotificationsViewController;
  timeline: TimelineViewController;
  calendar: CalendarViewController;
  kanban: KanbanViewController;
  roadmap: RoadmapViewController;
  projects: ProjectsViewController;
  people: PeopleViewController;
  agents: AgentsViewController;
  workflows: WorkflowsViewController;
}

export const AppMainViews = React.memo(function AppMainViews({
  currentView,
  frame,
  notifications,
  timeline,
  calendar,
  kanban,
  roadmap,
  projects: projectsView,
  people: peopleView,
  agents: agentsView,
  workflows,
}: AppMainViewsProps) {
  const {
    tasks,
    timelineSwimlanes,
    people,
    statusColumns,
    milestones,
    goalPolicy,
    goalAuditArchiveDirectory,
    skillSettingsKey,
    customScrollbarsEnabled,
    onGoalAuditArchiveDirectoryChange,
  } = useWorkspaceSelector(state => ({
    tasks: state.tasks,
    timelineSwimlanes: state.timelineSwimlanes,
    people: state.people,
    statusColumns: state.statusColumns,
    milestones: state.milestones,
    goalPolicy: state.goalPolicy,
    goalAuditArchiveDirectory: state.preferences.goalAuditArchiveDirectory,
    skillSettingsKey: JSON.stringify([state.preferences.skillRoots, state.preferences.skillFallback]),
    customScrollbarsEnabled: state.preferences.customScrollbarsEnabled,
    onGoalAuditArchiveDirectoryChange: state.setGoalAuditArchiveDirectory,
  }), areShallowValuesEqual);
  const readModel = React.useMemo(() => buildWorkspaceReadModel({
    tasks,
    milestones,
    projects: timelineSwimlanes,
    people,
    statusColumns,
  }), [milestones, people, statusColumns, tasks, timelineSwimlanes]);

  return (
    <div className="flex-1 min-h-0 overflow-hidden">
      <React.Suspense fallback={<div className="flex h-full items-center justify-center text-sm text-[var(--omvra-color-text-secondary)]" role="status">Loading…</div>}>
        {currentView === 'notifications' && (
          <NotificationsView key={`notifications-${frame.viewRefreshKey}`} projects={timelineSwimlanes} milestones={milestones} statusColumns={statusColumns} {...notifications} />
        )}

        {currentView === 'timeline' && (
          <div key={`timeline-${frame.viewRefreshKey}`} ref={frame.timelineContainerRef} className="h-full w-full">
            <TimelineView
              tasks={tasks}
              swimlanes={timelineSwimlanes}
              people={people}
              statusColumns={statusColumns}
              customScrollbarsEnabled={customScrollbarsEnabled}
              initialScrollLeft={timeline.timelineInitialScrollLeft}
              initialLayoutState={timeline.timelineInitialLayoutState}
              onLayoutStateChange={timeline.onTimelineLayoutStateChange}
              onTaskClick={timeline.onTimelineTaskClick}
              onTaskEdit={timeline.onTimelineTaskEdit}
              onTaskDelete={timeline.onTimelineTaskDelete}
              onTaskDuplicate={timeline.onTimelineTaskDuplicate}
              onAddTask={timeline.onTimelineAddTask}
              onUpdateTaskDates={timeline.onTimelineUpdateTaskDates}
              onEditSwimlane={timeline.onTimelineEditSwimlane}
              onAddSwimlane={timeline.onTimelineAddSwimlane}
              onAddPerson={timeline.onTimelineAddPerson}
              onReorderSwimlanes={timeline.onTimelineReorderSwimlanes}
              onReorderPeople={timeline.onTimelineReorderPeople}
              onReorderTasks={timeline.onTimelineReorderTasks}
              onTimelineScroll={timeline.onTimelineScroll}
            />
          </div>
        )}

        {currentView === 'calendar' && (
          <CalendarView
            key={`calendar-${frame.viewRefreshKey}`}
            tasks={tasks}
            projects={timelineSwimlanes}
            people={people}
            statusColumns={statusColumns}
            showCompleted={calendar.showCompleted}
            initialState={calendar.calendarInitialState}
            onStateChange={calendar.onCalendarStateChange}
            onTaskClick={calendar.onCalendarTaskClick}
            onAddTask={calendar.onCalendarAddTask}
          />
        )}

        {currentView === 'kanban' && (
          <div key={`kanban-${frame.viewRefreshKey}`} className="flex h-full min-h-0 w-full">
            <DndProvider backend={HTML5Backend}>
              <KanbanView
                tasks={tasks}
                swimlanes={statusColumns}
                projects={timelineSwimlanes}
                people={people}
                customScrollbarsEnabled={customScrollbarsEnabled}
                initialFilters={kanban.kanbanInitialFilters}
                scrollContainerRef={frame.kanbanContainerRef}
                initialScrollLeft={kanban.kanbanInitialScrollLeft}
                initialScrollTop={kanban.kanbanInitialScrollTop}
                onTaskClick={kanban.onKanbanTaskClick}
                onEditTask={kanban.onKanbanEditTask}
                onAddTask={kanban.onKanbanAddTask}
                onMoveTask={kanban.onKanbanMoveTask}
                onReorderTasks={kanban.onKanbanReorderTasks}
                onReorderColumns={kanban.onKanbanReorderColumns}
                onUpdateColumn={kanban.onKanbanUpdateColumn}
                onAddColumn={kanban.onKanbanAddColumn}
                onDeleteColumn={kanban.onKanbanDeleteColumn}
              />
            </DndProvider>
          </div>
        )}

        {currentView === 'roadmap' && (
          <div key={`roadmap-${frame.viewRefreshKey}`} className="flex h-full min-h-0 w-full">
            <RoadmapView
              milestones={milestones}
              tasks={tasks}
              projects={timelineSwimlanes}
              statusColumns={statusColumns}
              customScrollbarsEnabled={customScrollbarsEnabled}
              readModel={readModel}
              showCompleted={roadmap.showCompleted}
              onAddMilestone={roadmap.onRoadmapAddMilestone}
              onLinkTasks={roadmap.onRoadmapLinkTasks}
              onMilestoneClick={roadmap.onRoadmapMilestoneClick}
              onTaskClick={roadmap.onRoadmapTaskClick}
              initialScroll={roadmap.roadmapInitialScroll}
              onScroll={roadmap.onRoadmapScroll}
            />
          </div>
        )}

        {currentView === 'projects' && (
          <ProjectsView
            key={`projects-${frame.viewRefreshKey}`}
            projects={timelineSwimlanes}
            tasks={tasks}
            milestones={milestones}
            people={people}
            statusColumns={statusColumns}
            initialState={projectsView.projectsInitialState}
            onStateChange={projectsView.onProjectsStateChange}
            onAddProject={projectsView.onAddProject}
            onEditProject={projectsView.onEditProject}
            onDeleteProject={projectsView.onDeleteProject}
            onAddTask={projectsView.onAddProjectTask}
            onAddMilestone={projectsView.onAddProjectMilestone}
            onMilestoneClick={projectsView.onProjectMilestoneClick}
            onTaskClick={projectsView.onProjectTaskClick}
            onOpenAgentSettings={projectsView.onOpenAgentSettings}
          />
        )}

        {currentView === 'people' && (
          <PeopleView
            key={`people-${frame.viewRefreshKey}`}
            people={people}
            tasks={tasks}
            projects={timelineSwimlanes}
            milestones={milestones}
            statusColumns={statusColumns}
            loadStatuses={peopleView.loadStatuses}
            initialState={peopleView.peopleInitialState}
            onStateChange={peopleView.onPeopleStateChange}
            isAddOpen={peopleView.isAddPersonOpen}
            onAddOpenChange={peopleView.onAddPersonOpenChange}
            onAddPerson={peopleView.onAddPerson}
            onUpdatePerson={peopleView.onUpdatePerson}
            onDeletePerson={peopleView.onDeletePerson}
            onAssignTasks={peopleView.onAssignTasks}
            onTaskClick={peopleView.onPeopleTaskClick}
          />
        )}

        {currentView === 'agents' && (
          <AgentsView
            key={`agents-${frame.viewRefreshKey}`}
            people={people}
            tasks={tasks}
            projects={timelineSwimlanes}
            milestones={milestones}
            statusColumns={statusColumns}
            loadStatuses={agentsView.loadStatuses}
            initialState={agentsView.agentsInitialState}
            onStateChange={agentsView.onAgentsStateChange}
            connectedApps={agentsView.connectedApps}
            onAddPerson={agentsView.onAddPerson}
            onUpdatePerson={agentsView.onUpdatePerson}
            onDeletePerson={agentsView.onDeletePerson}
          />
        )}

        {currentView === 'loops' && <GoalsView initialViewState={workflows.workflowsInitialState} onViewStateChange={workflows.onWorkflowsStateChange} people={people} tasks={tasks} milestones={milestones} projects={timelineSwimlanes} workspacePolicy={goalPolicy} goalAuditArchiveDirectory={goalAuditArchiveDirectory} skillSettingsKey={skillSettingsKey} onGoalAuditArchiveDirectoryChange={onGoalAuditArchiveDirectoryChange} />}
      </React.Suspense>
    </div>
  );
}, areAppMainViewsPropsEqual);
