import { useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { useLocalToday } from '../../hooks/useLocalToday';
import type { TerminalRow, TerminalStep } from '../../utils/agentRuntimeDelivery.ts';
import { describeFolder, folderLabel } from '../../utils/dataFolder';
import { projectReportSetup } from '../../utils/projectPdfExport';
import { describeSession, type SessionStateId } from '../../utils/sessionView.ts';
import { countNeedsYou } from '../../domain/notifications.ts';
import { AgentSessionSupervisorContext, type AgentSessionSupervisorContextValue } from '../AgentSessionSupervisor';
import { AppSidebar } from '../AppSidebar';
import { ReportPreview } from '../dialogs/ReportDialog';
import { FolderStateIcon } from '../FolderStateIcon';
import { NotificationsContext } from '../NotificationsProvider';
import { FolderIcon } from '../icons/FolderIcon';
import { Column, route, type SceneProps } from '../onboarding/OnboardingScenes';
import { appear, prog, StoryCursor, StoryPulse, StoryTrace, typed, useStoryClock } from '../onboarding/story';
import type { RuntimePermissionRequest } from '../RuntimePermissionCard';
import { SessionBar } from '../session/SessionBar';
import { SessionTerminal } from '../session/SessionTerminal';
import { TerminalRequest } from '../session/TerminalRequest';
import { TaskCard } from '../TaskCard';
import { TaskSessionComposer } from '../TaskSessionComposer';
import { CalendarView } from '../views/CalendarView';
import { NotificationsView } from '../views/NotificationsView';
import { ProjectPage } from '../views/ProjectsView';
import { buildSampleNotifications, buildSampleWorkspace, PLANNER, SAMPLE_PEOPLE, SAMPLE_PROJECTS } from './sampleWorkspace';
import './whats-new-scenes.css';

const noop = () => {};
const TASK = { title: 'Prepare launch brief', notes: 'Outline positioning, pricing and the open launch risks.', project: 'Product launch', priority: 'moderate' as const };

/** Live components, for looking at only: no focus, no clicks, and nothing for a screen reader. */
function Stage({ children }: { children: ReactNode }) {
  return <div className="omvra-scene-stage" aria-hidden="true" inert>{children}</div>;
}

/** A whole view at its real size, drawn smaller. */
function Frame({ width, height, scale, style, children }: { width: number; height: number; scale: number; style?: CSSProperties; children: ReactNode }) {
  return <div className="omvra-scene-surface omvra-whats-new-frame" style={{ width, height, transform: `scale(${scale})`, ...style }}>{children}</div>;
}

const useSample = () => {
  const today = useLocalToday();
  return useMemo(() => buildSampleWorkspace(today), [today]);
};

/* ───────────── 1 · The sidebar opens the new Calendar, with the same tasks on their dates ───────────── */

export function CalendarScene({ playKey, freezeAt }: SceneProps) {
  const t = useStoryClock(playKey, 3600, freezeAt);
  const { tasks, statusColumns } = useSample();
  const view = t >= 1300 ? 'calendar' : 'kanban';
  const sidebar = useMemo(() => <AppSidebar currentView={view} onViewChange={noop} collapsed={false} onCollapsedChange={noop} onOpenPreferences={noop} />, [view]);
  const calendar = useMemo(() => (
    <CalendarView tasks={tasks} projects={SAMPLE_PROJECTS} people={SAMPLE_PEOPLE} statusColumns={statusColumns} showCompleted initialState={{ mode: 'week', date: '' }} onStateChange={noop} onTaskClick={noop} onAddTask={noop} />
  ), [statusColumns, tasks]);
  const board = useMemo(() => (
    <div className="omvra-whats-new-board">
      {(['open', 'in-progress'] as const).map((status, index) => (
        <Column key={status} status={status} count={tasks.filter(task => task.status === status).length} style={{ left: 12 + index * 330, top: 12, width: 318, height: 446 }}>
          {tasks.filter(task => task.status === status).slice(0, 2).map(task => <TaskCard key={task.id} title={task.title} notes="Short notes for context." project="Product launch" priority={task.priority ?? 'normal'} />)}
        </Column>
      ))}
    </div>
  ), [tasks]);
  const shown = prog(t, 1300, 1750, 'out');
  return (
    <Stage>
      <Frame width={943} height={471} scale={0.7} style={{ display: 'flex' }}>
        {sidebar}
        <div className="omvra-whats-new-main">
          {shown < 1 && <div className="absolute inset-0" style={{ opacity: 1 - shown }}>{board}</div>}
          <div className="absolute inset-0 flex" style={{ opacity: shown, transform: `translateY(${(1 - shown) * 8}px)` }}>{calendar}</div>
        </div>
      </Frame>
      <StoryCursor t={t} keys={[[300, 330, 230], [1200, 62, 80, true], [1500, 62, 80]]} />
    </Stage>
  );
}

/* ───────────── 2 · A project page becomes a report to share ───────────── */

export function ProjectReportScene({ playKey, freezeAt }: SceneProps) {
  const t = useStoryClock(playKey, 4200, freezeAt);
  const { projectReport } = useSample();
  const html = useMemo(() => projectReportSetup(projectReport).buildHtml({ covers: 'all', include: ['summary', 'milestones', 'open'], names: true }), [projectReport]);
  const page = useMemo(() => (
    <div className="people-view">
      <ProjectPage
        report={projectReport} history="ready" tab="allocation" headingRef={{ current: null }}
        onTabChange={noop} onRetry={noop} onAddMilestone={noop} onMilestoneClick={noop} onTaskClick={noop} onOpenAgentSettings={noop} onEdit={noop} onAddTask={noop} onDelete={noop}
      />
    </div>
  ), [projectReport]);
  const preview = useMemo(() => <ReportPreview html={html} />, [html]);
  const out = prog(t, 2000, 2700, 'out');
  return (
    <Stage>
      <Frame width={825} height={412} scale={0.8}>{page}</Frame>
      <div className="omvra-whats-new-report" style={{ opacity: Math.min(1, out * 2), transform: `translateY(${(1 - out) * 60}px) rotate(${2 * out}deg)` }}>{preview}</div>
      <StoryCursor t={t} keys={[[500, 300, 240], [1700, 474, 25, true], [2000, 474, 25]]} />
    </Stage>
  );
}

/* ───────────── 3 · A live session: watch, answer, steer ───────────── */

const row = (id: string, content: Omit<Extract<TerminalRow, { kind: 'action' }>, 'id' | 'version' | 'kind'> | { text: string; prompt?: boolean }): TerminalRow => (
  'text' in content ? { id, version: 1, kind: content.prompt ? 'prompt' : 'text', text: content.text } : { id, version: 1, kind: 'action', ...content });
const REQUEST: RuntimePermissionRequest = {
  bindingId: 'sample', requestId: 1, method: 'session/request_permission', responseKind: 'acp-permission', serverName: 'claude', mode: 'default', message: 'Save Launch brief.docx', fields: [],
  options: [{ optionId: 'allow', name: 'Allow once', kind: 'allow_once' }, { optionId: 'reject', name: 'Deny', kind: 'reject_once' }],
};
const NOTE = 'Keep the pricing part short';

export function LiveSessionScene({ playKey, freezeAt }: SceneProps) {
  const t = useStoryClock(playKey, 6000, freezeAt);
  const [since] = useState(() => new Date(Date.now() - 134_000).toISOString());
  const asked = t >= 1200, allowed = t >= 2600, sent = t >= 4600;
  const state: SessionStateId = asked && !allowed ? 'needs-you' : 'working';
  const content = useMemo(() => {
    const steps: TerminalStep[] = [
      { text: 'Collect the open decisions', state: 'done' },
      { text: 'Write the brief', state: allowed ? 'done' : 'active' },
      { text: 'Check it against the launch dates', state: allowed ? 'active' : 'waiting' },
    ];
    const rows = [
      row('read', { text: 'I found three open decisions. Writing the brief now.' }),
      ...(allowed ? [row('save', { verb: 'Saved', target: 'Launch brief.docx', state: 'done' })] : []),
      ...(sent ? [row('note', { text: NOTE, prompt: true })] : []),
    ];
    const text = describeSession(state, { agent: PLANNER.name, provider: 'Claude', steps, canResume: true, needsInput: false, setup: '', taskStatus: 'in-progress' });
    return { steps, rows, text };
  }, [allowed, sent, state]);
  const draft = sent ? '' : typed(NOTE, t, 3400, 4400);
  const requests = useRef([REQUEST]);
  return (
    <Stage>
      <div className="omvra-scene-surface omvra-whats-new-session">
        <SessionBar state={state} title={content.text.title} detail={content.text.detail} steps={content.steps} />
        <SessionTerminal
          state={state} provider="claude" agent={PLANNER.name} about={TASK.title} rows={content.rows} steps={[]} since={since} canStop={false}
          request={state === 'needs-you' ? <TerminalRequest agent={PLANNER.name} requests={requests.current} busy={false} getValue={() => ''} isMissing={() => false} onValueChange={noop} onRespond={noop} /> : undefined}
        >
          <TaskSessionComposer value={draft} running busy={false} disabled={state === 'needs-you'} canSubmit={Boolean(draft)} placeholder={content.text.placeholder} onChange={noop} onSubmit={noop} />
        </SessionTerminal>
      </div>
      <StoryCursor t={t} keys={[[1500, 480, 300], [2400, 160, 209, true], [2700, 160, 209]]} />
    </Stage>
  );
}

/* ───────────── 4 · Finished work is accepted, and the next item opens ───────────── */

const NO_SESSIONS: AgentSessionSupervisorContextValue = { requestTask: noop, sessionDock: { state: 'none' }, sessions: [], sessionsStatus: 'ready', openSession: noop, openSessionInPlace: noop, closeInPlace: noop, setInPlaceHost: noop };

export function NotificationsScene({ playKey, freezeAt }: SceneProps) {
  const t = useStoryClock(playKey, 4000, freezeAt);
  const { statusColumns } = useSample();
  const [now] = useState(() => new Date());
  const accepted = t >= 2000;
  const value = useMemo(() => {
    const items = buildSampleNotifications(now, accepted);
    return { items, needsYou: countNeedsYou(items), now };
  }, [accepted, now]);
  const view = useMemo(() => (
    <AgentSessionSupervisorContext.Provider value={NO_SESSIONS}>
      <NotificationsContext.Provider value={value}>
        <AppSidebar currentView="notifications" needsYou={value.needsYou} onViewChange={noop} collapsed onCollapsedChange={noop} onOpenPreferences={noop} />
        <NotificationsView projects={SAMPLE_PROJECTS} milestones={[]} statusColumns={statusColumns} onOpenTask={noop} onMoveTask={noop} onAddComment={noop} />
      </NotificationsContext.Provider>
    </AgentSessionSupervisorContext.Provider>
  ), [statusColumns, value]);
  return (
    <Stage>
      <Frame width={1100} height={550} scale={0.6} style={{ display: 'flex' }}>{view}</Frame>
      <StoryCursor t={t} keys={[[500, 330, 200], [1700, 455, 304, true], [2000, 455, 304]]} />
    </Stage>
  );
}

/* ───────────── 5 · One workspace on two computers ───────────── */

const FOLDER = '/Users/you/Library/Mobile Documents/com~apple~CloudDocs/Omvra';

function Computer({ name, left, state, savedAt, children }: { name: string; left: number; state: 'saving' | 'uploaded' | 'waiting'; savedAt: string; children: ReactNode }) {
  // The words come from the same place as the app's own notices.
  const folder = describeFolder({ enabled: true, state: 'linked', message: '', path: FOLDER, sync: { state, safeToSwitch: state === 'uploaded', lastSavedAt: savedAt, choices: 0 } })!;
  return (
    <div className="omvra-scene-surface omvra-scene-window absolute" style={{ left, top: 0, width: 264, height: 330 }}>
      <div className="omvra-scene-titlebar"><span /><span /><span /><b>{name}</b></div>
      {children}
      <div className="omvra-whats-new-status"><FolderStateIcon tone={folder.tone} />{folder.short}</div>
    </div>
  );
}

export function TwoComputersScene({ playKey, freezeAt }: SceneProps) {
  const t = useStoryClock(playKey, 4600, freezeAt);
  const [savedAt] = useState(() => new Date().toISOString());
  const uploaded = t >= 2000, arrived = t >= 3400;
  const card = (className = '', style?: CSSProperties) => <div className={`omvra-scene-focus rounded-xl ${className}`} style={style}><TaskCard {...TASK} orchestratorName={PLANNER.name} /></div>;
  const up = route(264, 150, 292, 150), down = route(368, 150, 396, 150);
  return (
    <Stage>
      <svg className="omvra-scene-traces" viewBox="0 0 660 330"><StoryTrace t={t} d={up} onAt={1400} /><StoryTrace t={t} d={down} onAt={2700} /></svg>
      <Computer name="At the studio" left={0} state={uploaded ? 'uploaded' : 'saving'} savedAt={savedAt}>
        <Column status="in-progress" count={1} style={{ left: 8, top: 38, width: 246, height: 250 }}>{card('', appear(t, 300))}</Column>
      </Computer>
      <div className="omvra-whats-new-folder"><FolderIcon className="size-6" /><span>{folderLabel(FOLDER).split(' / ')[0]}</span></div>
      <Computer name="At home" left={396} state={arrived ? 'uploaded' : 'waiting'} savedAt={savedAt}>
        <Column status="in-progress" count={arrived ? 1 : 0} style={{ left: 8, top: 38, width: 246, height: 250 }}>{card('', appear(t, 3400))}</Column>
      </Computer>
      <StoryPulse t={t} d={up} a={1400} b={2000} />
      <StoryPulse t={t} d={down} a={2700} b={3300} />
    </Stage>
  );
}
