import type { ProjectMilestone, Task } from '../types.ts';
import { agentRuntimeTurnState, isAgentRuntimeTurnInFlight } from '../utils/agentRuntimeActivity.ts';
import { getTaskProjectIds, getTasksForMilestone } from './roadmap.ts';

interface Session {
  binding: NonNullable<Parameters<typeof isAgentRuntimeTurnInFlight>[0]> & { id: string };
  task?: Task;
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

/**
 * What agents are working on right now. Views put the same keys on their items as `data-agent-work`.
 * A milestone or a project counts as soon as one of its tasks does.
 */
export function getAgentWorkKeys(sessions: Session[], milestones: ProjectMilestone[]): string[] {
  const working = sessions.filter(isSessionWorking);
  if (working.length === 0) return [];
  const keys = new Set<string>();
  for (const { binding, task } of working) {
    // The Agents view puts this on the agent that runs the session.
    keys.add(`session:${binding.id}`);
    if (task) getTaskWorkKeys(task, milestones).forEach(key => keys.add(key));
  }
  return [...keys].sort();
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
