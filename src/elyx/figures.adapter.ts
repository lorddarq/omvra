// Made-up progress and contribution figures for Elyx, worked out by the app's own rules so they agree.
import type { AllocationSection } from '../app/components/AllocationTable';
import { swimlanes } from '../app/constants/swimlanes';
import { describeAllocation, type AllocationReport } from '../app/domain/allocationReport';
import { summarizeMilestone, type RoadmapMilestoneSummary } from '../app/domain/roadmap';
import type { TaskStatus } from '../app/types';
import { milestone, task } from './workspace.adapter';

const PROGRESS: Record<'in-progress' | 'at-risk' | 'complete' | 'planned' | 'empty', TaskStatus[]> = {
  'in-progress': ['done', 'done', 'done', 'under-review', 'in-progress', 'in-progress', 'open', 'open'],
  'at-risk': ['done', 'under-review', 'in-progress', 'in-progress', 'open', 'open'],
  complete: ['done', 'done', 'done', 'done', 'done', 'done'],
  planned: ['open', 'open', 'open', 'open'],
  empty: [],
};

export function milestoneSummary({
  scenario = 'in-progress',
}: {
  scenario?: 'in-progress' | 'at-risk' | 'complete' | 'planned' | 'empty';
} = {}): RoadmapMilestoneSummary {
  // A task that ends after its milestone puts the milestone at risk.
  const endDate = scenario === 'at-risk' ? '2026-02-06' : '2026-01-16';
  return summarizeMilestone(milestone(), PROGRESS[scenario].map((status, index) => task({ status, endDate }, index)), swimlanes);
}

export function allocation({
  agentShare = 60,
}: {
  /**
   * How much of the work agents did, in percent.
   * @elyx_range {min: 0, max: 100, step: 1}
   */
  agentShare?: number;
} = {}): AllocationReport {
  const share = Math.round(Math.min(100, Math.max(0, agentShare)));
  const usage = { tokens: 1_240_000, sessions: 4, sessionsReporting: 4 };
  const agent = { tasksLed: 3, tasksHelped: 1, loggedMinutes: 260 };
  const person = { tasksLed: 2, tasksHelped: 1, loggedMinutes: 390 };
  return describeAllocation({
    contributors: [
      { personId: 'agent-1', name: 'Igor', role: 'Developer', kind: 'agentic', removed: false, sharePercent: share, usage, ...agent },
      { personId: 'person-1', name: 'Jessica Lee', role: 'Designer', kind: 'human', removed: false, sharePercent: 100 - share, usage: { tokens: null, sessions: 0, sessionsReporting: 0 }, ...person },
    ],
    agents: { count: 1, sharePercent: share, ...agent },
    people: { count: 1, sharePercent: 100 - share, ...person },
    usage,
    basis: { countedTasks: 5, notStartedTasks: 2, unassignedTasks: 0, sharedByLoggedTime: 1, sharedEqually: 1 },
    unattributedMinutes: 0,
  }, 'ready');
}

const FIRST_SECTION = 'Design freeze';
const SECTIONS = [FIRST_SECTION, 'Beta', 'Launch'];

export function allocationSection({
  title = FIRST_SECTION,
  agentShare = 60,
}: {
  title?: string;
  /**
   * How much of the work agents did, in percent.
   * @elyx_range {min: 0, max: 100, step: 1}
   */
  agentShare?: number;
} = {}, index = 0): AllocationSection {
  return {
    id: `section-${index + 1}`,
    title: title === FIRST_SECTION ? SECTIONS[index % SECTIONS.length] : title,
    allocation: allocation({ agentShare }),
  };
}
