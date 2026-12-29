// Made-up workspace records for Elyx, each from a few values a designer can edit.
// The second parameter is the item's place when a component takes a list of them.
import type {
  AgentProvider,
  Person,
  PersonKind,
  ProjectMilestone,
  StatusColumn,
  Task,
  TaskAttachment,
  TaskComment,
  TaskPriority,
  TaskStatus,
  TimelineSwimlane,
} from '../app/types';
import { swimlanes } from '../app/constants/swimlanes';

const FIRST_TASK = 'Redesign the settings page';
const TASKS = [FIRST_TASK, 'Fix CSV export', 'Write the release notes', 'Check contrast in dark mode', 'Plan the beta'];
const FIRST_PROJECT = 'Billing app';
const PROJECTS = [FIRST_PROJECT, 'Website', 'Mobile app'];
const FIRST_PROJECT_COLOR = '#3b82f6';
const PROJECT_COLORS = [FIRST_PROJECT_COLOR, '#10b981', '#8b5cf6'];
const FIRST_PERSON = 'Jessica Lee';
const PEOPLE = [FIRST_PERSON, 'Randy Pike', 'Brogh Fae', 'Tizzle Allum'];
const FIRST_MILESTONE = 'Design freeze';
const MILESTONES = [FIRST_MILESTONE, 'Beta', 'Launch'];

/** The value someone set, or a different one for each item of a list. */
const vary = (value: string, first: string, all: string[], index: number) => (value === first ? all[index % all.length] : value);

export function task({
  title = FIRST_TASK,
  notes = 'Group the pages by topic, and move updates to the end.',
  status = 'in-progress',
  priority = 'normal',
  endDate = '2026-01-16',
  archived = false,
}: {
  title?: string;
  notes?: string;
  status?: TaskStatus;
  priority?: TaskPriority;
  /** Year, month and day, such as 2026-01-16. */
  endDate?: string;
  archived?: boolean;
} = {}, index = 0): Task {
  return {
    id: `task-${index + 1}`,
    title: vary(title, FIRST_TASK, TASKS, index),
    notes,
    status,
    priority,
    startDate: '2026-01-05',
    endDate,
    archived,
    swimlaneId: 'project-1',
    projectIds: ['project-1'],
    project: FIRST_PROJECT,
    assigneeId: 'person-1',
    milestoneId: 'milestone-1',
  };
}

export function person({
  name = FIRST_PERSON,
  role = 'Designer',
  kind = 'human',
}: {
  name?: string;
  role?: string;
  kind?: PersonKind;
} = {}, index = 0): Person {
  return {
    id: `person-${index + 1}`,
    name: vary(name, FIRST_PERSON, PEOPLE, index),
    role,
    kind,
  };
}

/** What an agent's picture shows. */
export function agent({
  name = 'Igor',
  provider = 'claude',
}: {
  name?: string;
  provider?: AgentProvider;
} = {}): Pick<Person, 'name' | 'providerPreference'> {
  return { name, providerPreference: provider };
}

export function project({
  name = FIRST_PROJECT,
  color = FIRST_PROJECT_COLOR,
}: {
  name?: string;
  /** @elyx_color */
  color?: string;
} = {}, index = 0): Pick<TimelineSwimlane, 'id' | 'name' | 'color'> {
  return {
    id: `project-${index + 1}`,
    name: vary(name, FIRST_PROJECT, PROJECTS, index),
    color: vary(color, FIRST_PROJECT_COLOR, PROJECT_COLORS, index),
  };
}

export function milestone({
  title = FIRST_MILESTONE,
  startDate = '2026-01-05',
  endDate = '2026-01-30',
}: {
  title?: string;
  /** Year, month and day, such as 2026-01-05. */
  startDate?: string;
  endDate?: string;
} = {}, index = 0): ProjectMilestone {
  return {
    id: `milestone-${index + 1}`,
    title: vary(title, FIRST_MILESTONE, MILESTONES, index),
    projectIds: ['project-1'],
    startDate,
    endDate,
  };
}

/** Which tasks of a list end too late, by the ids `task` gives them. */
export function lateTaskIds({
  late = 1,
}: {
  /** How many, from the top of the list. */
  late?: number;
} = {}): Set<string> {
  return new Set(Array.from({ length: Math.max(0, Math.round(late)) }, (_, index) => `task-${index + 1}`));
}

/** The columns a new board has. */
export function statusColumns(): StatusColumn[] {
  return swimlanes;
}

export function statusColumn({
  title = 'In Progress',
  color = '#3b82f6',
  description = 'Someone is working on it.',
}: {
  title?: string;
  /** @elyx_color */
  color?: string;
  description?: string;
} = {}, index = 0): StatusColumn {
  return { id: `column-${index + 1}`, title, color, description, loadClassification: 'in-progress', roadmapStage: 'in-progress' };
}

export function comment({
  author = FIRST_PERSON,
  content = 'The new grouping reads much better. Can we keep search at the top?',
}: {
  author?: string;
  content?: string;
} = {}, index = 0): TaskComment {
  return { id: `comment-${index + 1}`, author: vary(author, FIRST_PERSON, PEOPLE, index), content, createdAt: '2025-12-30T09:30:00.000Z' };
}

export function attachment({
  name = 'settings-wireframes.pdf',
  kilobytes = 840,
}: {
  name?: string;
  kilobytes?: number;
} = {}, index = 0): TaskAttachment {
  const path = `/Users/omvra/Documents/${index + 1}/${name}`;
  return { id: `attachment-${index + 1}`, name, path, uri: `file://${path}`, size: kilobytes * 1024, addedAt: '2025-12-30T09:30:00.000Z' };
}
