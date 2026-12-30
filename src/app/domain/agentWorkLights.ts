import type { AgentWork } from './agentWork.ts';

/** An agent that only stopped this long, for an answer say, did not start again. */
const SHORT_PAUSE = 10_000;
/** A change by an agent in another app stays lit this long. Nobody tells Omvra when that agent is done. */
const CHANGE_LASTS = 10_000;

export interface AgentWorkLight extends AgentWork {
  startedAt: number;
  /** A session that runs in Omvra, or a change that an agent in another app just made. */
  kind: 'session' | 'change';
}

/** Which tasks, projects, milestones and agents are lit, and since when. Every view reads from this one place. */
export function createAgentWorkLights(now: () => number = () => performance.now()) {
  const lights = new Map<string, AgentWorkLight>();
  const ended = new Map<string, { at: number; startedAt: number }>();
  const changeEnds = new Map<string, number>();
  const listeners = new Set<() => void>();
  let sessions = new Map<string, AgentWork>();
  let timer: ReturnType<typeof setTimeout> | undefined;
  /** While the window is hidden, a start waits: its two waves are there to be seen. */
  let isHidden = false;
  const waiting = new Set<string>();

  const set = (key: string, work: AgentWork, kind: AgentWorkLight['kind']) => {
    const light = lights.get(key);
    if (light?.agent === work.agent && light.name === work.name && light.kind === kind) return;
    const pause = ended.get(key);
    const isPause = pause !== undefined && now() - pause.at < SHORT_PAUSE;
    if (!light && !isPause && isHidden) waiting.add(key);
    lights.set(key, { agent: work.agent, name: work.name, kind, startedAt: light?.startedAt ?? (isPause ? pause.startedAt : now()) });
  };

  const update = () => {
    clearTimeout(timer);
    for (const [key, end] of changeEnds) if (end <= now()) changeEnds.delete(key);
    for (const [key, light] of lights) {
      if (sessions.has(key) || changeEnds.has(key)) continue;
      lights.delete(key);
      waiting.delete(key);
      if (light.kind === 'session') ended.set(key, { at: now(), startedAt: light.startedAt });
    }
    for (const [key, { at }] of ended) if (now() - at >= SHORT_PAUSE) ended.delete(key);
    if (changeEnds.size > 0) timer = setTimeout(update, Math.max(0, Math.min(...changeEnds.values()) - now()) + 1);
    listeners.forEach(listener => listener());
  };

  return {
    get: (key: string | undefined) => (key === undefined ? undefined : lights.get(key)),

    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },

    /** Everything that agents in Omvra work on now. */
    setSessions(next: Map<string, AgentWork>) {
      sessions = next;
      next.forEach((work, key) => set(key, work, 'session'));
      update();
    },

    /** Something an agent in another app just changed. More changes keep it lit. */
    addChange(keys: string[], work: AgentWork) {
      for (const key of keys) {
        if (sessions.has(key)) continue;
        set(key, work, 'change');
        changeEnds.set(key, now() + CHANGE_LASTS);
      }
      update();
    },

    setHidden(hidden: boolean) {
      isHidden = hidden;
      if (hidden || waiting.size === 0) return;
      for (const key of waiting) {
        const light = lights.get(key);
        if (light) lights.set(key, { ...light, startedAt: now() });
      }
      waiting.clear();
      update();
    },

    clear() {
      sessions = new Map();
      [lights, ended, changeEnds, waiting].forEach(items => items.clear());
      update();
    },
  };
}

export const agentWorkLights = createAgentWorkLights();
