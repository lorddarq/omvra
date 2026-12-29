import { useMemo, useState } from 'react';
import { Column, route } from '../../../src/app/components/onboarding/OnboardingScenes';
import { prog, StoryCursor, StoryPulse, StoryTrace, typed, useStoryClock } from '../../../src/app/components/onboarding/story';
import { TaskCard } from '../../../src/app/components/TaskCard';
import type { SessionStateId } from '../../../src/app/utils/sessionView.ts';
import { action, AGENT, AgentPulse, CHECKS, FIX, note, PASSED, READ, says, SessionWindow, steps, taskWith, TEST, type SceneProps, type SceneSpec } from './parts';

const useSince = (milliseconds: number) => useState(() => new Date(Date.now() - milliseconds).toISOString())[0];

/* ───────────── Task flow: a task goes to the agent, and the checked result comes back to the board ───────────── */

const FAILED = action('failed', { verb: 'Ran', target: 'npm test', note: ['1 failed: commas inside quotes'] });
const FLOW = { sent: 300, started: 900, failed: 1500, reproduced: 2100, fixed: 2700, test: 3700, passed: 4500, review: 5000, back: 5600 };

function FlowScene({ playKey, freezeAt, narrow }: SceneProps) {
  const t = useStoryClock(playKey, 6600, freezeAt);
  const since = useSince(252_000);
  const done = t >= FLOW.passed ? 3 : t >= FLOW.fixed + 700 ? 2 : t >= FLOW.reproduced ? 1 : 0;
  const state: SessionStateId = t >= FLOW.review ? 'review' : t >= FLOW.started ? 'working' : 'connecting';
  const at = [FLOW.started, FLOW.failed, FLOW.fixed, FLOW.test, FLOW.passed].filter(ms => t >= ms).length;
  const rows = useMemo(() => [READ, FAILED, FIX, TEST, PASSED].slice(0, at), [at]);
  const list = useMemo(() => steps(CHECKS, done), [done]);
  const back = prog(t, FLOW.back, FLOW.back + 450, 'out');

  if (narrow) {
    const down = 'M170 204V232';
    return (
      <div className="omvra-site-stage">
        <svg className="omvra-scene-traces" viewBox="0 0 340 600"><StoryTrace t={t} d={down} onAt={FLOW.sent} /></svg>
        <div className="absolute inset-x-0 top-0 omvra-scene-focus rounded-md"><AgentPulse t={t} at={FLOW.started} corner="rounded-md"><TaskCard {...taskWith(done)} orchestratorName={AGENT} /></AgentPulse></div>
        <SessionWindow state={state} rows={rows} steps={list} since={since} style={{ left: 0, top: 232, width: 340, height: 368 }} />
        <StoryPulse t={t} d={down} a={FLOW.sent} b={FLOW.started} />
      </div>
    );
  }
  const out = route(232, 176, 262, 176);
  const home = route(722, 176, 752, 176);
  return (
    <div className="omvra-site-stage">
      <svg className="omvra-scene-traces" viewBox="0 0 984 380"><StoryTrace t={t} d={out} onAt={FLOW.sent} /><StoryTrace t={t} d={home} onAt={FLOW.review} /></svg>
      <div className="omvra-scene-focus absolute rounded-md" style={{ left: 0, top: 84, width: 232 }}><AgentPulse t={t} at={FLOW.started} corner="rounded-md"><TaskCard {...taskWith(done)} orchestratorName={AGENT} onEdit={() => {}} /></AgentPulse></div>
      <SessionWindow state={state} rows={rows} steps={list} since={since} style={{ left: 262, top: 0, width: 460, height: 380 }} />
      <Column status="under-review" count={back > 0.5 ? 2 : 1} style={{ left: 752, top: 34, width: 232, height: 312 }}>
        <div className="omvra-scene-focus rounded-md" style={{ opacity: back, transform: `translateX(${(1 - back) * -20}px)` }}><TaskCard title="Fix CSV export" project="Billing app" priority="urgent" orchestratorName={AGENT} /></div>
        <div style={{ transform: `translateY(${(1 - back) * -116}px)` }}><TaskCard title="Review release notes" notes="Check the links." project="Billing app" priority="normal" /></div>
      </Column>
      <StoryPulse t={t} d={out} a={FLOW.sent} b={FLOW.started} />
      <StoryPulse t={t} d={home} a={FLOW.review} b={FLOW.back} />
    </div>
  );
}
export const flow: SceneSpec = { Scene: FlowScene, wide: [984, 380], narrow: [340, 600], maxScale: 1.2 };

/* ───────────── Session: answer the agent and steer it while it works ───────────── */

const NOTE = 'Check line breaks too';

function SessionScene({ playKey, freezeAt, narrow }: SceneProps) {
  const t = useStoryClock(playKey, 6400, freezeAt);
  const since = useSince(134_000);
  const asked = t >= 900, allowed = t >= 2500, sent = t >= 4500;
  const state: SessionStateId = asked && !allowed ? 'needs-you' : 'working';
  const rows = useMemo(() => [
    says('found', 'The export joins fields without quoting them.'), FIX,
    ...(allowed ? [action('ran', { verb: 'Ran', target: 'npm test', note: ['25 passed'] })] : []),
    ...(sent ? [note('note', NOTE)] : []),
  ], [allowed, sent]);
  const list = useMemo(() => steps(CHECKS, allowed ? 2 : 1), [allowed]);
  const width = narrow ? 340 : 600;
  return (
    <div className="omvra-site-stage">
      <SessionWindow state={state} rows={rows} steps={list} since={since} draft={sent ? '' : typed(NOTE, t, 3300, 4300)} ask={state === 'needs-you' ? { message: 'Run npm test' } : undefined} style={{ left: 0, top: 0, width, height: narrow ? 460 : 400 }} />
      <StoryCursor t={t} keys={[[1300, width - 60, 380], [2300, 130, 311, true], [2600, 130, 311]]} />
    </div>
  );
}
export const session: SceneSpec = { Scene: SessionScene, wide: [600, 400], narrow: [340, 460], maxScale: 1.15 };

/* ───────────── Kanban: the task crosses the board ───────────── */

/** Room in a column for the moving card. An unseen copy sets the height, so the cards below always keep their distance. */
function CardRoom({ open }: { open: number }) {
  return (
    <div className="invisible grid shrink-0" style={{ gridTemplateRows: `${open}fr`, marginBottom: (open - 1) * 8 }}>
      <div className="min-h-0 overflow-hidden"><TaskCard {...taskWith(3)} orchestratorName={AGENT} /></div>
    </div>
  );
}

function BoardScene({ playKey, freezeAt, narrow }: SceneProps) {
  const t = useStoryClock(playKey, 2600, freezeAt);
  const move = prog(t, 700, 1500);
  const column = narrow ? 220 : 300;
  const height = narrow ? 414 : 400;
  const gap = 12;
  // On a phone the board is cut to the two columns the task moves between.
  const x = (index: number) => (index - (narrow ? 1 : 0)) * (column + gap) - (narrow ? 56 * move : 0);
  const from = x(1), to = x(2);
  const arrived = move > 0.5;
  return (
    <div className="omvra-site-stage" style={{ overflow: narrow ? 'hidden' : undefined, borderRadius: 14 }}>
      {!narrow && <Column status="open" count={2} style={{ left: x(0), top: 0, width: column, height }}>
        <TaskCard title="Update documentation" notes={'Document the new export options.\n\n- [ ] Refresh examples\n- [ ] Publish guide'} project="Billing app" priority="moderate" />
        <TaskCard title="Test both billing cycles" project="Billing app" priority="normal" />
      </Column>}
      <Column status="in-progress" count={arrived ? 1 : 2} style={{ left: from, top: 0, width: column, height }}>
        <CardRoom open={1 - move} />
        <div className="shrink-0"><TaskCard title="Build billing API" notes="Monthly and annual renewals." project="Billing app" priority="urgent" orchestratorName="Rupert" /></div>
      </Column>
      <Column status="under-review" count={arrived ? 2 : 1} style={{ left: to, top: 0, width: column, height }}>
        <CardRoom open={move} />
        <div className="shrink-0"><TaskCard title="Review release notes" notes="Check the links." project="Billing app" priority="normal" /></div>
      </Column>
      <div className="omvra-scene-focus absolute z-10 rounded-md" style={{ left: from + 9 + (to - from) * move, top: 83, width: column - 18, transform: `rotate(${Math.sin(move * Math.PI) * 1.5}deg)` }}><TaskCard {...taskWith(3)} orchestratorName={AGENT} /></div>
      <StoryCursor t={t} keys={[[200, from + 90, 300], [600, from + 120, 120, true], [1500, to + 120, 120, true], [1800, to + 120, 120]]} />
    </div>
  );
}
export const board: SceneSpec = { Scene: BoardScene, wide: [924, 400], narrow: [340, 414], maxScale: 1.15 };
