import { useEffect, useRef } from 'react';
import { playAgentPulse, stopAgentPulse } from '../components/effects/agentPulse';
import { useWorkspaceSelector } from '../store/workspaceStore';
import type { Task } from '../types';

/** Agents often save several things in a row. Those share a pulse, or get one more at the end. */
const SHORTEST_GAP = 4_000;

/**
 * Lights up an open task when an agent changes it. Returns the ref for the element to light up.
 * Only writes by agents move `mcpUpdatedAt`, so a person's own edits never set it off.
 */
export function useAgentChangePulse(task: Task | null | undefined, isOpen: boolean) {
  const host = useRef<HTMLDivElement>(null);
  const isEnabled = useWorkspaceSelector(state => state.preferences.agentWorkPulseEnabled);
  const taskId = isOpen ? task?.id : undefined;
  const changedAt = task?.mcpUpdatedAt ?? '';
  const seen = useRef({ taskId, changedAt });
  const playedAt = useRef(-SHORTEST_GAP);

  useEffect(() => {
    const isNewer = taskId !== undefined && taskId === seen.current.taskId && changedAt > seen.current.changedAt;
    seen.current = { taskId, changedAt };
    if (!isNewer || !isEnabled || document.hidden) return undefined;
    const timer = window.setTimeout(() => {
      if (host.current && playAgentPulse([host.current])) playedAt.current = performance.now();
    }, Math.max(0, playedAt.current + SHORTEST_GAP - performance.now()));
    return () => window.clearTimeout(timer);
  }, [taskId, changedAt, isEnabled]);

  // Closing with Escape has no click that would end it.
  useEffect(() => (taskId ? stopAgentPulse : undefined), [taskId]);

  return host;
}
