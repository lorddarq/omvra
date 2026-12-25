import { ChevronRight } from 'lucide-react';
import { useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { ReportPreview } from '../../../src/app/components/dialogs/ReportDialog';
import { FolderStateIcon } from '../../../src/app/components/FolderStateIcon';
import { FolderIcon } from '../../../src/app/components/icons/FolderIcon';
import { ProviderIcon } from '../../../src/app/components/icons/ProviderIcons';
import { Column, route } from '../../../src/app/components/onboarding/OnboardingScenes';
import { appear, prog, StoryCursor, StoryPulse, StoryTrace, useStoryClock } from '../../../src/app/components/onboarding/story';
import { SessionStatusIcon } from '../../../src/app/components/statuses/SessionStatusIcon';
import { TaskCard } from '../../../src/app/components/TaskCard';
import { Badge } from '../../../src/app/components/ui/badge';
import { Button } from '../../../src/app/components/ui/button';
import { CalendarView } from '../../../src/app/components/views/CalendarView';
import { ProjectPage } from '../../../src/app/components/views/ProjectsView';
import { buildSampleWorkspace, SAMPLE_PEOPLE, SAMPLE_PROJECTS } from '../../../src/app/components/whatsNew/sampleWorkspace';
import { describeFolder, folderLabel } from '../../../src/app/utils/dataFolder';
import { startOfWeek, toLocalISODate } from '../../../src/app/utils/date.ts';
import { addCalendarDays } from '../../../src/app/utils/timeSurface.ts';
import { projectReportSetup } from '../../../src/app/utils/projectPdfExport';
import { AGENT, noop, taskWith, type SceneProps, type SceneSpec } from './parts';

// The sample's work, in the words of the rest of the page.
const PROJECTS = SAMPLE_PROJECTS.map(project => (project.id === 'launch' ? { ...project, name: 'Billing app' } : { ...project, name: 'Website' }));
const PEOPLE = SAMPLE_PEOPLE.map(person => (person.id === 'planner' ? { ...person, name: AGENT, role: 'Architect' } : person.id === 'reviewer' ? { ...person, name: 'Rupert', role: 'Writer' } : person));

const TITLES: Record<string, string> = { brief: 'Build billing API', faq: 'Update documentation', photos: 'Fix CSV export', email: 'Review release notes', feedback: 'Build billing settings', video: 'Record the demo', press: 'Define billing plans', home: 'Test both billing cycles' };
/** First and last day in the sample week, counted from Monday. */
const WEEK: Record<string, [number, number]> = { brief: [0, 3], faq: [1, 2], photos: [2, 2], email: [4, 4], feedback: [3, 6], video: [3, 3], press: [0, 0], home: [1, 1] };
const NAMES: Array<[string, string]> = [['Product launch', 'Billing app'], ['Launch Planner', AGENT], ['Brand Reviewer', 'Rupert'], ['Product planner', 'Architect'], ['Everything for the spring launch.', 'Monthly and annual billing.'], ...Object.entries({ 'Prepare launch brief': 'brief', 'Draft pricing FAQ': 'faq', 'Choose product photos': 'photos', 'Write launch email': 'email', 'Collect beta feedback': 'feedback', 'Record demo video': 'video', 'Update press kit': 'press' }).map(([from, id]): [string, string] => [from, TITLES[id]])];
function rename<T>(value: T): T {
  if (typeof value === 'string') return NAMES.reduce<string>((text, [from, to]) => text.replaceAll(from, to), value) as T;
  if (Array.isArray(value)) return value.map(rename) as T;
  if (value && Object.getPrototypeOf(value) === Object.prototype) return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, rename(item)])) as T;
  return value;
}

/** The sample week never falls on a weekend, so the work and today are always in view. */
function useSample() {
  return useMemo(() => {
    const today = new Date();
    if (today.getDay() === 6) today.setDate(today.getDate() - 1);
    if (today.getDay() === 0) today.setDate(today.getDate() - 2);
    const sample = buildSampleWorkspace(today);
    const monday = startOfWeek(today);
    const day = (offset: number) => toLocalISODate(addCalendarDays(monday, offset));
    return {
      ...sample,
      projectReport: rename(sample.projectReport),
      tasks: sample.tasks.map(task => ({ ...task, title: TITLES[task.id] ?? task.title, ...(WEEK[task.id] && { startDate: day(WEEK[task.id][0]), endDate: day(WEEK[task.id][1]) }) })),
    };
  }, []);
}

/** A whole view at its real size, cut off by the edge of its card. */
function View({ width, height, scale = 1, style, children }: { width: number; height: number; scale?: number; style?: CSSProperties; children: ReactNode }) {
  return <div className="omvra-scene-surface omvra-whats-new-frame omvra-site-lift" style={{ width, height, transform: `scale(${scale})`, ...style }}>{children}</div>;
}

/* ───────────── Agents: a session shows its last lines before you open it ───────────── */

const SESSIONS = [
  { group: 'Needs you', tone: 'warning', kind: 'permission-required', title: 'Fix CSV export', detail: 'Needs your permission', since: 'now' },
  { group: 'Recent', tone: undefined, kind: undefined, title: 'Build billing API', detail: 'Complete', since: '3h' },
  { group: 'Recent', tone: undefined, kind: undefined, title: 'Update documentation', detail: 'Complete', since: '1d' },
] as const;

function AgentsScene({ playKey, freezeAt, narrow }: SceneProps) {
  const t = useStoryClock(playKey, 3000, freezeAt);
  const hovered = t >= 900;
  const open = prog(t, 1100, 1400, 'out');
  const width = narrow ? 340 : 290;
  const left = narrow ? 0 : 318;
  return (
    <div className="omvra-site-stage">
      <div className="omvra-scene-surface omvra-site-lift absolute" style={{ left, top: 0, width, height: narrow ? 420 : 340 }}>
        <div className="flex items-center gap-3 border-b border-[var(--omvra-color-border-divider)] px-4 py-3">
          <span className="grid size-9 place-items-center rounded-full bg-black/[0.04]"><ProviderIcon provider="claude" className="size-5" /></span>
          <div className="min-w-0 flex-1"><p className="people-person-name">{AGENT}</p><p className="people-person-role">Architect</p></div>
          <span className="people-pill" data-tone="warning">Permission</span>
        </div>
        <div className="people-context agents-work" style={{ width: 'auto', border: 0, padding: 16 }}>
          <div className="agents-work-heading"><h2>Sessions <span>{SESSIONS.length}</span></h2></div>
          {(['Needs you', 'Recent'] as const).map(group => (
            <section key={group}>
              <h3>{group}</h3>
              <ul>
                {SESSIONS.filter(item => item.group === group).map(item => (
                  <li key={item.title}>
                    <div className="agents-work-row" data-peeked={(hovered && item.tone) ? true : undefined}>
                      <span className="agents-work-icon" data-tone={item.tone}><SessionStatusIcon attention={item.kind ? { kind: item.kind } as never : null} className="size-4" strokeWidth={1.5} /></span>
                      <span className="min-w-0 flex-1"><span className="people-person-name">{item.title}</span><span className="people-person-role">{item.detail}</span></span>
                      <time>{item.since}</time><ChevronRight className="size-4 shrink-0" strokeWidth={1.25} />
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </div>
      <div className="omvra-menu agents-peek absolute" style={{ left: narrow ? 14 : 0, top: 196, width: narrow ? 312 : 330, opacity: open, transform: `translateY(${(1 - open) * 8}px) scale(${0.97 + open * 0.03})` }}>
        <div className="flex items-center gap-2"><p className="min-w-0 flex-1 truncate text-[0.8125rem] font-medium leading-5">Fix CSV export</p><Badge variant="warning">Needs you</Badge></div>
        <div className="omvra-terminal omvra-terminal-peek">
          <div className="flex items-center gap-2"><span className="omvra-terminal-provider"><ProviderIcon provider="claude" className="size-3" /></span><p className="min-w-0 flex-1 truncate font-medium text-[var(--omvra-color-text-inverse)]">{AGENT} · Claude</p><span className="omvra-terminal-hint">now</span></div>
          <p className="omvra-terminal-warning">{AGENT} needs your permission</p><p>Run npm test</p>
        </div>
        <div className="flex items-center gap-2"><p className="min-w-0 flex-1 text-xs font-medium leading-[1.125rem] text-[var(--omvra-color-text-secondary)]">Space to peek · Enter to open</p><Button type="button" variant="tertiary">Open to answer</Button></div>
      </div>
      <StoryCursor t={t} keys={[[200, left + 120, 330], [900, left + 150, 152], [2200, left + 150, 152]]} />
    </div>
  );
}
export const agents: SceneSpec = { Scene: AgentsScene, wide: [608, 402], narrow: [340, 420], maxScale: 1.1 };

/* ───────────── Calendar: from the month to this week, with the same tasks ───────────── */

function CalendarScene({ playKey, freezeAt, narrow }: SceneProps) {
  const t = useStoryClock(playKey, 2600, freezeAt);
  const { tasks, statusColumns } = useSample();
  const view = (mode: 'week' | 'month') => (
    <CalendarView key={mode} tasks={tasks} projects={PROJECTS} people={PEOPLE} statusColumns={statusColumns} showCompleted initialState={{ mode, date: '' }} onStateChange={noop} onTaskClick={noop} onAddTask={noop} />
  );
  const week = useMemo(() => view('week'), [tasks]);
  const month = useMemo(() => view('month'), [tasks]);
  const shown = prog(t, 1200, 1650, 'out');
  const width = narrow ? 340 : 1040, height = narrow ? 420 : 400;
  return (
    <div className={`omvra-site-stage ${narrow ? 'omvra-site-phone' : ''}`}>
      <View width={width} height={height}>
        {shown < 1 && <div className="absolute inset-0 flex" style={{ opacity: 1 - shown }}>{month}</div>}
        <div className="absolute inset-0 flex" style={{ opacity: shown }}>{week}</div>
      </View>
      {!narrow && <StoryCursor t={t} keys={[[200, 760, 220], [1100, 912, 34, true], [1500, 912, 34]]} />}
    </div>
  );
}
export const calendar: SceneSpec = { Scene: CalendarScene, wide: [1040, 400], narrow: [340, 420], maxScale: 1.1 };

/* ───────────── A project page becomes a report to share ───────────── */

function ReportScene({ playKey, freezeAt, narrow }: SceneProps) {
  const t = useStoryClock(playKey, 3400, freezeAt);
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
  const out = prog(t, 1500, 2200, 'out');
  return (
    <div className={`omvra-site-stage ${narrow ? 'omvra-site-phone' : ''}`}>
      <View width={narrow ? 340 : 560} height={narrow ? 420 : 400}>{page}</View>
      <div className="omvra-whats-new-report" style={{ right: narrow ? 0 : 0, top: narrow ? 210 : 150, opacity: Math.min(1, out * 2), transform: `translateY(${(1 - out) * 50}px) rotate(${2 * out}deg)` }}>{preview}</div>
      <StoryCursor t={t} keys={[[300, 300, 240], [1200, 474, 25, true], [1500, 474, 25]]} />
    </div>
  );
}
export const report: SceneSpec = { Scene: ReportScene, wide: [600, 440], narrow: [340, 500], maxScale: 1 };

/* ───────────── The same workspace on a second computer ───────────── */

const FOLDER = '/Users/you/Library/Mobile Documents/com~apple~CloudDocs/Omvra';

function Computer({ name, style, state, savedAt, children }: { name: string; style: CSSProperties; state: 'saving' | 'uploaded' | 'waiting'; savedAt: string; children: ReactNode }) {
  // The words come from the same place as the app's own.
  const folder = describeFolder({ enabled: true, state: 'linked', message: '', path: FOLDER, sync: { state, safeToSwitch: state === 'uploaded', lastSavedAt: savedAt, choices: 0 } })!;
  return (
    <div className="omvra-scene-surface omvra-scene-window omvra-site-lift absolute" style={style}>
      <div className="omvra-scene-titlebar"><span /><span /><span /><b style={{ color: '#58585e' }}>{name}</b></div>
      {children}
      <div className="omvra-whats-new-status"><FolderStateIcon tone={folder.tone} />{folder.short}</div>
    </div>
  );
}

function ComputersScene({ playKey, freezeAt, narrow }: SceneProps) {
  const t = useStoryClock(playKey, 4400, freezeAt);
  const [savedAt] = useState(() => new Date().toISOString());
  const uploaded = t >= 1900, arrived = t >= 3200;
  const width = narrow ? 300 : 262, height = narrow ? 236 : 300;
  const second = narrow ? { left: 40, top: 324 } : { left: 338, top: 100 };
  const up = narrow ? 'M110 236V256' : 'M262 60H338Q344 60 344 54';
  const down = narrow ? 'M110 304V324' : '';
  const column = { left: 8, top: 38, width: width - 18, height: height - 80 };
  return (
    <div className="omvra-site-stage">
      {narrow && <svg className="omvra-scene-traces"><StoryTrace t={t} d={up} onAt={1300} /><StoryTrace t={t} d={down} onAt={2500} /></svg>}
      {!narrow && <svg className="omvra-scene-traces"><StoryTrace t={t} d={route(262, 50, 424, 50)} onAt={1300} /><StoryTrace t={t} d="M469 76V100" onAt={2500} /></svg>}
      <Computer name="At the studio" style={{ left: 0, top: 0, width, height }} state={uploaded ? 'uploaded' : 'saving'} savedAt={savedAt}>
        <Column status="in-progress" count={1} style={column}><div className="omvra-scene-focus rounded-xl" style={appear(t, 200)}><TaskCard {...taskWith(1)} /></div></Column>
      </Computer>
      <Computer name="At home" style={{ ...second, width, height }} state={arrived ? 'uploaded' : 'waiting'} savedAt={savedAt}>
        <Column status="in-progress" count={arrived ? 1 : 0} style={column}><div className="omvra-scene-focus rounded-xl" style={appear(t, 3200)}><TaskCard {...taskWith(1)} /></div></Column>
      </Computer>
      <div className="absolute flex items-center gap-2 text-xs font-medium text-[#58585e]" style={narrow ? { left: 60, top: 264, height: 32 } : { left: 430, top: 26, height: 48 }}><FolderIcon className="size-7" />{folderLabel(FOLDER).split(' / ')[0]}</div>
      {narrow ? <><StoryPulse t={t} d={up} a={1300} b={1900} /><StoryPulse t={t} d={down} a={2500} b={3200} /></> : <><StoryPulse t={t} d={route(262, 50, 424, 50)} a={1300} b={1900} /><StoryPulse t={t} d="M469 76V100" a={2500} b={3200} /></>}
    </div>
  );
}
export const computers: SceneSpec = { Scene: ComputersScene, wide: [600, 400], narrow: [340, 560], maxScale: 1 };
