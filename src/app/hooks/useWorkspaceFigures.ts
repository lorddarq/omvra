import { useEffect, useMemo, useRef, useState } from 'react';
import type { HistoryState } from '../domain/allocationReport.ts';
import { calculateFigures, type WorkHistory, type WorkspaceFigures } from '../domain/figures.ts';
import { readWorkHistory } from '../services/projectFigures.ts';
import type { Person, ProjectMilestone, StatusColumn, Task, TimelineSwimlane } from '../types.ts';
import { useLocalToday } from './useLocalToday.ts';

const NO_HISTORY: WorkHistory = { sessions: [], attempts: [] };
/** Agents change tasks in bursts. */
const REREAD_DELAY = 800;

/** The project, milestone and contributor figures, with the agent history behind them. */
export function useWorkspaceFigures({ tasks, projects, milestones, people, statusColumns, revision }: {
  tasks: Task[];
  projects: TimelineSwimlane[];
  milestones: ProjectMilestone[];
  people: Person[];
  statusColumns: StatusColumn[];
  /** Reads the history again when it changes, such as when a session ends. */
  revision?: string;
}): { figures: WorkspaceFigures; history: HistoryState; work: WorkHistory; today: Date; retry: () => void } {
  const today = useLocalToday();
  const [state, setState] = useState<{ status: HistoryState; history: WorkHistory }>({ status: 'loading', history: NO_HISTORY });
  const [attempt, setAttempt] = useState(0);
  const hasRead = useRef(false);

  useEffect(() => {
    let isCurrent = true;
    const timer = setTimeout(async () => {
      const result = await readWorkHistory();
      if (!isCurrent) return;
      hasRead.current = true;
      // What was read before stays, so a short failure does not empty the page.
      setState(previous => (result.ok === true ? { status: 'ready', history: result.history } : previous.status === 'ready' ? previous : { status: 'failed', history: NO_HISTORY }));
    }, hasRead.current ? REREAD_DELAY : 0);
    return () => { isCurrent = false; clearTimeout(timer); };
  }, [attempt, revision, tasks]);

  const figures = useMemo(
    () => calculateFigures({ tasks, projects, milestones, people, statusColumns, history: state.history, today }),
    [milestones, people, projects, state.history, statusColumns, tasks, today],
  );
  return {
    figures,
    history: state.status,
    work: state.history,
    today,
    retry: () => { hasRead.current = false; setState({ status: 'loading', history: NO_HISTORY }); setAttempt(value => value + 1); },
  };
}
