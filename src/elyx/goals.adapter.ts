// A made-up workflow for Elyx: its record, one step of it and its schedule.
import type { GoalElement, GoalElementType, GoalRecord, GoalSchedule, GoalScheduleFrequency } from '../app/types';

export function goalElement({
  type = 'agent',
  title = 'Fix the CSV export',
}: {
  /** What the step is. Each kind has its own settings. */
  type?: GoalElementType;
  title?: string;
} = {}, index = 0): GoalElement {
  return {
    id: `step-${index + 1}`,
    type,
    title,
    x: 80 + index * 280,
    y: 120,
    status: 'draft',
    readiness: 'ready',
    humanInputPrompt: 'Which file format should the export use?',
    retryMaxAttempts: 3,
    conditionPositiveOutcome: 'Hand the export over for review.',
    conditionNegativeOutcome: 'Go back and fix the quoting.',
  };
}

export function goal(): GoalRecord {
  return {
    id: 'goal-1',
    title: 'Ship the CSV export',
    updatedAt: '2025-12-30T09:30:00.000Z',
    elements: [goalElement()],
    projectBindings: [{ id: 'binding-1', projectId: 'project-1', role: 'primary' }],
  };
}

export function goalSchedule({
  enabled = true,
  repeats = 'weekly',
}: {
  enabled?: boolean;
  repeats?: GoalScheduleFrequency;
} = {}): GoalSchedule {
  return {
    id: 'schedule-1',
    goalId: 'goal-1',
    enabled,
    rule: { mode: 'recurring', frequency: repeats, time: '09:00', dayOfWeek: 1, dayOfMonth: 1 },
    timezone: 'Europe/Copenhagen',
    startsAt: '2026-01-05',
    temporalMode: 'latest',
    updatedAt: '2025-12-30T09:30:00.000Z',
  };
}
