import { useEffect, useMemo, useRef } from 'react';
import { describeChange, getAgentWork, getTaskWorkKeys, takeAgentChangedTasks } from '../domain/agentWork';
import { agentWorkLights } from '../domain/agentWorkLights';
import type { ProjectMilestone, Task } from '../types';
import { useAgentSessionSupervisor } from './AgentSessionSupervisor';
import { prepareAgentWave } from './effects/agentWave';

/**
 * Tells the views what agents work on, so they can light it up. Rendered once, and not at all when the light is
 * turned off in Preferences. An agent in another app only shows by what it changes over MCP.
 */
export function AgentWorkTracker({ tasks, milestones }: { tasks: Task[]; milestones: ProjectMilestone[] }) {
  const { sessions } = useAgentSessionSupervisor();
  const work = useMemo(() => getAgentWork(sessions, milestones), [sessions, milestones]);
  const workKey = JSON.stringify([...work]);
  const latest = useRef({ work, milestones });
  latest.current = { work, milestones };

  useEffect(() => agentWorkLights.setSessions(latest.current.work), [workKey]);

  const since = useRef(new Date().toISOString());
  const seen = useRef(new Map<string, string>());
  useEffect(() => {
    // A task with a running session is lit already.
    const changed = takeAgentChangedTasks(tasks, seen.current, since.current).filter(({ id }) => !latest.current.work.has(`task:${id}`));
    if (changed.length === 0) return;
    const light = (apps: McpConnectedApp[]) => changed.forEach(task => agentWorkLights.addChange(getTaskWorkKeys(task, latest.current.milestones), describeChange(task, apps)));
    const connections = window.electron?.mcp?.getConnections?.();
    if (connections) connections.then(result => light(result.ok ? result.data.apps : []), () => light([]));
    else light([]);
  }, [tasks]);

  useEffect(() => {
    const idle = window.requestIdleCallback(() => prepareAgentWave());
    const update = () => agentWorkLights.setHidden(document.hidden);
    update();
    document.addEventListener('visibilitychange', update);
    return () => {
      window.cancelIdleCallback(idle);
      document.removeEventListener('visibilitychange', update);
      agentWorkLights.clear();
    };
  }, []);

  return null;
}
