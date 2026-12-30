import type { ProjectMilestone, Task } from '../types.ts';
import { agentRuntimeTurnState, isAgentRuntimeTurnInFlight } from '../utils/agentRuntimeActivity.ts';
import { detectAgentProvenance, getAgentProvenanceBrand, type AgentProvenanceId } from '../utils/agentProvenance.ts';
import { getTaskProjectIds, getTasksForMilestone } from './roadmap.ts';

interface Session {
  binding: NonNullable<Parameters<typeof isAgentRuntimeTurnInFlight>[0]> & { id: string };
  task?: Task;
  profile?: { name: string; integrationMode: string };
}

/** An agent that waits for an answer is not working. The Agents view says the same. */
export function isSessionWorking({ binding }: Session): boolean {
  return isAgentRuntimeTurnInFlight(binding) && agentRuntimeTurnState(binding) !== 'waiting-input';
}

/** A task, and the projects and milestones it belongs to. */
export function getTaskWorkKeys(task: Task, milestones: ProjectMilestone[]): string[] {
  return [
    `task:${task.id}`,
    ...getTaskProjectIds(task).map(id => `project:${id}`),
    ...milestones.filter(milestone => getTasksForMilestone(milestone, [task]).length > 0).map(({ id }) => `milestone:${id}`),
  ];
}

/** Each has its own color. */
export type WaveAgent = 'claude' | 'openai' | 'opencode' | 'unknown';

export interface AgentWork {
  agent: WaveAgent;
  /** As people know it. */
  name: string;
}

const WAVE_AGENTS: Partial<Record<AgentProvenanceId, WaveAgent>> = { claude: 'claude', codex: 'openai', openai: 'openai', opencode: 'opencode' };

/** Finds out which agent it is from what is known about it, the surest first. */
export function describeAgent(name: string | undefined, ...clues: Array<string | undefined>): AgentWork {
  const found = [...clues, name].map(clue => detectAgentProvenance(clue)).find(id => id !== 'unknown') ?? 'unknown';
  return { agent: WAVE_AGENTS[found] ?? 'unknown', name: found === 'unknown' ? name || 'Agent' : getAgentProvenanceBrand(found).label };
}

/**
 * What agents are working on right now, and which agent it is. Views ask for the same keys.
 * A milestone or a project counts as soon as one of its tasks does. With several agents the newest session gives the color.
 */
export function getAgentWork(sessions: Session[], milestones: ProjectMilestone[]): Map<string, AgentWork> {
  const work = new Map<string, AgentWork>();
  for (const session of sessions.filter(isSessionWorking)) {
    const { binding, task, profile } = session;
    // The Agents view puts this on the agent that runs the session.
    const keys = [`session:${binding.id}`, ...(task ? getTaskWorkKeys(task, milestones) : [])];
    const agent = describeAgent(profile?.name, profile?.integrationMode);
    keys.forEach(key => { if (!work.has(key)) work.set(key, agent); });
  }
  return work;
}

/** Calls over MCP carry no name in the task, so the app that called around the time of the change made it. */
const SAME_CALL = 5_000;

export function describeChange(task: Task, apps: Array<{ name: string; lastUsedAt: string }>): AgentWork {
  const changedAt = Date.parse(task.mcpUpdatedAt ?? '');
  const distance = ({ lastUsedAt }: { lastUsedAt: string }) => Math.abs(Date.parse(lastUsedAt) - changedAt);
  const app = apps.filter(item => distance(item) <= SAME_CALL).sort((first, second) => distance(first) - distance(second))[0];
  return describeAgent(app?.name, task.mcpLastActor);
}

/** Omvra writes under this name itself, when a session starts for example. */
const OMVRA_ACTOR = 'agent-runtime';

/**
 * The tasks an agent changed since the last look, newest first. `seen` holds the time of each task's last change
 * and is brought up to date. A task that was not there before counts only if it changed after `since`, so opening
 * a workspace is not a change. Only writes by agents move `mcpUpdatedAt`.
 */
export function takeAgentChangedTasks(tasks: Task[], seen: Map<string, string>, since: string): Task[] {
  const changed = tasks.filter(({ id, mcpUpdatedAt = '', mcpLastActor }) => {
    const isNewer = mcpUpdatedAt > (seen.get(id) ?? since);
    seen.set(id, mcpUpdatedAt);
    return isNewer && mcpLastActor !== OMVRA_ACTOR;
  });
  return changed.sort((first, second) => second.mcpUpdatedAt!.localeCompare(first.mcpUpdatedAt!));
}
