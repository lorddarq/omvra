import { useEffect, useRef } from 'react';
import { getAgentWorkKeys, getTaskWorkKeys, isSessionWorking, takeAgentChangedTasks } from '../domain/agentWorkKeys';
import { useUiLayoutStore } from '../store/uiLayoutStore';
import type { ProjectMilestone, Task } from '../types';
import { useAgentSessionSupervisor } from './AgentSessionSupervisor';
import { playAgentPulse, prepareAgentPulse, stopAgentPulse } from './effects/agentPulse';

/** Between two pulses while work goes on. */
const INTERVAL = 10_000;
/** Opening another view shows a pulse sooner, but never right after the last one. */
const SHORTEST_GAP = 4_000;
/** Lets a view that just opened settle first. */
const VIEW_DELAY = 1200;
/** When nothing that is being worked on can be seen. */
const RETRY = 5_000;
/** An agent that only stopped this long, for an answer say, did not start again. */
const SHORT_PAUSE = 10_000;
/** What just started is lit at once. If something covers it, this is how often and how long to look again. */
const START_RETRY = 500;
const START_WINDOW = 10_000;

/** What the open view shows of these keys. */
function findHosts(keys: Set<string>): Map<string, HTMLElement[]> {
  const hosts = new Map<string, HTMLElement[]>();
  document.querySelectorAll<HTMLElement>('[data-agent-work]').forEach(host => {
    const key = host.dataset.agentWork!;
    if (keys.has(key)) hosts.set(key, [...(hosts.get(key) ?? []), host]);
  });
  return hosts;
}

/** Plays over the first item that can be seen. */
function playFirst(keys: string[], hosts: Map<string, HTMLElement[]>): string | undefined {
  return keys.find(key => {
    const items = hosts.get(key) ?? [];
    // A milestone is one thing in two parts: its name on the left and its row of dates.
    return key.startsWith('milestone:') ? playAgentPulse(items) : items.some(item => playAgentPulse([item]));
  });
}

/**
 * Lights up what an agent starts to work on, in whichever view is open, and one such thing now and then
 * while the work goes on. There is one timer for the whole app, and none while no agent is working.
 * An agent in another app only shows by what it changes over MCP, so each change lights up once.
 */
export function AgentWorkPulse({ tasks, milestones }: { tasks: Task[]; milestones: ProjectMilestone[] }) {
  const { sessions } = useAgentSessionSupervisor();
  const { currentView } = useUiLayoutStore();
  const working = sessions.filter(isSessionWorking);
  const keyList = getAgentWorkKeys(working, milestones).join('\n');
  const workingIds = working.map(({ binding }) => binding.id).sort().join('\n');
  const latest = useRef({ working, milestones });
  latest.current = { working, milestones };
  const playedAt = useRef(-INTERVAL);
  const lastKey = useRef('');
  /** When each running session was last seen to be running, so a short pause does not count as a new start. */
  const seenAt = useRef(new Map<string, number>());
  const running = useRef<string[]>([]);
  const started = useRef({ keys: new Set<string>(), until: 0 });

  useEffect(() => {
    const now = performance.now();
    running.current.forEach(id => seenAt.current.set(id, now));
    const fresh = latest.current.working.filter(({ binding }) => now - (seenAt.current.get(binding.id) ?? -Infinity) > SHORT_PAUSE);
    running.current = workingIds ? workingIds.split('\n') : [];
    running.current.forEach(id => seenAt.current.set(id, now));
    if (fresh.length > 0) started.current = { keys: new Set(getAgentWorkKeys(fresh, latest.current.milestones)), until: now + START_WINDOW };
  }, [workingIds]);

  useEffect(() => {
    const idle = window.requestIdleCallback(() => prepareAgentPulse());
    return () => window.cancelIdleCallback(idle);
  }, []);

  const since = useRef(new Date().toISOString());
  const changes = useRef({ seen: new Map<string, string>(), keys: [] as string[], timer: 0 });

  useEffect(() => {
    const pending = changes.current;
    const changed = takeAgentChangedTasks(tasks, pending.seen, since.current);
    // A task with a running session has its own rhythm.
    const inSession = new Set(latest.current.working.map(({ task }) => task?.id));
    const keys = changed.filter(({ id }) => !inSession.has(id)).flatMap(task => getTaskWorkKeys(task, latest.current.milestones));
    if (keys.length === 0 || document.hidden) return;
    pending.keys = [...keys, ...pending.keys];
    if (pending.timer) return;
    // Changes that come close together share one pulse, over the newest that can be seen.
    pending.timer = window.setTimeout(() => {
      const wanted = [...new Set(pending.keys)];
      pending.keys = [];
      pending.timer = 0;
      if (playFirst(wanted, findHosts(new Set(wanted)))) playedAt.current = performance.now();
    }, Math.max(0, playedAt.current + SHORTEST_GAP - performance.now()));
  }, [tasks]);

  useEffect(() => () => { window.clearTimeout(changes.current.timer); changes.current.timer = 0; }, []);

  // Also when the pulse is turned off in Preferences.
  useEffect(() => stopAgentPulse, [currentView]);

  useEffect(() => {
    if (!keyList) return undefined;
    const allKeys = new Set(keyList.split('\n'));
    let timer = 0;
    const plan = (delay: number) => { window.clearTimeout(timer); timer = window.setTimeout(pulse, delay); };
    const hasStarted = () => performance.now() < started.current.until;
    const pulse = () => {
      // Starts again when the window is back.
      if (document.hidden) return;
      const isStart = hasStarted();
      // A change in another app may have just lit up.
      const wait = playedAt.current + SHORTEST_GAP - performance.now();
      if (!isStart && wait > 0) return plan(wait);
      const hosts = findHosts(isStart ? started.current.keys : allKeys);
      // What just started: a task before the project it is in. Later they take turns, so each gets its moment.
      const keys = [...hosts.keys()].sort();
      const next = keys.findIndex(key => key > lastKey.current);
      const inTurn = isStart ? keys.reverse() : next < 0 ? keys : [...keys.slice(next), ...keys.slice(0, next)];
      const played = playFirst(inTurn, hosts);
      if (played === undefined) return plan(isStart ? START_RETRY : RETRY);
      started.current.until = 0;
      lastKey.current = played;
      playedAt.current = performance.now();
      plan(INTERVAL);
    };
    const start = () => {
      if (document.hidden) return;
      plan(hasStarted() ? 0 : Math.max(VIEW_DELAY, playedAt.current + SHORTEST_GAP - performance.now()));
    };
    start();
    document.addEventListener('visibilitychange', start);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', start);
    };
  }, [currentView, keyList, workingIds]);

  return null;
}
