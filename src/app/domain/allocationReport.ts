// Puts contribution and token figures into words, once for the screens and the PDF reports.
// The calculations are in figures.ts.
import type { AllocationFigure, ContributorFigure, ContributorTotal, TokenFigure } from './figures.ts';

/** Whether agent history could be read. Without it, token use is unknown, which is not the same as "not reported". */
export type HistoryState = 'loading' | 'ready' | 'failed';

export interface AllocationRow {
  id: string;
  name: string;
  role?: string;
  kind: 'agentic' | 'human';
  type: string;
  removed: boolean;
  percent: number;
  share: string;
  led: string;
  helped: string;
  logged: string;
  tokens: string;
}

export interface AllocationSide {
  count: number;
  /** "4 agents" */
  label: string;
  names: string[];
  percent: number;
  share: string;
  led: string;
  helped: string;
  logged: string;
  /** "13 tasks led · 31h logged · ≈10.7M tokens" */
  detail: string;
}

export interface AllocationReport {
  rows: AllocationRow[];
  agents: AllocationSide;
  people: AllocationSide;
  tokens: string;
  /** False until a started task has a contributor. */
  hasShares: boolean;
  /** "4 agents · 2 people" */
  crew: string;
  /** "4 agents: Edgar, Ted, Iris, Mark. 2 people: John, Maya." */
  crewNames: string;
  /** How the figures were made, one paragraph each. */
  basis: string[];
}

export const NOT_REPORTED = 'not reported';

export const countOf = (total: number, one: string, many = `${one}s`) => `${total} ${total === 1 ? one : many}`;
const capitalize = (text: string) => text[0].toUpperCase() + text.slice(1);
const countPeople = (total: number) => countOf(total, 'person', 'people');

export function formatShare(percent: number | null): string {
  return percent === null ? '–' : `≈${percent}%`;
}

export function formatMinutes(minutes: number): string {
  const total = Math.round(minutes);
  if (total <= 0) return 'None';
  return [Math.floor(total / 60) > 0 && `${Math.floor(total / 60)}h`, total % 60 > 0 && `${total % 60}m`].filter(Boolean).join(' ');
}

export function formatTokenCount(tokens: number): string {
  if (tokens >= 999_500) return `≈${Number((tokens / 1_000_000).toFixed(1))}M`;
  return tokens >= 1000 ? `≈${Math.round(tokens / 1000)}K` : `≈${tokens}`;
}

export function formatTokens(usage: TokenFigure, history: HistoryState = 'ready'): string {
  if (history !== 'ready') return history === 'loading' ? 'loading…' : 'unavailable';
  return usage.tokens === null ? NOT_REPORTED : formatTokenCount(usage.tokens);
}

/** How many sessions the tokens come from. */
export function describeTokenCoverage(usage: TokenFigure, history: HistoryState = 'ready'): string {
  if (history === 'loading') return 'Agent sessions are still being read.';
  if (history === 'failed') return 'Omvra couldn’t read the agent sessions, so it can’t show token use.';
  if (usage.sessions === 0) return 'No agent sessions ran in Omvra for this work.';
  const missing = usage.sessions - usage.sessionsReporting;
  const reported = `${usage.sessionsReporting} of ${countOf(usage.sessions, 'agent session')} reported ${usage.sessions === 1 ? 'its' : 'their'} use.`;
  return missing === 0 ? reported : `${reported} The other ${missing} ${missing === 1 ? 'is' : 'are'} not counted, so the real total may be higher.`;
}

const none = (total: number) => (total === 0 ? 'None' : String(total));

function describeRow(row: ContributorFigure, history: HistoryState): AllocationRow {
  const isAgent = row.kind === 'agentic';
  return {
    id: row.personId,
    name: row.name,
    role: row.role,
    kind: isAgent ? 'agentic' : 'human',
    type: isAgent ? 'Agent' : 'Person',
    removed: row.removed,
    percent: row.sharePercent ?? 0,
    share: formatShare(row.sharePercent),
    led: none(row.tasksLed),
    helped: none(row.tasksHelped),
    logged: formatMinutes(row.loggedMinutes),
    // People have no provider to report anything.
    tokens: isAgent ? capitalize(formatTokens(row.usage, history)) : '–',
  };
}

function describeSide(total: ContributorTotal, rows: AllocationRow[], label: string, tokens?: string): AllocationSide {
  const logged = formatMinutes(total.loggedMinutes);
  return {
    count: total.count,
    label,
    names: rows.map(row => row.name),
    percent: total.sharePercent ?? 0,
    share: formatShare(total.sharePercent),
    led: none(total.tasksLed),
    helped: none(total.tasksHelped),
    logged,
    detail: [
      `${countOf(total.tasksLed, 'task')} led`,
      total.loggedMinutes > 0 ? `${logged} logged` : 'no time logged',
      total.count > 0 && tokens ? (tokens.startsWith('≈') ? `${tokens} tokens` : `tokens ${tokens}`) : '',
    ].filter(Boolean).join(' · '),
  };
}

function describeBasis({ basis, unattributedMinutes, usage }: AllocationFigure, history: HistoryState): string[] {
  const left = [
    basis.notStartedTasks > 0 && `${countOf(basis.notStartedTasks, 'task')} ${basis.notStartedTasks === 1 ? 'has' : 'have'} not started`,
    basis.unassignedTasks > 0 && `${countOf(basis.unassignedTasks, 'task')} ${basis.unassignedTasks === 1 ? 'has' : 'have'} no contributor`,
  ].filter(Boolean).join(' and ');
  const shared = [
    basis.sharedByLoggedTime > 0 && `${countOf(basis.sharedByLoggedTime, 'shared task')} ${basis.sharedByLoggedTime === 1 ? 'was' : 'were'} divided by logged time`,
    basis.sharedEqually > 0 && `${countOf(basis.sharedEqually, 'shared task')} ${basis.sharedEqually === 1 ? 'was' : 'were'} divided equally`,
  ].filter(Boolean).join(' and ');
  return [
    'Each started task counts by its size and complexity. The lead gets the full amount. When others helped, it is divided by logged time, or equally if someone logged none. Percentages are estimates of work done, not of quality or cost.',
    `${countOf(basis.countedTasks, 'task')} ${basis.countedTasks === 1 ? 'counts' : 'count'} here.${shared ? ` ${shared}.` : ''}${left ? ` ${left}, so nobody gets credit for ${basis.notStartedTasks + basis.unassignedTasks === 1 ? 'it' : 'them'}.` : ''}${
      unattributedMinutes > 0 ? ` ${formatMinutes(unattributedMinutes)} was logged on shared tasks without saying by whom, and is in nobody’s row.` : ''}`,
    `Tokens are the amount of text an agent read and wrote, as its app reported it. This is not a bill. ${describeTokenCoverage(usage, history)}`,
  ];
}

export function describeAllocation(allocation: AllocationFigure, history: HistoryState): AllocationReport {
  const rows = allocation.contributors.map(row => describeRow(row, history));
  // Agents first, as one block, so the total for all agents can follow them.
  const agentRows = rows.filter(row => row.kind === 'agentic');
  const personRows = rows.filter(row => row.kind === 'human');
  const tokens = agentRows.length === 0 && allocation.usage.sessions === 0 ? '–' : formatTokens(allocation.usage, history);
  const agents = describeSide(allocation.agents, agentRows, countOf(allocation.agents.count, 'agent'), tokens);
  const people = describeSide(allocation.people, personRows, countPeople(allocation.people.count));
  const sides = [agents, people].filter(side => side.count > 0);
  return {
    rows: [...agentRows, ...personRows],
    agents,
    people,
    tokens,
    hasShares: allocation.agents.sharePercent !== null,
    crew: sides.map(side => side.label).join(' · ') || 'No one yet',
    crewNames: sides.map(side => `${side.label}: ${side.names.join(', ')}.`).join(' ') || 'No one yet.',
    basis: describeBasis(allocation, history),
  };
}
