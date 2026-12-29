import { useEffect, useRef, type ComponentType, type ReactNode } from 'react';
import type { TerminalRow, TerminalStep } from '../../../src/app/utils/agentRuntimeDelivery.ts';
import type { RuntimePermissionRequest } from '../../../src/app/components/RuntimePermissionCard';
import { prepareAgentPulse } from '../../../src/app/components/effects/agentPulse';
import { SessionBar } from '../../../src/app/components/session/SessionBar';
import { SessionTerminal } from '../../../src/app/components/session/SessionTerminal';
import { TerminalRequest } from '../../../src/app/components/session/TerminalRequest';
import { TaskSessionComposer } from '../../../src/app/components/TaskSessionComposer';
import { Badge } from '../../../src/app/components/ui/badge';
import { describeSession, SESSION_BADGES, SESSION_BADGE_VARIANTS, type SessionStateId } from '../../../src/app/utils/sessionView.ts';
import { playSitePulse } from './sitePulse';

export interface SceneProps { playKey: number; freezeAt?: number | null; narrow: boolean; variant: string }
export interface SceneSpec { Scene: ComponentType<SceneProps>; wide: [width: number, height: number]; narrow: [width: number, height: number]; maxScale?: number }

export const noop = () => {};

/** One task runs through every picture on the page. */
export const AGENT = 'Igor';
export const PROJECT = 'Billing app';
export const CHECKS = ['Reproduce the bug', 'Fix the quoting', 'Add a regression test'];
/** The task's notes with the first `done` checks ticked. */
export const notesWith = (done: number) => ['Keep commas inside quoted fields.', '', ...CHECKS.map((text, index) => `- [${index < done ? 'x' : ' '}] ${text}`)].join('\n');
export const taskWith = (done: number) => ({ title: 'Fix CSV export', notes: notesWith(done), project: PROJECT, priority: 'urgent' as const });

type Action = Omit<Extract<TerminalRow, { kind: 'action' }>, 'id' | 'version' | 'kind' | 'state'>;
export const action = (id: string, content: Action): TerminalRow => ({ id, version: 1, kind: 'action', state: 'done', ...content });
export const says = (id: string, text: string): TerminalRow => ({ id, version: 1, kind: 'text', text });
export const note = (id: string, text: string): TerminalRow => ({ id, version: 1, kind: 'prompt', text });

export const READ = action('read', { verb: 'Read', target: 'export/csv.ts' });
export const FIX = action('fix', {
  verb: 'Edited', target: 'export/csv.ts', added: 1, removed: 1,
  diff: [{ sign: '-', number: 42, text: 'return fields.join(",");' }, { sign: '+', number: 42, text: 'return fields.map(quote).join(",");' }],
});
export const TEST = action('test', { verb: 'Edited', target: 'export/csv.test.ts', added: 6 });
export const PASSED = action('passed', { verb: 'Ran', target: 'npm test', note: ['26 passed'] });

export const steps = (texts: string[], done: number): TerminalStep[] => texts.map((text, index) => ({ text, state: index < done ? 'done' : index === done ? 'active' : 'waiting' }));

export interface Ask { message: string; allow?: string }

/** The session window from the app: title, status bar, terminal and message line. */
export function SessionWindow({ state, rows, steps: list, since, draft = '', ask, style, children }: { state: SessionStateId; rows: TerminalRow[]; steps: TerminalStep[]; since: string; draft?: string; ask?: Ask; style: React.CSSProperties; children?: ReactNode }) {
  const text = describeSession(state, { agent: AGENT, provider: 'Claude', binding: { state: 'ready' }, steps: list, canResume: true, needsInput: false, setup: '', taskStatus: state === 'review' ? 'under-review' : 'in-progress' });
  const badge = SESSION_BADGES[state];
  const request: RuntimePermissionRequest | undefined = ask && {
    bindingId: 'site', requestId: 1, method: 'session/request_permission', responseKind: 'acp-permission', serverName: 'claude', mode: 'default', message: ask.message, fields: [],
    options: [{ optionId: 'allow', name: 'Allow once', kind: 'allow_once' }, { optionId: 'reject', name: 'Deny', kind: 'reject_once' }],
  };
  return (
    <div className="omvra-scene-surface omvra-site-session" style={style}>
      <div className="flex items-start gap-3 px-1 pt-0.5">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <p className="min-w-0 truncate text-[0.9375rem] font-medium leading-5 text-[var(--omvra-color-text-body)]">Fix CSV export</p>
            <Badge variant={SESSION_BADGE_VARIANTS[badge.tone]}>{badge.label}</Badge>
          </div>
          <p className="truncate text-xs font-medium leading-[1.125rem] text-[var(--omvra-color-text-secondary)]">{PROJECT} · {AGENT}</p>
        </div>
      </div>
      <SessionBar state={state} title={text.title} detail={text.detail} steps={list}>{children}</SessionBar>
      <SessionTerminal
        state={state} provider="claude" agent={AGENT} about="Fix CSV export" rows={rows} steps={[]} since={since} canStop={false} note={text.note}
        request={request && <TerminalRequest agent={AGENT} requests={[request]} busy={false} getValue={() => ''} isMissing={() => false} onValueChange={noop} onRespond={noop} />}
      >
        <TaskSessionComposer value={draft} running={state === 'working'} busy={false} disabled={state === 'needs-you' || state === 'connecting'} canSubmit={Boolean(draft)} placeholder={text.placeholder} onChange={noop} onSubmit={noop} />
      </SessionTerminal>
    </div>
  );
}

/** Lights up its content with the app's rainbow, at the moment an agent starts on a task or changes the open one. */
export function AgentPulse({ t, at, corner, children }: { t: number; at: number; corner: string; children: ReactNode }) {
  const light = useRef<HTMLDivElement>(null);
  const lens = useRef<HTMLDivElement>(null);
  const isPlaying = t >= at && Number.isFinite(t);
  useEffect(() => {
    const timer = window.setTimeout(() => lens.current && prepareAgentPulse(lens.current.getRootNode() as ShadowRoot));
    return () => window.clearTimeout(timer);
  }, []);
  useEffect(() => (isPlaying && light.current && lens.current ? playSitePulse(light.current, lens.current) : undefined), [isPlaying]);
  return (
    <div className="relative">
      <div className="isolate">{children}<div ref={light} className={`absolute inset-0 ${corner}`} /></div>
      <div ref={lens} className="absolute inset-0" />
    </div>
  );
}
