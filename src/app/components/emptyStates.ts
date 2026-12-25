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
  notifications: {
    picture: 'tasks',
    title: 'No notifications yet',
    description: 'When an agent has a question, needs your permission or finishes work, you can answer it here.',
  },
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
    description: 'Add the people you work with, then come back to see who does what and when.',
    actionLabel: 'Add a person',
    creates: true,
  },
  timelineUnscheduledProjects: {
    picture: 'tasks',
    title: 'No scheduled work',
    description: 'Drag across a project’s row to add its first task.',
  },
  timelineUnscheduledPeople: {
    picture: 'tasks',
    title: 'No scheduled work',
    description: 'Drag across a row to schedule work for that person. You can change the dates later.',
  },
  milestones: {
    picture: 'milestones',
    title: 'No milestones yet',
    description: 'A milestone is a date your project works towards, like a launch. Create one to see which tasks lead up to it and what might be late.',
    actionLabel: 'Create milestone',
    creates: true,
  },
  milestonesFiltered: {
    picture: 'milestones',
    title: 'No milestones found',
    description: 'Change the filters, or show completed work in Settings → Tasks, to see more milestones.',
    actionLabel: 'Reset filters',
    resets: true,
  },
  milestoneRow: {
    picture: 'tasks-small',
    title: 'No linked tasks',
    description: 'Link tasks to this milestone to see its progress and what waits for what.',
    actionLabel: 'Link tasks',
  },
  milestoneTasks: {
    picture: 'tasks-small',
    title: 'No linked tasks',
    description: 'Link tasks to see progress and what waits for what.',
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
    description: 'Say what this milestone delivers, so everyone works towards the same result.',
    actionLabel: 'Add description',
  },
  taskDescription: {
    picture: 'files-small',
    title: 'No description',
    description: 'Say what needs to happen and how you’ll know it’s done.',
    actionLabel: 'Add description',
  },
  taskFiles: {
    picture: 'files-small',
    title: 'No files attached',
    description: 'Files you add to this task show up here.',
    actionLabel: 'Add files',
  },
  /** In the editor, where the button to add files is right above. */
  taskFilesEditor: {
    picture: 'files-small',
    title: 'No files attached',
    description: 'Add briefs, designs or anything else this task needs.',
  },
  taskComments: {
    picture: 'comments-small',
    title: 'No comments yet',
    description: 'Leave a question, feedback or an update for the next person.',
  },
  taskDependencies: {
    picture: 'dependencies-small',
    title: 'No dependencies',
    description: 'Does this task have to wait for another one? Add it here.',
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
    title: 'No history yet',
    description: 'Decisions and handovers show up here. Comments, logged time, files and date changes don’t.',
  },
  taskHistoryUnavailable: {
    picture: 'history-small',
    title: 'History isn’t available here',
    description: 'Open this workspace in the Omvra desktop app to see it.',
  },
  agents: {
    picture: 'people',
    title: 'No agents yet',
    description: 'An agent is an AI helper you can give tasks to. Add one and describe how it should work, or import a profile you already have.',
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
    description: 'There is no other agent to help with this task yet. Add one first.',
  },
} satisfies Record<string, EmptyStateMessage>;

/** Notifications when a search or filter hides what needs an answer. `hidden` is how many still do. */
export function notificationsNoMatch(hasMatches: boolean, hidden: number): EmptyStateMessage {
  return {
    picture: 'tasks-small',
    title: hasMatches ? 'Nothing here needs you' : 'No notifications match',
    description: hidden > 0
      ? `${hidden} ${hidden === 1 ? 'item needs' : 'items need'} you outside your search and filters.`
      : hasMatches ? 'Pick one on the left to read it.' : 'Change the search or filters to bring notifications back.',
    actionLabel: 'Clear filters',
  };
}

/** Notifications when everything was answered. `working` is an agent that is busy right now. */
export function nothingNeedsYou(working?: { agent: string; title: string }): EmptyStateMessage {
  return {
    picture: 'tasks',
    title: 'Nothing needs you',
    description: working
      ? `${working.agent} is working on “${working.title}”. You’ll see it here if ${working.agent} has a question or finishes.`
      : 'You’ll see it here when an agent has a question or finishes work.',
  };
}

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
