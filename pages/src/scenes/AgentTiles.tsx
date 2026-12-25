// The agent side of “Why Omvra?”: five small pictures of what an agent gets from the app.
import { Plug } from 'lucide-react';
import { useMemo, useState } from 'react';
import { ProviderIcon } from '../../../src/app/components/icons/ProviderIcons';
import { route } from '../../../src/app/components/onboarding/OnboardingScenes';
import { appear, prog, StoryPulse, StoryTrace, useStoryClock } from '../../../src/app/components/onboarding/story';
import { SessionBar } from '../../../src/app/components/session/SessionBar';
import { SessionTerminal } from '../../../src/app/components/session/SessionTerminal';
import { TaskCheckboxIndicator } from '../../../src/app/components/TaskCheckboxControl';
import { TaskSessionComposer } from '../../../src/app/components/TaskSessionComposer';
import { Badge } from '../../../src/app/components/ui/badge';
import { describeSession, SESSION_BADGES, SESSION_BADGE_VARIANTS, type SessionStateId } from '../../../src/app/utils/sessionView.ts';
import { action, AGENT, CHECKS, noop, note, PROJECT, says, steps, type SceneProps, type SceneSpec } from './parts';

/** Every tile keeps the same margin at its sides. Its bottom edge may cut the picture off. */
const EDGE = 24;
const tile = (Scene: SceneSpec['Scene']): SceneSpec => ({ Scene, wide: [372, 214], narrow: [345, 214], maxScale: 1.1 });
const wideTile = (Scene: SceneSpec['Scene']): SceneSpec => ({ Scene, wide: [568, 232], narrow: [345, 214], maxScale: 1.1 });
const inner = (narrow: boolean) => (narrow ? 345 : 372) - EDGE * 2;

const textOf = (state: SessionStateId, list = steps(CHECKS, 0)) => describeSession(state, { agent: AGENT, provider: 'Claude', binding: { state: 'ready' }, steps: list, canResume: true, needsInput: false, setup: `${AGENT} · Claude`, taskStatus: 'in-progress' });

/* ───────────── The agent's own profile ───────────── */

const SKILLS = ['code-review', 'write-tests', 'release-notes'];

function RoleScene({ playKey, freezeAt, narrow }: SceneProps) {
  const t = useStoryClock(playKey, 1700, freezeAt);
  return (
    <div className="omvra-site-stage">
      <div className="omvra-scene-surface omvra-site-lift absolute flex flex-col gap-3 p-4" style={{ left: EDGE, top: 8, width: inner(narrow), height: 260 }}>
        <div className="flex items-center gap-3">
          <span className="grid size-9 place-items-center rounded-full bg-black/[0.04]"><ProviderIcon provider="claude" className="size-5" /></span>
          <div className="min-w-0 flex-1"><p className="people-person-name">{AGENT}</p><p className="people-person-role">Architect</p></div>
        </div>
        <section style={appear(t, 250)}>
          <h3 className="omvra-site-label">Preferred skills</h3>
          <ul className="agents-skills">{SKILLS.map((skill, index) => <li key={skill} className="people-pill" style={appear(t, 350 + index * 140)}>{skill}</li>)}</ul>
        </section>
        <section style={appear(t, 950)}>
          <h3 className="omvra-site-label">Behaviour</h3>
          <p className="text-[0.8125rem] leading-5">Write a failing test before you fix a bug. Keep changes small.</p>
        </section>
      </div>
    </div>
  );
}
export const role = tile(RoleScene);

/* ───────────── What the agent reads from the task ───────────── */

const BRIEF: Array<[string, string]> = [['task', 'Fix CSV export'], ['project', PROJECT], ['brief', 'Keep commas inside quoted fields'], ['checks', CHECKS[0]], ['', CHECKS[1]], ['', CHECKS[2]]];

function BriefScene({ playKey, freezeAt, narrow }: SceneProps) {
  const t = useStoryClock(playKey, 2000, freezeAt);
  return (
    <div className="omvra-site-stage">
      <div className="omvra-scene-surface omvra-site-lift absolute p-4" style={{ left: EDGE, top: 8, width: inner(narrow), height: 260 }}>
        <p className="flex items-center gap-2 font-[family-name:var(--omvra-font-family-mono)] text-[0.8125rem] text-[var(--omvra-color-action-primary)]"><Plug className="size-3.5" />Omvra · Read the task</p>
        <dl className="mt-3 space-y-1.5 border-l border-[var(--omvra-color-border-divider)] pl-3 text-[0.8125rem] leading-5">
          {BRIEF.map(([label, value], index) => (
            <div key={value} className="flex" style={appear(t, 350 + index * 190)}>
              <dt className="w-16 shrink-0 text-[var(--omvra-color-text-secondary)]">{label}</dt><dd>{value}</dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  );
}
export const brief = tile(BriefScene);

/* ───────────── Steps the agent reports, and the task that follows them ───────────── */

function ProgressScene({ playKey, freezeAt, narrow }: SceneProps) {
  const t = useStoryClock(playKey, 3000, freezeAt);
  const done = t >= 2300 ? 2 : t >= 1000 ? 1 : 0;
  // The task changes just after the agent reports the step.
  const ticked = t >= 2600 ? 2 : t >= 1300 ? 1 : 0;
  const list = useMemo(() => steps(CHECKS, done), [done]);
  const text = textOf('working', list);
  return (
    <div className="omvra-site-stage">
      <div className="omvra-scene-surface omvra-site-lift absolute p-2" style={{ left: EDGE, top: 0, width: inner(narrow) }}>
        <SessionBar state="working" title={text.title} detail={text.detail} steps={list} />
      </div>
      <div className="omvra-scene-surface omvra-site-lift absolute space-y-1.5 px-4 py-3 text-[0.8125rem] leading-5" style={{ left: EDGE + 20, top: 108, width: inner(narrow) - 40, height: 140 }}>
        {CHECKS.map((text, index) => <div key={text} className="flex gap-2"><TaskCheckboxIndicator checked={index < ticked} /><span>{text}</span></div>)}
      </div>
    </div>
  );
}
export const progress = tile(ProgressScene);

/* ───────────── A new message continues the same session ───────────── */

function ResumeScene({ playKey, freezeAt, narrow }: SceneProps) {
  const t = useStoryClock(playKey, 2400, freezeAt);
  const [since] = useState(() => new Date(Date.now() - 48_000).toISOString());
  const at = [600, 1700].filter(ms => t >= ms).length;
  const rows = useMemo(() => [
    says('last', 'Quoted fields keep their commas now.'),
    ...[note('note', 'Check line breaks too'), action('more', { verb: 'Edited', target: 'export/csv.test.ts', added: 4 })].slice(0, at),
  ], [at]);
  return (
    <div className="omvra-site-stage">
      <div className="omvra-site-lift omvra-site-terminal absolute flex flex-col" style={{ left: narrow ? EDGE : 32, top: 0, width: narrow ? inner(true) : 504, height: narrow ? 200 : 214 }}>
        <SessionTerminal state="working" provider="claude" agent={AGENT} about="Fix CSV export" rows={rows} steps={[]} since={since} canStop={false}>
          <TaskSessionComposer value="" running busy={false} disabled={false} canSubmit={false} placeholder={`Message ${AGENT}`} onChange={noop} onSubmit={noop} />
        </SessionTerminal>
      </div>
    </div>
  );
}
export const resume = wideTile(ResumeScene);

/* ───────────── A task waits for the one before it ───────────── */

function WaitScene({ playKey, freezeAt, narrow }: SceneProps) {
  const t = useStoryClock(playKey, 2600, freezeAt);
  const finished = t >= 900, ready = t >= 1700;
  const state: SessionStateId = ready ? 'not-started' : 'blocked';
  const card = (title: string, badge: { label: string; variant: 'default' | 'info' | 'positive' | 'warning' | 'destructive' }, detail: string) => (
    <div className={`omvra-scene-surface omvra-site-lift ${narrow ? 'p-3' : 'p-4'}`}>
      <p className="text-[0.9375rem] font-medium leading-5 text-[var(--omvra-color-text-body)]">{title}</p>
      <p className="mb-2 mt-1 text-xs text-[var(--omvra-color-text-secondary)]">{detail}</p>
      <Badge variant={badge.variant}>{badge.label}</Badge>
    </div>
  );
  const line = narrow ? 'M60 94V114' : route(248, 62, 312, 118);
  return (
    <div className="omvra-site-stage">
      <svg className="omvra-scene-traces"><StoryTrace t={t} d={line} onAt={900} /></svg>
      <div className="absolute" style={{ left: narrow ? EDGE : 32, top: narrow ? 0 : 12, width: narrow ? 240 : 216 }}>
        {card('Build billing API', finished ? { label: 'Done', variant: 'positive' } : { label: 'In Progress', variant: 'info' }, PROJECT)}
      </div>
      <div className="absolute" style={{ left: narrow ? 45 : 312, top: narrow ? 114 : 68, width: narrow ? 276 : 224, transform: `scale(${1 + 0.02 * prog(t, 1700, 1900, 'out') * (1 - prog(t, 1900, 2200, 'out'))})` }}>
        {card('Test both billing cycles', ready ? { label: textOf(state).title, variant: 'info' } : { label: SESSION_BADGES.blocked.label, variant: SESSION_BADGE_VARIANTS[SESSION_BADGES.blocked.tone] }, 'Depends on Build billing API')}
      </div>
      <StoryPulse t={t} d={line} a={1000} b={1650} />
    </div>
  );
}
export const wait = wideTile(WaitScene);
