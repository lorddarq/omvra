import type { ReactNode } from 'react';
import type { Person, StatusColumn } from '../types';
import { getAgentAvatarStyle, getAgentCardBackground } from '../utils/agentProvenance';
import { AgentIcon } from './icons/AgentIcon';

interface PersonStatusCount {
  column: StatusColumn;
  count: number;
}

interface AgentCardProps {
  person: Person;
  totalTasks: number;
  statusCounts: PersonStatusCount[];
  executionLoadPercentage: number;
  pipelineLoadPercentage: number;
  actions?: ReactNode;
}

export function AgentCard({
  person,
  totalTasks,
  statusCounts,
  executionLoadPercentage,
  pipelineLoadPercentage,
  actions,
}: AgentCardProps) {
  return (
    <div
      className="flex flex-col gap-4 rounded-xl border border-ink/5 bg-card p-4 shadow-[0_1px_1px_rgba(0,0,0,0.08),0_2px_2px_rgba(0,0,0,0.06)]"
      style={{ backgroundImage: getAgentCardBackground(person.name) }}
    >
      <div className="flex items-start gap-3">
        <div className="flex min-w-0 flex-1 items-start gap-2">
          <div
            className="flex size-6 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#80a8e1] to-[#8d72cf] text-white"
            style={getAgentAvatarStyle(person.name)}
          >
            <AgentIcon className="size-4" />
          </div>
          <div className="min-w-0">
            <div className="truncate text-sm font-semibold leading-5 text-[var(--omvra-color-text-secondary)]">{person.name}</div>
            <div className="flex flex-wrap items-center gap-1 text-[10px] leading-4 text-[var(--omvra-color-text-secondary)]">
              <span>Agent</span>
              {person.role ? <span className="rounded-full bg-zinc-500/10 px-1.5 py-0.5">{person.role}</span> : null}
            </div>
          </div>
        </div>
        {actions ? <div className="shrink-0">{actions}</div> : null}
      </div>

      <div className="flex flex-wrap gap-1.5">
        <StatusPill label="Total" count={totalTasks} />
        {statusCounts.map(({ column, count }) => (
          <StatusPill key={column.id} label={column.title} count={count} />
        ))}
      </div>

      <div className="h-px bg-[light-dark(#e6e6e6,var(--omvra-color-surface-muted))]" />

      <div className="grid gap-2 sm:grid-cols-2">
        <LoadPill label="Execution" percentage={executionLoadPercentage} />
        <LoadPill label="Pipeline" percentage={pipelineLoadPercentage} />
      </div>
    </div>
  );
}

function StatusPill({ label, count }: { label: string; count: number }) {
  return (
    <div className="flex h-5 items-center gap-1 rounded-full border border-ink/5 px-1.5 text-[11px] leading-none text-[var(--omvra-color-text-secondary)]">
      <span>{label}:</span>
      <span className="font-semibold">{count}</span>
    </div>
  );
}

function LoadPill({ label, percentage }: { label: string; percentage: number }) {
  return (
    <div className="flex min-w-0 items-center gap-1">
      <span className="shrink-0 text-xs font-medium leading-5 text-[var(--omvra-color-text-secondary)]">{label}:</span>
      <span
        className="flex h-5 min-w-0 items-center rounded-full border border-ink/5 bg-[var(--omvra-color-surface-muted)] px-1.5 text-[11px] font-semibold leading-none text-[var(--omvra-color-text-secondary)]"
      >
        {percentage}%
      </span>
    </div>
  );
}
