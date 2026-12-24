import type { ReactNode } from 'react';
import { CircleAlert, CircleCheck, CircleDashed, CirclePause, CircleStop, CircleX, Eye } from 'lucide-react';
import type { TerminalStep } from '../../utils/agentRuntimeDelivery.ts';
import { currentStepIndex, type SessionStateId } from '../../utils/sessionView.ts';
import { Elapsed } from './Elapsed';

const ICONS = {
  'not-started': CircleDashed, blocked: CircleAlert, 'needs-you': CircleAlert, ready: CirclePause, 'batch-finished': CirclePause,
  interrupted: CircleStop, failed: CircleX, closed: CircleStop, review: Eye, complete: CircleCheck,
};

/** What the session is doing now, how far it is, and what you can do about it. */
export function SessionBar({ state, title, detail, steps, since, children }: { state: SessionStateId; title: string; detail: string; steps: TerminalStep[]; since?: string; children?: ReactNode }) {
  const Icon = state in ICONS ? ICONS[state as keyof typeof ICONS] : null;
  const current = state === 'review' || state === 'complete' ? -1 : currentStepIndex(steps);
  return (
    <div className="omvra-session-bar" data-state={state}>
      <div className="flex min-h-9 items-center gap-2.5">
        {Icon ? <Icon className="omvra-session-icon" strokeWidth={1.5} aria-hidden="true" /> : <span className="omvra-session-spinner" aria-hidden="true" />}
        <div className="min-w-0 flex-1" role="status">
          <p className="omvra-session-title">{title}</p>
          <p className="omvra-session-detail">
            <span className="truncate" title={detail}>{detail}</span>
            {since && <span className="shrink-0" aria-hidden="true">{detail && ' · '}<Elapsed since={since} precise={false} /></span>}
          </p>
        </div>
        {children && <div className="flex shrink-0 items-center gap-2">{children}</div>}
      </div>
      {steps.length > 0 && (
        <div className="flex gap-[3px]" role="img" aria-label={`${steps.filter(step => step.state === 'done').length} of ${steps.length} steps done`}>
          {steps.map((step, index) => <span key={index} className="omvra-session-step" data-step={step.state === 'done' ? 'done' : index === current ? 'current' : 'waiting'} title={step.text} />)}
        </div>
      )}
    </div>
  );
}
