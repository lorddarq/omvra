/**
 * What each empty place says, and what its button does. EmptyStateCard draws these.
 * Figma: section 1733:25814. Orange pictures and buttons create something; dark ones do not.
 */
export type EmptyStatePicture =
  | 'projects' | 'people' | 'tasks' | 'milestones'
  | 'tasks-small' | 'projects-small' | 'files-small' | 'comments-small'
  | 'dependencies-small' | 'milestones-small' | 'history-small' | 'people-small';

export interface EmptyStateMessage {
  picture: EmptyStatePicture;
  title: string;
  description: string;
  /** The button's label. The view passes `onAction`. */
  actionLabel?: string;
  /** Use the orange button, for a next step that creates something. */
  creates?: boolean;
  /** Puts the reset arrow in the button. */
  resets?: boolean;
}

export const EMPTY_STATES = {
  timelineProjects: {
    picture: 'projects',
    title: 'No project',
    description: 'Create a new project to start planning work on the timeline. Tasks placed into a project will show up here automatically.',
    actionLabel: 'Create a project',
    creates: true,
  },
  timelinePeople: {
    picture: 'people',
    title: 'No people',
    description: 'Add people to plan work by assignee, then switch back here to schedule and review capacity.',
    actionLabel: 'Add a person',
    creates: true,
  },
  timelineUnscheduledProjects: {
    picture: 'tasks',
    title: 'No scheduled work',
    description: 'Click and drag inside a project row to create the first task on the timeline and assign it to that project.',
  },
  timelineUnscheduledPeople: {
    picture: 'tasks',
    title: 'No scheduled work',
    description: 'Drag across a row to schedule work for that person. You can change the dates later.',
  },
  milestones: {
    picture: 'milestones',
    title: 'No roadmap milestones',
    description: 'Create a milestone to group task work around a project delivery point, then track composition and date risk here.',
    actionLabel: 'Create milestone',
    creates: true,
  },
  milestonesFiltered: {
    picture: 'milestones',
    title: 'No milestones found',
    description: 'Adjust the roadmap filters or turn on completed work in Settings → Tasks to bring milestones back into view.',
    actionLabel: 'Reset Filters',
    resets: true,
  },
  milestoneRow: {
    picture: 'tasks-small',
    title: 'No linked tasks',
    description: 'Link tasks to this milestone to show delivery progress and dependency context.',
    actionLabel: 'Link tasks',
  },
  milestoneTasks: {
    picture: 'tasks-small',
    title: 'No linked tasks',
    description: 'Link tasks to show delivery progress and dependencies.',
    actionLabel: 'Link tasks',
  },
  milestoneStart: {
    picture: 'tasks-small',
    title: 'No linked tasks to start',
    description: 'Link tasks to this milestone, then come back to start work on them.',
    actionLabel: 'Link tasks',
  },
  milestoneDescription: {
    picture: 'files-small',
    title: 'No description',
    description: 'Describe what this milestone delivers so tasks and agents share the same goal.',
    actionLabel: 'Add description',
  },
  taskDescription: {
    picture: 'files-small',
    title: 'No description',
    description: 'Add notes, scope or acceptance details so the task is easier to review and hand off.',
    actionLabel: 'Add description',
  },
  taskFiles: {
    picture: 'files-small',
    title: 'No files attached',
    description: 'Source material and supporting files will show up here.',
    actionLabel: 'Add files',
  },
  /** In the editor, where the button to add files is right above. */
  taskFilesEditor: {
    picture: 'files-small',
    title: 'No files attached',
    description: 'Add source material, exports and other supporting files to this task.',
  },
  taskComments: {
    picture: 'comments-small',
    title: 'No comments yet',
    description: 'Leave context, review notes or handoff details to keep the conversation with the work.',
  },
  taskDependencies: {
    picture: 'dependencies-small',
    title: 'No dependencies',
    description: 'Add a task from the same milestone when this one has to wait for it.',
    actionLabel: 'Add dependency',
  },
  dependenciesNeedMilestone: {
    picture: 'milestones-small',
    title: 'Select a milestone first',
    description: 'A task can only depend on tasks in the same milestone.',
  },
  dependenciesNeedTasks: {
    picture: 'tasks-small',
    title: 'No tasks to depend on yet',
    description: 'Link more tasks to this milestone and you can choose them here.',
  },
  taskHistory: {
    picture: 'history-small',
    title: 'No meaningful history yet',
    description: 'Comments, time logs, attachments and schedule changes don’t create checkpoints.',
  },
  taskHistoryUnavailable: {
    picture: 'history-small',
    title: 'Context history unavailable',
    description: 'Open this workspace in the Omvra desktop app to see task context.',
  },
  agents: {
    picture: 'people',
    title: 'No agents yet',
    description: 'Add an agent to describe how it works and give it tasks, or import a profile from a Markdown file.',
    actionLabel: 'Add an agent',
    creates: true,
  },
  people: {
    picture: 'people',
    title: 'No people yet',
    description: 'Add the people you work with to assign tasks and see who has room. Agents have their own view.',
    actionLabel: 'Add a person',
    creates: true,
  },
  projects: {
    picture: 'projects',
    title: 'No projects yet',
    description: 'A project keeps its tasks, milestones and folder together, and shows what needs attention.',
    actionLabel: 'Add a project',
    creates: true,
  },
  projectTasks: {
    picture: 'tasks-small',
    title: 'No tasks in this project',
    description: 'Add a task here, or choose this project on a task you already have.',
    actionLabel: 'Add task',
    creates: true,
  },
  projectAllocation: {
    picture: 'people-small',
    title: 'No one has worked on this yet',
    description: 'Shares appear when a task with someone assigned has started.',
  },
  contributors: {
    picture: 'people-small',
    title: 'No contributors available',
    description: 'There is no one this overseer can coordinate yet. Add a person or an agent first.',
  },
} satisfies Record<string, EmptyStateMessage>;

/** The board when a search or a filter hides every task. */
export function kanbanNoMatch(query: string): EmptyStateMessage {
  const trimmed = query.trim();
  return {
    picture: 'tasks-small',
    title: trimmed ? `No tasks match “${trimmed}”` : 'No tasks match these filters',
    description: 'Change the search or filters to bring tasks back.',
    actionLabel: 'Clear filters',
  };
}

/** The project directory when a search or a filter hides everything. */
export function projectsNoMatch(query: string): EmptyStateMessage {
  const trimmed = query.trim();
  return {
    picture: 'projects-small',
    title: trimmed ? `No projects match “${trimmed}”` : 'No projects match these filters',
    description: 'Change the search or filters to bring projects back.',
    actionLabel: 'Clear filters',
  };
}

/** Someone who does not lead any task yet. */
export function noWorkYet(name: string): EmptyStateMessage {
  return { picture: 'tasks-small', title: 'No work yet', description: `Tasks assigned to ${name} will show up here.` };
}

/** A search inside a dialog that finds nothing. */
export function noSearchMatch(what: 'tasks' | 'linked tasks' | 'projects' | 'dependencies', query: string): EmptyStateMessage {
  const description = {
    tasks: 'Try a different title, status, note or project.',
    'linked tasks': 'Try a different task title or dependency keyword.',
    projects: 'Try a different project name, or clear the search to see every project.',
    dependencies: 'Try a different task title or status.',
  }[what];
  return {
    picture: what === 'projects' ? 'projects-small' : what === 'dependencies' ? 'dependencies-small' : 'tasks-small',
    title: `No ${what} match “${query.trim()}”`,
    description,
    actionLabel: 'Clear search',
  };
}
