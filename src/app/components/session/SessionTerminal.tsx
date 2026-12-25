import { memo, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { ProviderIcon } from '../icons/ProviderIcons';
import { Button } from '../ui/button';
import type { TerminalRow, TerminalStep } from '../../utils/agentRuntimeDelivery.ts';
import { currentStepIndex, type SessionStateId } from '../../utils/sessionView.ts';
import { Elapsed } from './Elapsed';

function Line({ mark, tone = 'accent', children }: { mark: string; tone?: 'accent' | 'muted' | 'info' | 'warning' | 'danger'; children: ReactNode }) {
  return <div className="omvra-terminal-line"><span className="omvra-terminal-mark" data-tone={tone} aria-hidden="true">{mark}</span><div className="min-w-0 flex-1">{children}</div></div>;
}

// A row redraws only when it changed, so a burst of output stays cheap however long the terminal is.
export const TerminalLine = memo(function TerminalLine({ row }: { row: TerminalRow }) {
  if (row.kind === 'divider') return <div className="omvra-terminal-divider">Batch {row.batch} started {new Date(row.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</div>;
  if (row.kind === 'prompt') return <div className="omvra-terminal-prompt-row"><span className="sr-only">You: </span><Line mark="›" tone="muted">{row.text}</Line></div>;
  if (row.kind === 'text') return <Line mark="●">{row.text}</Line>;
  return (
    <Line mark="●" tone={row.state === 'failed' ? 'danger' : 'accent'}>
      <p>
        <span className="font-medium">{row.verb}</span> <span className="omvra-terminal-muted">{row.target}</span>
        {Boolean(row.added) && <span className="omvra-terminal-positive"> +{row.added}</span>}
        {Boolean(row.removed) && <span className="omvra-terminal-danger"> −{row.removed}</span>}
        {row.state === 'failed' && <span className="sr-only"> failed</span>}
      </p>
      {Boolean(row.diff?.length) && (
        <div className="omvra-terminal-diff">
          {row.diff!.map((line, index) => (
            <div key={index} data-sign={line.sign}>
              {line.number !== undefined && <span className="omvra-terminal-number">{line.number}</span>}
              <span className={line.sign === '+' ? 'omvra-terminal-positive' : 'omvra-terminal-danger'}>{line.sign === '+' ? '+' : '−'}</span>
              <span className="min-w-0 flex-1">{line.text}</span>
            </div>
          ))}
          {Boolean(row.diffMore) && <div className="omvra-terminal-muted">{row.diffMore} more changed lines</div>}
        </div>
      )}
      {row.note?.map((line, index) => (
        <p key={index} className={row.state === 'failed' ? 'omvra-terminal-danger' : 'omvra-terminal-muted'}>
          <span className="whitespace-pre" aria-hidden="true">{index ? '  ' : '└ '}</span>{line}
        </p>
      ))}
      {Boolean(row.more) && <p className="omvra-terminal-muted"><span className="whitespace-pre" aria-hidden="true">{'  '}</span>{row.more} earlier lines not shown</p>}
    </Line>
  );
}, (before, after) => before.row.id === after.row.id && before.row.version === after.row.version);

function Steps({ steps }: { steps: TerminalStep[] }) {
  const current = currentStepIndex(steps);
  return (
    <ul className="omvra-terminal-steps">
      {steps.map((step, index) => (
        <li key={index} data-step={step.state === 'done' ? 'done' : index === current ? 'current' : 'waiting'}>
          <span aria-hidden="true">{step.state === 'done' ? '[x]' : '[ ]'}</span> {step.text}<span className="sr-only">{step.state === 'done' ? ', done' : index === current ? ', in progress' : ''}</span>
        </li>
      ))}
    </ul>
  );
}

interface SessionTerminalProps {
  state: SessionStateId;
  provider: 'codex' | 'claude' | 'other';
  agent: string;
  about: string;
  rows: TerminalRow[];
  steps: TerminalStep[];
  /** The agent's last message, shown when the live lines are gone. */
  savedMessage?: string;
  since?: string;
  canStop: boolean;
  note?: [string, string?];
  /** A question from the agent, answered in place. */
  request?: ReactNode;
  children: ReactNode;
}

export function SessionTerminal({ state, provider, agent, about, rows, steps, savedMessage, since, canStop, note, request, children }: SessionTerminalProps) {
  const outputRef = useRef<HTMLDivElement>(null);
  const followRef = useRef(true);
  const [behind, setBehind] = useState(false);
  const toLatest = () => { const node = outputRef.current; if (node) node.scrollTop = node.scrollHeight; };
  // Follow the newest line until the person scrolls up to read.
  useLayoutEffect(() => { if (followRef.current) toLatest(); }, [rows, steps, state, Boolean(request)]);
  const running = state === 'working' || state === 'needs-you' || state === 'stopping';

  return (
    <section className="omvra-terminal" aria-label="Agent session">
      <header className="omvra-terminal-header">
        <span className="omvra-terminal-provider"><ProviderIcon provider={provider} className="size-3.5" /></span>
        <span className="shrink-0 font-medium text-[var(--omvra-color-text-inverse)]">{agent}</span>
        <span className="min-w-0 flex-1 truncate" title={about}>{about}</span>
        {since && running && <span className="shrink-0 tabular-nums"><Elapsed since={since} /></span>}
      </header>
      <div className="relative min-h-0 flex-1">
        <div
          ref={outputRef}
          className="omvra-terminal-output"
          role="log"
          aria-live="off"
          aria-label="Agent activity"
          tabIndex={0}
          onScroll={event => {
            const node = event.currentTarget;
            const atEnd = node.scrollHeight - node.scrollTop - node.clientHeight < 40;
            followRef.current = atEnd;
            setBehind(!atEnd);
          }}
        >
          {rows.map(row => <TerminalLine key={row.id} row={row} />)}
          {!rows.length && savedMessage && <Line mark="●"><p className="omvra-terminal-muted">Last message</p><p>{savedMessage}</p></Line>}
          {steps.length > 0 && <Line mark=" "><Steps steps={steps} /></Line>}
          {request}
          {state === 'connecting' && <Line mark="*" tone="info"><span className="omvra-terminal-info">Connecting…</span>{since && <span className="omvra-terminal-muted"> <Elapsed since={since} /></span>}</Line>}
          {state === 'working' && <Line mark="*"><span className="omvra-terminal-accent">Working…</span><span className="omvra-terminal-muted">{since && <> <Elapsed since={since} /></>}{canStop && ' · Esc to stop'}</span></Line>}
          {state === 'stopping' && <Line mark="*" tone="muted">Stopping…<span className="omvra-terminal-muted"> after the current action</span></Line>}
          {note && <Line mark={state === 'failed' || state === 'interrupted' ? '!' : '·'} tone={state === 'failed' ? 'danger' : state === 'interrupted' ? 'warning' : 'muted'}>
            <p className={state === 'failed' ? 'omvra-terminal-danger' : state === 'interrupted' ? 'omvra-terminal-warning' : rows.length ? 'omvra-terminal-muted' : ''}>{note[0]}</p>
            {note[1] && <p className="omvra-terminal-muted">{note[1]}</p>}
          </Line>}
        </div>
        {behind && <Button variant="tertiary" size="sm" type="button" className="absolute bottom-3 left-1/2 -translate-x-1/2" onClick={() => { followRef.current = true; setBehind(false); toLatest(); }}>Jump to latest</Button>}
      </div>
      {children}
    </section>
  );
}
