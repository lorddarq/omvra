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
    if (!task) continue;
    keys.add(`task:${task.id}`);
    getTaskProjectIds(task).forEach(id => keys.add(`project:${id}`));
    milestones.filter(milestone => getTasksForMilestone(milestone, [task]).length > 0).forEach(({ id }) => keys.add(`milestone:${id}`));
  }
  return [...keys].sort();
}
