import { Button } from '../ui/button';
import type React from 'react';
import { useRef, useState } from 'react';
import { Popover, PopoverTrigger, PopoverContent } from '../ui/popover';
import { FeatheredScrollList } from '../FeatheredScrollList';
import { cn } from '../ui/utils';
import { AtomSpinner } from '../ui/AtomSpinner';
import { getMcpStatusSummary, getRecentMcpActivitySignal, type AgentStatusTone } from '../../utils/statusBar';
import type { Person, Task } from '../../types';
import { FiltersIcon } from '../icons/SettingsIcons';
import { FolderStateIcon } from '../FolderStateIcon';
import { describeFolder } from '../../utils/dataFolder';
import { setChoosingVersions, useDataFolder } from '../../hooks/useDataFolder';
import { useAgentSessionSupervisor } from '../AgentSessionSupervisor';
import type { AttentionState } from '../../utils/attention';
import { ChevronUp, ChevronRight, CircleCheck, CircleAlert, CircleStop, Circle, Hourglass, ShieldAlert, TriangleAlert } from 'lucide-react';

export interface AppStatusBarProps {
  tasks: Task[];
  people: Person[];
  mcpAuditLog: McpAuditEntry[];
  mcpAgentAccessEnabled: boolean;
  mcpListenerStatus: McpListenerStatus | null;
  mcpRestartPending: boolean;
}

export function AppStatusBar({
  tasks,
  people,
  mcpAuditLog,
  mcpAgentAccessEnabled,
  mcpListenerStatus,
  mcpRestartPending,
}: AppStatusBarProps) {
  const { sessionDock, openSession } = useAgentSessionSupervisor();
  const mcp = getMcpStatusSummary({ mcpAgentAccessEnabled, mcpListenerStatus, mcpRestartPending });
  const recentMcpActivity = getRecentMcpActivitySignal({ mcpAuditLog, tasks });
  const mcpValue = getMcpBadgeValue(mcp.label);

  return (
    <div
      className="flex min-h-8 items-center gap-3 pl-4 pr-2 py-2 text-xs text-[var(--omvra-color-text-body)]"
      aria-label={`Agent tasks status: ${getSessionDockLabel(sessionDock)}. ${mcp.label}.`}
    >
      <StatusPill
        icon={<FiltersIcon className="size-3.5" aria-hidden="true" />}
        label="MCP:"
        value={mcpValue}
        tone={mcp.tone}
        title={recentMcpActivity.title ? `${mcp.label} • ${recentMcpActivity.title}` : mcp.label}
      />
      <div data-focus-home tabIndex={-1} className="outline-none"><DataFolderStatus /></div>
      <div className="ml-auto min-w-0">
        <SessionDockStatus sessionDock={sessionDock} onOpen={openSession} />
      </div>
    </div>
  );
}

/** Shown only while a folder is linked. A text to choose comes before everything else. */
function DataFolderStatus() {
  const { status } = useDataFolder();
  const view = describeFolder(status);
  const choices = status?.sync?.choices ?? 0;
  const announced = useRef('');
  // Saving happens all day. Only a change that matters to the person is read out.
  if (!view) announced.current = '';
  else if (choices > 0) announced.current = `${choices} ${choices === 1 ? 'text needs' : 'texts need'} your choice.`;
  else if (!view.calm) announced.current = `Data folder: ${view.title}. ${view.detail}`;
  else if (view.tone === 'positive' && announced.current && !announced.current.startsWith('Data folder works')) announced.current = 'Data folder works again.';
  return (
    <>
      <span role="status" className="sr-only">{announced.current}</span>
      {view && (choices > 0 ? (
        <button type="button" onClick={() => setChoosingVersions(true)} className="flex min-h-6 shrink-0 items-center gap-1.5 rounded-md px-1.5 text-xs font-medium text-[var(--omvra-color-text-body)] hover:bg-ink/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--omvra-color-focus)]">
          <FolderStateIcon tone="warning" />{choices} {choices === 1 ? 'text' : 'texts'} to choose
        </button>
      ) : (
        <div className="flex shrink-0 items-center gap-1.5 text-xs font-medium text-[var(--omvra-color-text-secondary)]" title={[`${view.title}.`, view.detail.replace(/[^.]$/, '$&.'), view.hint].filter(Boolean).join(' ')}>
          <FolderStateIcon tone={view.tone} /><span className="sr-only">Data folder: </span>{view.short}
        </div>
      ))}
    </>
  );
}

function SessionDockStatus({ sessionDock, onOpen }: { sessionDock: ReturnType<typeof useAgentSessionSupervisor>['sessionDock']; onOpen: ReturnType<typeof useAgentSessionSupervisor>['openSession'] }) {
  const [expanded, setExpanded] = useState(false);
  const label = getSessionDockLabel(sessionDock);
  const detail = sessionDock.task?.title
    ? sessionDock.task.title
    : (sessionDock.historyCount > 0 ? `${sessionDock.historyCount} session${sessionDock.historyCount === 1 ? '' : 's'} in history` : 'No session selected');
  const buttonLabel = sessionDock.binding && sessionDock.task ? `Open supervision: ${label} for ${sessionDock.task.title}` : undefined;
  const hasSessions = sessionDock.items.length > 0;
  // Attention is resolved once by the supervisor; this area only presents it.
  const attention = sessionDock.attention || null;
  const accessibleLabel = `${buttonLabel || `Agent tasks status: ${label}`}. ${attention ? `${attention.description} Next action: ${attention.nextStep}` : 'No attention action is pending.'}`;
  const statusLabel = attention?.kind === 'active' ? 'Working' : attention?.label || label;
  return (
    <Popover open={expanded && hasSessions} onOpenChange={setExpanded}>
      <PopoverTrigger asChild>
      <button
        type="button"
        aria-expanded={expanded}
        aria-label={accessibleLabel}
        title={`${detail}. ${label}`}
        className="group flex min-h-8 min-w-0 max-w-[calc(100vw-8rem)] items-center gap-2 rounded-tight-[10px] bg-[light-dark(#f0f2f5,var(--omvra-color-surface-muted))] px-2 py-1 text-left text-[var(--omvra-color-text-secondary)] transition-colors hover:bg-gray-200/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--omvra-color-focus)] focus-visible:ring-offset-1"
      >
        <span className={`flex size-4 shrink-0 items-center justify-center rounded-full ${getStatusLedClass(attention)}`} aria-hidden="true">
          <span className="size-2 rounded-full bg-current" />
        </span>
        <span className="whitespace-nowrap text-sm font-medium tracking-[-0.14px]">Agent tasks:</span>
        <span className="flex min-w-0 items-center gap-1.5 text-xs font-medium">
          <SessionStatusIcon attention={attention} className="size-4 shrink-0" strokeWidth={1.5} />
          <span className="truncate">{statusLabel}</span>
        </span>
        {hasSessions && <ChevronUp className={`size-4 shrink-0 transition-transform ${expanded ? 'rotate-180' : ''}`} strokeWidth={1.5} aria-hidden="true" />}

      </button>

      </PopoverTrigger>
      <PopoverContent side="top" align="end" sideOffset={8} aria-label="Agent tasks" className="relative w-[min(381px,calc(100vw-2rem))] overflow-hidden rounded-smooth-[12px] border-ink/10 bg-card p-0 shadow-[0_0_1px_1px_rgba(0,0,0,0.1),0_4px_12px_rgba(0,0,0,0.04)]">
        <div className="pointer-events-none absolute -left-[200px] top-1/2 size-[220px] -translate-y-1/2 rounded-full bg-[light-dark(#e5d9cf,var(--omvra-color-surface-muted))] blur-[100px]" aria-hidden="true" />
        <div className="relative flex items-center justify-between px-5 pb-4 pt-6">
          <span className="text-sm font-medium tracking-[-0.14px] text-[var(--omvra-color-text-secondary)]">Agent tasks</span>
          <Button variant="link" type="button" onClick={() => setExpanded(false)}>Close</Button>
        </div>
        <FeatheredScrollList scrollClassName="max-h-[min(372px,calc(var(--radix-popover-content-available-height)-65px))] pb-4">
          <div>
            {sessionDock.items.map(({ binding, task, attention: state }) => {
              const title = task?.title || 'Untitled task';
              return (
                <button key={binding.id} type="button" onClick={() => { setExpanded(false); onOpen(binding); }}
                  aria-label={`${title}. ${state?.label || 'Session status unavailable'}. Open supervision`}
                  title={`${title}. ${state?.description || 'Session status unavailable'}`}
                  className="relative flex min-h-[46px] w-full items-center gap-3 py-3.5 pl-5 pr-3.5 text-left hover:bg-ink/5 focus-visible:bg-ink/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--omvra-color-focus)]">
                  <SessionStatusIcon attention={state} className={`size-4 shrink-0 ${state?.tone === 'danger' ? 'text-red-500' : state?.tone === 'warning' && state.kind !== 'batch-finished' ? 'text-amber-500' : 'text-[var(--omvra-color-text-secondary)]'}`} strokeWidth={1.25} />
                  <span className="min-w-0 flex-1 truncate text-xs font-medium text-[var(--omvra-color-text-body)]">{title}</span>
                  <ChevronRight className="size-[18px] shrink-0 text-neutral-400" strokeWidth={1.25} aria-hidden="true" />
                </button>
              );
            })}
          </div>
        </FeatheredScrollList>
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[30px] bg-gradient-to-t from-card to-transparent" aria-hidden="true" />
      </PopoverContent>
    </Popover>
  );
}

export function SessionStatusIcon({ attention, className, strokeWidth }: { attention: AttentionState | null | undefined; className: string; strokeWidth: number }) {
  if (attention?.kind === 'active' || attention?.kind === 'starting') return <AtomSpinner className={className} aria-hidden="true" />;
  const Icon = attention?.kind === 'permission-required' ? ShieldAlert
      : attention?.kind === 'needs-input' ? Hourglass
        : attention?.kind === 'cancelled' ? CircleStop
          : attention?.tone === 'danger' ? CircleAlert
            : attention?.kind === 'complete' || attention?.kind === 'batch-finished' ? CircleCheck
              : attention?.tone === 'warning' ? TriangleAlert : Circle;
  return <Icon className={className} strokeWidth={strokeWidth} aria-hidden="true" />;
}

// Green while an agent is connected or working, amber when a person must act, red on failure or block.
function getStatusLedClass(attention: AttentionState | null | undefined) {
  if (attention?.tone === 'danger') return 'bg-red-500/10 text-red-500';
  if (attention && ['needs-input', 'permission-required', 'interrupted'].includes(attention.kind)) return 'bg-amber-500/10 text-amber-500';
  if (attention && ['active', 'starting', 'stopping', 'ready', 'batch-finished'].includes(attention.kind)) return 'bg-emerald-500/10 text-emerald-500';
  return 'bg-slate-400/10 text-[var(--omvra-color-text-muted)]';
}

function getSessionDockLabel(sessionDock: ReturnType<typeof useAgentSessionSupervisor>['sessionDock']): string {
  const attention = sessionDock.attention;
  if (!attention) return sessionDock.state === 'none' ? 'No active work' : 'Session status unavailable';
  if (attention.kind === 'blocked') return `${attention.label} · ${sessionDock.state === 'blocked' ? 'Another session is active' : 'New work paused'}`;
  if (attention.kind === 'active') return `${attention.label} · Open to monitor`;
  if (attention.kind === 'needs-input' || attention.kind === 'permission-required') return `${attention.label} · Review request`;
  if (attention.kind === 'failed') return `${attention.label} · Review needed`;
  if (['review', 'outcome-review'].includes(attention.kind)) return `${attention.label} · Review task`;
  if (attention.kind === 'interrupted') return `${attention.label} · Resume available`;
  if (['batch-finished', 'ready', 'closed', 'cancelled'].includes(attention.kind)) return `${attention.label} · Continue available`;
  return attention.label;
}

function getMcpBadgeValue(label: string): string {
  const state = label.replace(/^MCP\s+/i, '');
  return state.toLowerCase() === 'offline' ? 'Off' : state.charAt(0).toUpperCase() + state.slice(1);
}

interface StatusPillProps {
  icon: React.ReactNode;
  label: string;
  value: string;
  tone?: AgentStatusTone;
  title?: string;
}

function StatusPill({
  icon,
  label,
  value,
  tone = 'muted',
  title,
}: StatusPillProps) {
  const ledColor = tone === 'success'
    ? '#2ea147'
    : tone === 'warning'
      ? '#f59e0b'
      : tone === 'danger'
        ? '#da0004'
        : tone === 'unknown'
          ? '#94a3b8'
          : '#d1d5db';

  return (
    <div className="flex min-w-0 shrink-0 items-center gap-1" title={title}>
      <span className="shrink-0 text-[var(--omvra-color-text-secondary)]">{icon}</span>
      <span className="whitespace-nowrap text-center text-xs font-medium text-[light-dark(#828282,var(--omvra-color-text-secondary))]">{label}</span>
      <span className="flex min-h-[17px] shrink-0 items-center justify-center gap-1 rounded-full border border-ink/10 px-1.5 py-0.5">
        <span className="relative flex size-2 shrink-0 items-center justify-center" aria-hidden="true">
          <span
            className={cn(
              'relative size-2 rounded-full',
              tone === 'success' && 'bg-[#2ea147]',
              tone === 'warning' && 'bg-amber-500',
              tone === 'danger' && 'bg-[#da0004]',
              tone === 'unknown' && 'bg-slate-400',
              tone === 'muted' && 'bg-gray-300'
            )}
            style={{ backgroundColor: ledColor }}
          />
        </span>
        <span className="whitespace-nowrap text-[11px] font-semibold leading-none text-[var(--omvra-color-text-muted)]">{value}</span>
      </span>
    </div>
  );
}

interface StateBadgeProps {
  label: string;
  value: string;
  tone: AgentStatusTone;
  title?: string;
}

export function StateBadge({ label, value, tone, title }: StateBadgeProps) {
  return (
    <span
      className="flex min-h-[17px] shrink-0 items-center justify-center gap-1 rounded-full border border-ink/10 px-1.5 py-0.5"
      title={title}
    >
      <span
        className={cn(
          'size-2 shrink-0 rounded-full',
          tone === 'success' && 'bg-[#2ea147]',
          tone === 'warning' && 'bg-amber-500',
          tone === 'danger' && 'bg-[#da0004]',
          tone === 'unknown' && 'bg-slate-400',
          tone === 'muted' && 'bg-gray-300'
        )}
        aria-hidden="true"
      />
      <span className="whitespace-nowrap text-[11px] font-medium leading-none text-[var(--omvra-color-text-muted)]">
        {label} {value}
      </span>
    </span>
  );
}

interface ProvenanceBadgeProps {
  label: string;
  value: string;
  dotColor: string;
  backgroundColor: string;
  textColor: string;
  title?: string;
}

function ProvenanceBadge({
  label,
  value,
  dotColor,
  backgroundColor,
  textColor,
  title,
}: ProvenanceBadgeProps) {
  return (
    <span
      className="flex min-h-[17px] shrink-0 items-center justify-center gap-1 rounded-full border border-ink/5 px-1.5 py-0.5"
      style={{ backgroundColor, color: textColor }}
      title={title}
    >
      <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: dotColor }} aria-hidden="true" />
      <span className="whitespace-nowrap text-[11px] font-medium leading-none">
        {label} {value}
      </span>
    </span>
  );
}
