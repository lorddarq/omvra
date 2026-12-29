import { useMemo, useState } from 'react';
import { AgentSessionSupervisorContext, type AgentSessionSupervisorContextValue } from '../../../src/app/components/AgentSessionSupervisor';
import { AppSidebar } from '../../../src/app/components/AppSidebar';
import { NotificationsContext } from '../../../src/app/components/NotificationsProvider';
import { StoryCursor, useStoryClock } from '../../../src/app/components/onboarding/story';
import { NotificationsView } from '../../../src/app/components/views/NotificationsView';
import { swimlanes } from '../../../src/app/constants/swimlanes.ts';
import { buildNotifications, countNeedsYou } from '../../../src/app/domain/notifications.ts';
import { createDefaultAppPreferences, WorkspaceStoreContext, type WorkspaceStoreValue } from '../../../src/app/store/workspaceStore';
import { createWorkspaceSubscriptionStore } from '../../../src/app/store/workspaceSubscriptionStore.ts';
import type { Task } from '../../../src/app/types.ts';
import { resolveAgentTaskAttention } from '../../../src/app/utils/agentRuntimeActivity.ts';
import { noop, notesWith, type SceneProps, type SceneSpec } from './parts';
import { PEOPLE, PROJECTS, View } from './ViewScenes';

/* ───────────── Notifications: finished work is accepted, and the next item opens ───────────── */

const NO_SESSIONS: AgentSessionSupervisorContextValue = { requestTask: noop, sessionDock: { state: 'none' }, sessions: [], sessionsStatus: 'ready', openSession: noop, openSessionInPlace: noop, closeInPlace: noop, setInPlaceHost: noop };
// The view only reads how Markdown looks. The app's own store would save a workspace in the visitor's browser.
const STORE = createWorkspaceSubscriptionStore({ preferences: createDefaultAppPreferences(swimlanes) } as WorkspaceStoreValue);
const ACCEPT = 2000;

/** What the agent wrote when it handed the task in. */
const handover = (asked: string, did: string) => `${asked}\n\n<!-- MCP_COMPLETION_START -->\n### Agent Completion\n- ${did}\n<!-- MCP_COMPLETION_END -->`;

function buildItems(now: Date, accepted: boolean) {
  const ago = (minutes: number) => new Date(now.getTime() - minutes * 60_000).toISOString();
  const task = (id: string, title: string, status: string, assigneeId: string, extra: Partial<Task> = {}): Task => ({ id, title, status: status as Task['status'], assigneeId, projectIds: ['launch'], ...extra });
  const api = task('api', 'Build billing API', 'in-progress', 'planner');
  const tasks = [
    task('csv', 'Fix CSV export', accepted ? 'done' : 'under-review', 'planner', {
      mcpUpdatedAt: ago(4), completedAt: accepted ? ago(0) : undefined, timeSpentMinutes: 40,
      notes: handover(notesWith(3), 'Quoted fields keep their commas now. I added a test for it, and all 26 tests pass.'),
    }),
    task('docs', 'Update documentation', 'under-review', 'reviewer', {
      mcpUpdatedAt: ago(26), timeSpentMinutes: 55,
      notes: handover('Document the new export options.\n\n- [x] Refresh examples\n- [ ] Publish guide', 'The guide covers every export option, with new examples. It is ready to publish.'),
    }),
    api,
    task('plans', 'Define billing plans', 'done', 'reviewer', { completedAt: ago(26 * 60) }),
  ];
  const binding = { id: 'site', state: 'ready', updatedAt: ago(9), scope: { kind: 'task', taskId: 'api' }, turn: { id: 'turn', state: 'active' } };
  return buildNotifications({
    people: PEOPLE, tasks, projects: PROJECTS, statusColumns: swimlanes, goals: [], attempts: [], now,
    sessions: [{ binding, task: api, attention: resolveAgentTaskAttention({ binding, taskStatus: api.status }) }],
  });
}

function NotificationsScene({ playKey, freezeAt, narrow }: SceneProps) {
  const t = useStoryClock(playKey, 3600, freezeAt);
  const [now] = useState(() => new Date());
  const accepted = t >= ACCEPT;
  const value = useMemo(() => {
    const items = buildItems(now, accepted);
    return { items, needsYou: countNeedsYou(items), now };
  }, [accepted, now]);
  const view = useMemo(() => (
    <WorkspaceStoreContext.Provider value={STORE}><AgentSessionSupervisorContext.Provider value={NO_SESSIONS}>
      <NotificationsContext.Provider value={value}>
        {!narrow && <AppSidebar currentView="notifications" needsYou={value.needsYou} onViewChange={noop} collapsed onCollapsedChange={noop} onOpenPreferences={noop} />}
        <NotificationsView projects={PROJECTS} milestones={[]} statusColumns={swimlanes} onOpenTask={noop} onMoveTask={noop} onAddComment={noop} />
      </NotificationsContext.Provider>
    </AgentSessionSupervisorContext.Provider></WorkspaceStoreContext.Provider>
  ), [narrow, value]);
  return (
    <div className={`omvra-site-stage ${narrow ? 'omvra-site-phone' : ''}`}>
      <View width={narrow ? 340 : 1180} height={narrow ? 660 : 560} scale={narrow ? 1 : 1040 / 1180} style={{ display: 'flex' }}>{view}</View>
      <StoryCursor t={t} keys={narrow ? [[700, 170, 420], [1800, 292, 632, true], [2200, 292, 632]] : [[700, 520, 260], [1800, 742, 465, true], [2200, 742, 465]]} />
    </div>
  );
}
export const notifications: SceneSpec = { Scene: NotificationsScene, wide: [1040, 494], narrow: [340, 660], maxScale: 1.1 };
