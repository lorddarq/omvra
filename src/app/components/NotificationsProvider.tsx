import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { WorkHistory } from '../domain/figures';
import { buildNotifications, countNeedsYou, type NotificationItem } from '../domain/notifications';
import { useGoals } from '../hooks/useGoals';
import { readWorkHistory } from '../services/projectFigures';
import type { Person, StatusColumn, Task, TimelineSwimlane } from '../types';
import { useAgentSessionSupervisor, type SessionDockItem } from './AgentSessionSupervisor';

export type AppNotification = NotificationItem<SessionDockItem>;
export interface NotificationsValue { items: AppNotification[]; needsYou: number; now: Date }

/** Exported for What's new, which shows the view with made-up work. */
export const NotificationsContext = createContext<NotificationsValue>({ items: [], needsYou: 0, now: new Date() });

export const useNotifications = () => useContext(NotificationsContext);

/** One list for the view and for the count in the sidebar, so they always agree. */
export function NotificationsProvider({ children, tasks, people, projects, statusColumns }: { children: ReactNode; tasks: Task[]; people: Person[]; projects: TimelineSwimlane[]; statusColumns: StatusColumn[] }) {
  const { sessions } = useAgentSessionSupervisor();
  const sessionIds = sessions.map(({ binding }) => binding.id).sort().join();
  const goals = useGoals(sessionIds);
  const [attempts, setAttempts] = useState<WorkHistory['attempts']>([]);
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => {
    if (!sessionIds) return;
    let isCurrent = true;
    // Says which agent ran a session. Without it, whoever leads the task is named.
    void readWorkHistory().then(result => { if (isCurrent && result.ok) setAttempts(result.history.attempts); });
    return () => { isCurrent = false; };
  }, [sessionIds]);
  const value = useMemo(() => {
    const items = buildNotifications({ people, tasks, projects, statusColumns, sessions, goals, attempts, now });
    return { items, needsYou: countNeedsYou(items), now };
  }, [attempts, goals, now, people, projects, sessions, statusColumns, tasks]);
  return <NotificationsContext.Provider value={value}>{children}</NotificationsContext.Provider>;
}
