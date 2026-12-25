import type { Task } from '../../types';
import { currentStepIndex, getSessionState, SESSION_BADGES, SESSION_BADGE_VARIANTS } from '../../utils/sessionView.ts';
import { useSessionPeek, type SessionDockItem } from '../AgentSessionSupervisor';
import { agentProviderName, agentProviderOf, ProviderIcon } from '../icons/ProviderIcons';
import { Badge } from '../ui/badge';
import { Button } from '../ui/button';
import { TerminalLine } from './SessionTerminal';

const MAX_LINES = 3;

/** The end of a session, to read without opening it. Answering and stopping need the session itself. */
export function SessionPeek({ session: { binding, pendingRequest, profile }, task, agent, since, onOpen }: { session: SessionDockItem; task: Task; agent: string; since: string; onOpen: () => void }) {
  const output = useSessionPeek(binding.id);
  const state = getSessionState({ binding, taskStatus: task.status, loading: false, blocked: false });
  const badge = SESSION_BADGES[state];
  const providerName = agentProviderName(profile);
  const steps = output?.steps ?? [];
  const step = currentStepIndex(steps);
  const rows = output?.rows.filter(row => row.kind !== 'divider').slice(-MAX_LINES) ?? [];
  return (
    <>
      <div className="flex items-center gap-2">
        <p className="min-w-0 flex-1 truncate text-[0.8125rem] font-medium leading-5" title={task.title}>{task.title}</p>
        <Badge variant={SESSION_BADGE_VARIANTS[badge.tone]}>{badge.label}</Badge>
      </div>
      <div className="omvra-terminal omvra-terminal-peek">
        <div className="flex items-center gap-2">
          <span className="omvra-terminal-provider"><ProviderIcon provider={profile ? agentProviderOf(profile.integrationMode as AgentRuntimeProfile['integrationMode']) : 'other'} className="size-3" /></span>
          <p className="min-w-0 flex-1 truncate font-medium text-[var(--omvra-color-text-inverse)]">{[agent, providerName].filter(Boolean).join(' · ')}</p>
          <span className="omvra-terminal-hint">{since}</span>
        </div>
        {state === 'working' && step >= 0 && <p className="omvra-terminal-muted">Step {step + 1} of {steps.length} · {steps[step].text}</p>}
        {pendingRequest
          ? <><p className="omvra-terminal-warning">{pendingRequest.kind === 'input' ? `${agent} has a question` : `${agent} needs your permission`}</p><p className="line-clamp-6">{pendingRequest.message}</p></>
          : rows.length > 0
            ? <div className="omvra-terminal-tail">{rows.map(row => <TerminalLine key={row.id} row={row} />)}</div>
            : <p className="line-clamp-6 whitespace-pre-wrap">{binding.latestSummary || 'No message from the agent yet.'}</p>}
      </div>
      <div className="flex items-center gap-2">
        <p className="min-w-0 flex-1 text-xs font-medium leading-[1.125rem] text-[var(--omvra-color-text-secondary)]">Space to peek · Enter to open</p>
        <Button type="button" variant="tertiary" onClick={onOpen}>{pendingRequest ? 'Open to answer' : 'Open task'}</Button>
      </div>
    </>
  );
}
