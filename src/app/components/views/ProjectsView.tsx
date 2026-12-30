import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, Ellipsis } from 'lucide-react';
import { AgentWorkGlow } from '../AgentWorkGlow';
import type { HistoryState } from '../../domain/allocationReport';
import {
  buildProjectEntries, buildProjectReport, describeInFlight, groupProjects, HEALTH_TONES, NO_PROJECT_FILTERS, summarizeRisk,
  type ProjectEntry, type ProjectFilters, type ProjectGroup, type ProjectReport, type ProjectReportMilestone,
} from '../../domain/projects';
import { useWorkspaceFigures } from '../../hooks/useWorkspaceFigures';
import type { ProjectsViewState } from '../../hooks/useViewState';
import type { Person, ProjectMilestone, StatusColumn, Task, TimelineSwimlane } from '../../types';
import { formatShortDate } from '../../utils/date';
import { describeProjectDelete } from '../../utils/deleteSummaries';
import { projectReportSetup } from '../../utils/projectPdfExport';
import { MILESTONE_HEALTH_VISUALS, type MilestoneHealth } from '../../utils/roadmap';
import { AllocationSummary, AllocationTable, EstimateExplainer, SplitBar, type AllocationSection } from '../AllocationTable';
import { DeleteConfirmDialog } from '../dialogs/DeleteConfirmDialog';
import { ReportDialog } from '../dialogs/ReportDialog';
import { EmptyStateCard } from '../EmptyStateCard';
import { EMPTY_STATES, projectsNoMatch } from '../emptyStates';
import { FilterSelect } from '../FilterSelect';
import { DropdownChevron } from '../icons/DropdownChevron';
import { ContributorAvatar } from '../PersonAvatar';
import { ProjectColorDot } from '../ProjectColorDot';
import { RoundAddButton } from '../RoundAddButton';
import { Button } from '../ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '../ui/dropdown-menu';
import { SearchInput } from '../ui/search-input';
import { SelectItem } from '../ui/select';
import { TabList, TabPanel } from '../ui/tabs';
import { moveInList, TaskGroup, TaskListRow } from '../ViewList';

const MAX_AVATARS = 3;
const TABS = [{ value: 'tasks', label: 'Tasks' }, { value: 'allocation', label: 'Allocation' }] as const;

interface ProjectsViewProps {
  projects: TimelineSwimlane[];
  tasks: Task[];
  milestones: ProjectMilestone[];
  people: Person[];
  statusColumns: StatusColumn[];
  initialState: ProjectsViewState;
  onStateChange: (state: ProjectsViewState) => void;
  onAddProject: () => void;
  onEditProject: (project: TimelineSwimlane) => void;
  onDeleteProject: (projectId: string) => void;
  onAddTask: (projectId: string) => void;
  onAddMilestone: (projectId: string) => void;
  onMilestoneClick: (milestone: ProjectMilestone) => void;
  onTaskClick: (task: Task) => void;
  onOpenAgentSettings: () => void;
}

export function ProjectsView({
  projects, tasks, milestones, people, statusColumns, initialState, onStateChange, onAddProject, onEditProject, onDeleteProject,
  onAddTask, onAddMilestone, onMilestoneClick, onTaskClick, onOpenAgentSettings,
}: ProjectsViewProps) {
  const [view, setView] = useState(initialState);
  const [filters, setFilters] = useState(NO_PROJECT_FILTERS);
  const [deleting, setDeleting] = useState<TimelineSwimlane | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const shouldFocus = useRef(false);
  const { figures, history, today, retry } = useWorkspaceFigures({ tasks, projects, milestones, people, statusColumns });
  const entries = useMemo(() => buildProjectEntries({ projects, tasks, milestones, statusColumns, figures, today }), [figures, milestones, projects, statusColumns, tasks, today]);
  const selected = entries.find(entry => entry.project.id === view.selectedProjectId);
  const report = useMemo(
    () => (selected ? buildProjectReport({ project: selected.project, tasks, milestones, people, statusColumns, figures, history, today }) : null),
    [figures, history, milestones, people, selected, statusColumns, tasks, today],
  );

  const show = (changes: Partial<ProjectsViewState>) => {
    if (changes.selectedProjectId !== undefined) shouldFocus.current = true;
    const next = { ...view, ...changes };
    setView(next);
    onStateChange(next);
  };
  useEffect(() => {
    if (!shouldFocus.current) return;
    shouldFocus.current = false;
    headingRef.current?.focus();
  }, [view.selectedProjectId]);

  const actionsFor = (project: TimelineSwimlane) => ({ onEdit: () => onEditProject(project), onAddTask: () => onAddTask(project.id), onDelete: () => setDeleting(project) });

  return (
    <div className="people-view">
      {selected && report ? (
        <>
          <ProjectList entries={entries} selectedId={selected.project.id} onSelect={selectedProjectId => show({ selectedProjectId })} onShowAll={() => show({ selectedProjectId: '' })} />
          <ProjectPage
            key={selected.project.id}
            report={report}
            history={history}
            tab={view.tab}
            headingRef={headingRef}
            onTabChange={tab => show({ tab })}
            onRetry={retry}
            onAddMilestone={() => onAddMilestone(selected.project.id)}
            onMilestoneClick={onMilestoneClick}
            onTaskClick={onTaskClick}
            onOpenAgentSettings={onOpenAgentSettings}
            {...actionsFor(selected.project)}
          />
        </>
      ) : (
        <ProjectDirectory
          entries={entries}
          filters={filters}
          headingRef={headingRef}
          onFiltersChange={setFilters}
          onSelect={selectedProjectId => show({ selectedProjectId })}
          onAddProject={onAddProject}
          actionsFor={actionsFor}
        />
      )}
      <DeleteConfirmDialog
        isOpen={deleting !== null}
        title={`Delete ${deleting?.name ?? 'project'}?`}
        description={deleting ? describeProjectDelete(deleting.id, tasks, milestones) : ''}
        confirmLabel="Delete project"
        onOpenChange={open => { if (!open) setDeleting(null); }}
        onCancel={() => setDeleting(null)}
        onConfirm={() => {
          onDeleteProject(deleting.id);
          setDeleting(null);
          show({ selectedProjectId: '' });
        }}
      />
    </div>
  );
}

function HealthPill({ health }: { health: MilestoneHealth }) {
  return <span className="people-pill" data-tone={HEALTH_TONES[health]}>{MILESTONE_HEALTH_VISUALS[health].label}</span>;
}

interface ProjectActions {
  onEdit: () => void;
  onAddTask: () => void;
  onDelete: () => void;
}

function ProjectMenu({ name, onOpen, onEdit, onAddTask, onDelete }: Partial<ProjectActions> & { name: string; onOpen?: () => void; onDelete: () => void }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="ghost" size="icon-sm" className="projects-menu" aria-label={`More actions for ${name}`}><Ellipsis className="size-4" /></Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {onOpen && <DropdownMenuItem onSelect={onOpen}>Open</DropdownMenuItem>}
        {onAddTask && <DropdownMenuItem onSelect={onAddTask}>Add task</DropdownMenuItem>}
        {onEdit && <DropdownMenuItem onSelect={onEdit}>Edit</DropdownMenuItem>}
        <DropdownMenuItem variant="destructive" onSelect={onDelete}>Delete project</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

interface ProjectDirectoryProps {
  entries: ProjectEntry[];
  filters: ProjectFilters;
  headingRef: { current: HTMLHeadingElement | null };
  onFiltersChange: (filters: ProjectFilters) => void;
  onSelect: (projectId: string) => void;
  onAddProject: () => void;
  actionsFor: (project: TimelineSwimlane) => ProjectActions;
}

function ProjectDirectory({ entries, filters, headingRef, onFiltersChange, onSelect, onAddProject, actionsFor }: ProjectDirectoryProps) {
  const [closed, setClosed] = useState<string[]>([]);
  const groups = useMemo(() => groupProjects(entries, filters), [entries, filters]);
  const team = useMemo(() => {
    const members = new Map(entries.flatMap(entry => entry.team.map(item => [item.personId, item.name] as const)));
    return [...members].sort(([, left], [, right]) => left.localeCompare(right));
  }, [entries]);
  const set = (changes: Partial<ProjectFilters>) => onFiltersChange({ ...filters, ...changes });

  return (
    <div className="people-card">
      <h1 ref={headingRef} tabIndex={-1} className="sr-only">Projects</h1>
      <div className="kanban-toolbar projects-toolbar">
        <SearchInput className="!w-56" value={filters.query} placeholder="Search projects" aria-label="Search projects" onChange={event => set({ query: event.target.value })} />
        <div className="kanban-toolbar-actions">
          <FilterSelect label="Group" tooltip="Group projects" value={filters.grouping} onValueChange={value => set({ grouping: value === 'none' ? 'none' : 'health' })}>
            <SelectItem value="health">Group: Health</SelectItem>
            <SelectItem value="none">No groups</SelectItem>
          </FilterSelect>
          <FilterSelect label="Health" value={filters.health} active={filters.health !== 'all'} onClear={() => set({ health: 'all' })} onValueChange={value => set({ health: value as ProjectFilters['health'] })}>
            <SelectItem value="all">All health</SelectItem>
            {(Object.keys(MILESTONE_HEALTH_VISUALS) as MilestoneHealth[]).map(health => <SelectItem key={health} value={health}>{MILESTONE_HEALTH_VISUALS[health].label}</SelectItem>)}
          </FilterSelect>
          <FilterSelect label="Person or agent" value={filters.person} active={filters.person !== 'all'} onClear={() => set({ person: 'all' })} onValueChange={person => set({ person })}>
            <SelectItem value="all">Anyone</SelectItem>
            {team.map(([id, name]) => <SelectItem key={id} value={id}>{name}</SelectItem>)}
          </FilterSelect>
          <RoundAddButton label="Add a project" onClick={onAddProject} />
        </div>
      </div>
      {entries.length === 0 ? (
        <div className="people-empty"><EmptyStateCard {...EMPTY_STATES.projects} onAction={onAddProject} /></div>
      ) : groups.length === 0 ? (
        <div className="people-empty" role="status"><EmptyStateCard {...projectsNoMatch(filters.query)} onAction={() => onFiltersChange({ ...NO_PROJECT_FILTERS, grouping: filters.grouping })} /></div>
      ) : (
        <div className="projects-scroll">
          <table className="projects-table">
            <caption className="sr-only">Projects</caption>
            <thead>
              <tr>
                <th scope="col">Project</th><th scope="col">Health</th><th scope="col">Progress</th><th scope="col" data-column="flight">Under way</th>
                <th scope="col" data-column="next">Next milestone</th><th scope="col" data-column="team">Team</th><th scope="col"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            {groups.map(group => (
              <DirectoryGroup
                key={group.id}
                group={group}
                isOpen={!closed.includes(group.id)}
                onToggle={() => setClosed(closed.includes(group.id) ? closed.filter(id => id !== group.id) : [...closed, group.id])}
                onSelect={onSelect}
                actionsFor={actionsFor}
              />
            ))}
          </table>
        </div>
      )}
    </div>
  );
}

function DirectoryGroup({ group, isOpen, onToggle, onSelect, actionsFor }: Pick<ProjectDirectoryProps, 'onSelect' | 'actionsFor'> & { group: ProjectGroup; isOpen: boolean; onToggle: () => void }) {
  return (
    <tbody>
      <tr className="projects-group">
        <th scope="rowgroup" colSpan={7}>
          <button type="button" className="people-group-toggle" aria-expanded={isOpen} onClick={onToggle}>
            <DropdownChevron className="people-group-chevron" />{group.label} <span>{group.projects.length}</span>
          </button>
        </th>
      </tr>
      {isOpen && group.projects.map(({ project, figure, nextMilestone, team }) => {
        const description = project.description || project.subtitle;
        return (
          <tr key={project.id} className="projects-row">
            <th scope="row">
              <AgentWorkGlow workKey={`project:${project.id}`} />
              <span className="projects-name">
                <ProjectColorDot project={project} className="size-2.5 shrink-0 rounded-[3px]" />
                {/* Covers the whole row. */}
                <button type="button" title={project.name} onClick={() => onSelect(project.id)}>{project.name}</button>
                {description && <span title={description}>{description}</span>}
              </span>
            </th>
            <td><span className="projects-health"><HealthPill health={figure.health} />{figure.health === 'at-risk' && <span>{summarizeRisk(figure.reasons)}</span>}</span></td>
            <td>
              {figure.totalTasks === 0 ? <span className="projects-quiet">No tasks</span> : (
                <span className="projects-progress"><span className="allocation-meter" aria-hidden="true"><span data-kind="agentic" style={{ width: `${figure.completionPercent}%` }} /></span>{figure.completedTasks} of {figure.totalTasks}</span>
              )}
            </td>
            <td data-column="flight"><span className={describeInFlight(figure) === 'Nothing active' ? 'projects-quiet' : undefined}>{describeInFlight(figure)}</span></td>
            <td data-column="next">
              {nextMilestone ? (
                <span className="projects-next"><span title={nextMilestone.title}>{nextMilestone.title}</span>{nextMilestone.date && <span data-overdue={nextMilestone.overdue || undefined}>{nextMilestone.date}{nextMilestone.overdue && ', overdue'}</span>}</span>
              ) : <span className="projects-quiet">Not planned</span>}
            </td>
            <td data-column="team">
              <span className="projects-team" title={team.map(item => item.name).join(', ')}>
                {team.slice(0, MAX_AVATARS).map(item => <ContributorAvatar key={item.personId} name={item.name} kind={item.kind} size="small" />)}
                {team.length > MAX_AVATARS && <span aria-hidden="true">+{team.length - MAX_AVATARS}</span>}
                <span className="sr-only">{team.map(item => item.name).join(', ') || 'No one yet'}</span>
              </span>
            </td>
            <td><ProjectMenu name={project.name} onOpen={() => onSelect(project.id)} {...actionsFor(project)} /></td>
          </tr>
        );
      })}
    </tbody>
  );
}

function ProjectList({ entries, selectedId, onSelect, onShowAll }: { entries: ProjectEntry[]; selectedId: string; onSelect: (projectId: string) => void; onShowAll: () => void }) {
  const [query, setQuery] = useState('');
  const groups = groupProjects(entries, { ...NO_PROJECT_FILTERS, query });
  return (
    <nav className="people-list" aria-label="Projects" onKeyDown={moveInList}>
      <SearchInput className="!h-9" value={query} placeholder="Search projects" aria-label="Search projects" onChange={event => setQuery(event.target.value)} />
      <div className="people-list-scroll">
        <button type="button" className="people-person projects-all" onClick={onShowAll}><ChevronLeft className="size-4" aria-hidden="true" />All projects</button>
        {groups.map(group => (
          <section key={group.id} aria-labelledby={`projects-group-${group.id}`}>
            <h2 id={`projects-group-${group.id}`} className="people-list-heading">{group.label} <span>{group.projects.length}</span></h2>
            <ul>
              {group.projects.map(({ project, openTasks }) => (
                <li key={project.id}>
                  <button type="button" className="people-person" aria-current={project.id === selectedId || undefined} onClick={() => onSelect(project.id)}>
                    <AgentWorkGlow look="task" workKey={`project:${project.id}`} />
                    <ProjectColorDot project={project} className="mx-0.5 size-2.5 shrink-0 rounded-[3px]" />
                    <span className="people-person-name min-w-0 flex-1" title={project.name}>{project.name}</span>
                    {openTasks > 0 && <span className="projects-count">{openTasks}<span className="sr-only"> open tasks</span></span>}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}
        {groups.length === 0 && (
          <div className="people-no-match" role="status">
            No project matches “{query.trim()}”.
            <Button type="button" variant="link" onClick={() => setQuery('')}>Clear search</Button>
          </div>
        )}
      </div>
    </nav>
  );
}

interface ProjectPageProps extends ProjectActions {
  report: ProjectReport;
  history: HistoryState;
  tab: ProjectsViewState['tab'];
  headingRef: { current: HTMLHeadingElement | null };
  onTabChange: (tab: ProjectsViewState['tab']) => void;
  onRetry: () => void;
  onAddMilestone: () => void;
  onMilestoneClick: (milestone: ProjectMilestone) => void;
  onTaskClick: (task: Task) => void;
  onOpenAgentSettings: () => void;
}

export function ProjectPage({
  report, history, tab, headingRef, onTabChange, onRetry, onAddMilestone, onMilestoneClick, onTaskClick, onOpenAgentSettings, onEdit, onAddTask, onDelete,
}: ProjectPageProps) {
  const [isExporting, setIsExporting] = useState(false);
  const { project, risks } = report;
  const setup = useMemo(() => projectReportSetup(report), [report]);
  const sections: AllocationSection[] = [
    { id: 'project', title: 'Whole project', allocation: report.allocation },
    ...report.milestones.filter(item => item.allocation && item.allocation.rows.length > 0).map(item => ({
      id: item.id,
      title: item.title,
      detail: item.milestone && <><MilestoneDate item={item} /><HealthPill health={item.health} /></>,
      allocation: item.allocation,
    })),
  ];

  return (
    <div className="people-card">
      <header className="people-toolbar projects-header">
        <ProjectColorDot project={project} className="size-3 shrink-0 rounded-smooth-[4px]" />
        <h1 ref={headingRef} tabIndex={-1} title={project.name}>{project.name}</h1>
        <HealthPill health={report.health} />
        <p title={risks.join('. ')}>{risks[0]}{risks.length > 1 && ` +${risks.length - 1} more`}</p>
        <Button type="button" variant="tertiary" disabled={history === 'loading'} onClick={() => setIsExporting(true)}>Export PDF</Button>
        <Button type="button" variant="tertiary" onClick={onEdit}>Edit</Button>
        <Button type="button" variant="primary" onClick={onAddTask}>Add task</Button>
        <ProjectMenu name={project.name} onDelete={onDelete} />
      </header>
      {isExporting && <ReportDialog setup={setup} onClose={() => setIsExporting(false)} />}
      <div className="people-body">
        <div className="projects-main">
          <TabList id="project" label="Project" className="projects-tabs" value={tab} tabs={TABS} onChange={onTabChange} />
          {history === 'failed' && (
            <p role="status" className="omvra-notice omvra-notice--sm omvra-tone-warning">
              Omvra couldn’t read the agent sessions, so token use and some contributions may be missing.
              <Button type="button" variant="link" onClick={onRetry}>Try again</Button>
            </p>
          )}
          <TabPanel id="project" value={tab} className="projects-panel">
            {tab === 'tasks' ? <>
            {report.stages.length > 0 && (
              <div className="projects-stages">
                <div aria-hidden="true">{report.stages.map(stage => <span key={stage.id} data-stage={stage.id} style={{ flexGrow: stage.count }} />)}</div>
                <ul>{report.stages.map(stage => <li key={stage.id}><span data-stage={stage.id} aria-hidden="true" />{stage.count} {stage.label}</li>)}</ul>
              </div>
            )}
            {report.groups.length === 0 && <EmptyStateCard compact {...EMPTY_STATES.projectTasks} onAction={onAddTask} />}
            <div className="people-tasks">
              {report.groups.map(group => (
                <TaskGroup key={group.id} label={group.label} count={group.tasks.length} note={group.counted ? undefined : 'not counted in progress'} startsClosed={group.finished}>
                  {group.tasks.map(item => (
                    <TaskListRow
                      key={item.task.id}
                      task={item.task}
                      milestone={item.milestone}
                      isLate={item.late !== null}
                      lateReason={item.late ?? undefined}
                      onTaskClick={onTaskClick}
                      showsAgentWork
                      owner={(
                        <span className="projects-owner" title={item.owner?.name}>
                          {item.owner ? <><ContributorAvatar name={item.owner.name} kind={item.owner.kind} size="small" /><span>{item.owner.name}</span></> : <span className="projects-quiet">No one</span>}
                        </span>
                      )}
                    />
                  ))}
                </TaskGroup>
              ))}
            </div>
            </> : report.allocation.rows.length === 0 ? <EmptyStateCard compact {...EMPTY_STATES.projectAllocation} /> : (
              <>
                <AllocationSummary allocation={report.allocation} />
                <AllocationTable caption={`Who worked on ${project.name}`} sections={sections} />
              </>
            )}
          </TabPanel>
        </div>
        {tab === 'tasks' && (
          <ProjectDetails report={report} onShowAllocation={() => onTabChange('allocation')} onAddMilestone={onAddMilestone} onMilestoneClick={onMilestoneClick} onEdit={onEdit} onOpenAgentSettings={onOpenAgentSettings} />
        )}
      </div>
    </div>
  );
}

function MilestoneDate({ item }: { item: ProjectReportMilestone }) {
  return <span className="projects-date" data-overdue={item.overdue || undefined}>{formatShortDate(item.date ?? undefined) ?? 'No date'}{item.overdue && ', overdue'}</span>;
}

function ProjectDetails({ report, onShowAllocation, onAddMilestone, onMilestoneClick, onEdit, onOpenAgentSettings }: Pick<ProjectPageProps, 'report' | 'onAddMilestone' | 'onMilestoneClick' | 'onEdit' | 'onOpenAgentSettings'> & { onShowAllocation: () => void }) {
  const { project, allocation, risks } = report;
  const planned = report.milestones.filter(item => item.milestone && !item.milestone.archived);
  const connection = useAgentConnection(project.id);
  return (
    <aside className="people-context" aria-label={`About ${project.name}`}>
      {(report.description || risks.length > 1) && (
        <section>
          {report.description && <p>{report.description}</p>}
          {risks.length > 1 && <><h3 className="mt-4">Why it is at risk</h3><ul className="projects-risks">{risks.map(risk => <li key={risk}>{risk}</li>)}</ul></>}
        </section>
      )}
      <section>
        <h3 className="projects-details-heading">Milestones<Button type="button" variant="link" onClick={onAddMilestone} aria-label="Add a milestone">Add</Button></h3>
        {planned.length === 0 && <p>No milestones yet.</p>}
        <ul className="projects-milestones">
          {planned.map(item => (
            <li key={item.id}>
              <button type="button" onClick={() => onMilestoneClick(item.milestone)}>
                <span className="projects-milestone-title"><span title={item.title}>{item.title}</span><HealthPill health={item.health} /></span>
                <span className="allocation-meter" aria-hidden="true"><span data-kind="agentic" style={{ width: `${item.percent}%` }} /></span>
                <span className="projects-milestone-facts"><span>{item.progress}{item.allocation && ` · ${item.allocation.crew}`}</span><MilestoneDate item={item} /></span>
              </button>
            </li>
          ))}
        </ul>
      </section>
      <section>
        <h3 className="projects-details-heading">Allocation{allocation.rows.length > 0 && <Button type="button" variant="link" onClick={onShowAllocation} aria-label="Show allocation details">Details</Button>}</h3>
        {allocation.rows.length === 0 ? <p>No one has worked on this yet.</p> : (
          <>
            <SplitBar allocation={allocation} className="mb-2" />
            {[allocation.agents, allocation.people].filter(side => side.count > 0).map(side => (
              <div key={side.label} className="projects-side">
                <span>{side.label}</span>
                <span title={side.names.join(', ')}>
                  {side.names.slice(0, 5).map((name, index) => <ContributorAvatar key={index} name={name} kind={side === allocation.agents ? 'agentic' : 'human'} size="small" />)}
                  {side.names.length > 5 && `+${side.names.length - 5}`}
                </span>
                <span>{side.share}</span>
              </div>
            ))}
            <p>Share of estimated contribution</p>
            <EstimateExplainer basis={allocation.basis} />
          </>
        )}
      </section>
      <section>
        <h3>For agents</h3>
        <dl className="projects-defaults">
          <div><dt>Folder</dt><dd title={project.repositoryFolder}>{project.repositoryFolder || (project.needsFolder ? 'Not on this computer' : 'Not set')}</dd><Button type="button" variant="link" onClick={onEdit} aria-label="Change the project folder">Change</Button></div>
          <div><dt>Agent app</dt><dd>{connection}</dd><Button type="button" variant="link" onClick={onOpenAgentSettings} aria-label="Change the agent app">Change</Button></div>
        </dl>
      </section>
    </aside>
  );
}

/** The app that runs agents for this project: its own, or the workspace default. */
function useAgentConnection(projectId: string): string {
  const [name, setName] = useState('…');
  useEffect(() => {
    let isCurrent = true;
    const read = async () => {
      const result = await window.electron?.agentRuntime?.getState?.().catch(() => null);
      if (!isCurrent) return;
      if (!result?.ok || !result.value) return setName('Unavailable');
      const { defaults, profiles } = result.value;
      const own = defaults.projectProfileIds?.[projectId];
      const profile = profiles.find(item => item.id === (own || defaults.globalProfileId));
      setName(profile ? `${profile.name}${own ? '' : ' (default)'}` : 'Not set');
    };
    void read();
    return () => { isCurrent = false; };
  }, [projectId]);
  return name;
}
