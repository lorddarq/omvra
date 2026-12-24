import type { ReactNode } from 'react';
import type { Person, StatusColumn } from '../types';
import { getAgentAvatarStyle, getAgentCardBackground } from '../utils/agentProvenance';
import { cn } from './ui/utils';
import { AgentIcon } from './icons/AgentIcon';
import { UserIcon } from './icons/UserIcon';

interface PersonStatusCount {
  column: StatusColumn;
  count: number;
}

interface PersonCardProps {
  person: Person;
  totalTasks: number;
  statusCounts: PersonStatusCount[];
  executionLoadPercentage: number;
  pipelineLoadPercentage: number;
  actions?: ReactNode;
}

export function PersonCard(props: PersonCardProps) {
  return (
    <DisplayCard
      {...props}
      typeLabel="Human"
      variant="human"
      icon={<UserIcon className="size-4" />}
    />
  );
}

export function AgentCard(props: PersonCardProps) {
  return (
    <DisplayCard
      {...props}
      typeLabel="Agent"
      variant="agent"
      icon={<AgentIcon className="size-4" />}
    />
  );
}

interface DisplayCardProps extends PersonCardProps {
  typeLabel: string;
  variant: 'human' | 'agent';
  icon: ReactNode;
}

function DisplayCard({
  person,
  totalTasks,
  statusCounts,
  executionLoadPercentage,
  pipelineLoadPercentage,
  actions,
  typeLabel,
  variant,
  icon,
}: DisplayCardProps) {
  return (
    <div
      className="flex flex-col gap-4 rounded-xl border border-ink/5 bg-card p-4 shadow-[0_1px_1px_rgba(0,0,0,0.08),0_2px_2px_rgba(0,0,0,0.06)]"
      style={variant === 'agent' ? { backgroundImage: getAgentCardBackground(person.name) } : undefined}
    >
      <div className="flex items-start gap-3">
        <div className="flex min-w-0 flex-1 items-start gap-2">
          <div
            className={cn(
              'flex size-6 shrink-0 items-center justify-center rounded-full text-white',
              variant === 'agent' && 'bg-gradient-to-br from-[#80a8e1] to-[#8d72cf]',
            )}
            style={variant === 'human' ? { backgroundColor: getHumanAvatarColor(person) } : getAgentAvatarStyle(person.name)}
          >
            {icon}
          </div>
          <div className="min-w-0">
            <div className="truncate text-sm font-semibold leading-5 text-[var(--omvra-color-text-secondary)]">{person.name}</div>
            {variant === 'agent' ? (
              <div className="flex flex-wrap items-center gap-1 text-[10px] leading-4 text-[var(--omvra-color-text-secondary)]">
                <span>{typeLabel}</span>
                {person.role ? <span className="rounded-full bg-zinc-500/10 px-1.5 py-0.5">{person.role}</span> : null}
              </div>
            ) : (
              <div className="truncate text-[10px] leading-4 text-[var(--omvra-color-text-secondary)]">{person.role || typeLabel}</div>
            )}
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
        <LoadPill
          label="Execution"
          percentage={executionLoadPercentage}
          neutral={variant === 'agent'}
        />
        <LoadPill
          label="Pipeline"
          percentage={pipelineLoadPercentage}
          neutral={variant === 'agent'}
        />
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

function LoadPill({ label, percentage, neutral }: { label: string; percentage: number; neutral?: boolean }) {
  const tone = neutral ? getNeutralLoadTone() : getLoadTone(percentage);

  return (
    <div className="flex min-w-0 items-center gap-1">
      <span className="shrink-0 text-xs font-medium leading-5 text-[var(--omvra-color-text-secondary)]">{label}:</span>
      <span
        className="flex h-5 min-w-0 items-center rounded-full border border-ink/5 px-1.5 text-[11px] font-semibold leading-none"
        style={{ backgroundColor: tone.backgroundColor, color: tone.color }}
      >
        {percentage}%
      </span>
    </div>
  );
}

function getLoadTone(percentage: number) {
  if (percentage > 120) return { backgroundColor: 'light-dark(#fbd7d7, var(--omvra-color-feedback-danger-surface))', color: 'light-dark(#820002, var(--omvra-color-feedback-danger))' };
  if (percentage >= 80) return { backgroundColor: 'light-dark(#fbeed7, var(--omvra-color-feedback-warning-surface))', color: 'var(--omvra-color-text-secondary)' };
  return { backgroundColor: 'light-dark(#e7f6ea, var(--omvra-color-feedback-positive-surface))', color: 'var(--omvra-color-text-secondary)' };
}

function getNeutralLoadTone() {
  return { backgroundColor: 'var(--omvra-color-surface-muted)', color: 'var(--omvra-color-text-secondary)' };
}

function getHumanAvatarColor(person: Person) {
  if (person.color?.startsWith('#') || person.color?.startsWith('rgb')) return person.color;

  const palette = ['#ff06b4', '#80c53f', '#1a60cb', '#f59e0b'];
  return palette[getStableIndex(person.name, palette.length)];
}

function getStableIndex(value: string, modulo: number) {
  const hash = Array.from(value).reduce((sum, char) => sum + char.charCodeAt(0), 0);
  return hash % modulo;
}
