import { Button } from './ui/button';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Folder, Server } from 'lucide-react';
import type { ProjectMilestone, Task, TimelineSwimlane } from '../types';
import { getTasksForMilestone } from '../utils/roadmap';
import { agentRuntimeWorkspaceSourceLabel, resolveAgentRuntimeWorkspace } from '../utils/agentRuntimeWorkspace';
import { ContextMenuItem } from './ui/context-menu';
import { Dialog } from './ui/dialog';
import { DialogSurface, DialogSurfaceBody, DialogSurfaceFooter, DialogSurfaceHeader } from './dialogs/DialogSurface';
import { EmptyStateCard } from './EmptyStateCard';
import { EMPTY_STATES } from './emptyStates';
import { useAgentSessionLauncher } from './AgentSessionSupervisor';
import { OverflowActionMenu } from './OverflowActionMenu';
import { ExecutionNotice } from './ExecutionNotice';
import { getAttentionState, getSessionAttentionState, type AttentionState } from '../utils/attention';
import { agentRuntimeTurnState, isAgentRuntimeTurnInFlight } from '../utils/agentRuntimeActivity';
import { measurePerformanceOperation } from '../services/performanceLogging.ts';

interface MilestoneExecutionActionProps {
  milestone: ProjectMilestone;
  tasks: Task[];
  projects: TimelineSwimlane[];
  trigger?: ReactNode;
  openRequest?: number;
  /** Opens the milestone where its tasks can be linked. */
  onLinkTasks?: () => void;
}

interface PreflightRow {
  task: Task;
  folder: string;
  folderSource: string;
  runtime?: string;
  blockers: string[];
  active: boolean;
  sessionState?: string;
  attention: AttentionState;
  accepted: number;
  usage?: string;
}

function runtimeLabel(mode?: string) {
  if (mode === 'acp-local-stdio') return 'Agent app (ACP)';
  if (mode === 'codex-app-server-stdio') return 'Codex';
  if (mode === 'claude-stream-json-stdio') return 'Claude Code';
  return mode === 'external-handoff' ? 'Opens outside Omvra' : 'Not set up';
}

export function MilestoneExecutionAction({ milestone, tasks, projects, trigger, openRequest, onLinkTasks }: MilestoneExecutionActionProps) {
  const { requestTask } = useAgentSessionLauncher();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [rows, setRows] = useState<PreflightRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const linkedTasks = useMemo(() => getTasksForMilestone(milestone, tasks), [milestone, tasks]);

  useEffect(() => {
    if (openRequest) setOpen(true);
  }, [openRequest]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    void (async () => {
      try {
        const runtime = await window.electron?.agentRuntime?.getState?.();
        if (!runtime?.ok || !runtime.value) throw new Error(runtime?.error || 'Omvra couldn’t load your agent apps. Try again.');
        const sessions = await measurePerformanceOperation('acp', 'milestone.sessions.list', async () => (
          window.electron?.agentRuntime?.sessions?.list?.({ limit: 100 })
        ));
          const activeBindings = sessions?.bindings || [];
          const sessionEvents = sessions?.events || [];
        const nextRows = await Promise.all(linkedTasks.map(async task => {
          const project = projects.find(candidate => task.projectIds?.includes(candidate.id));
          const blockers = task.status === 'done' ? ['This task is already done.'] : [];
          let workspace;
          try {
            workspace = resolveAgentRuntimeWorkspace(
              task.repositoryFolder,
              project?.repositoryFolder,
              runtime.value.defaults.globalWorkspacePath,
            );
          } catch (caught) {
            blockers.push(caught instanceof Error ? caught.message : 'No folder is set. Choose one on the task or its project.');
          }
          const folder = workspace?.workspacePath || '';
          for (const dependencyId of task.dependencyIds || []) {
            const dependency = linkedTasks.find(candidate => candidate.id === dependencyId);
            if (dependency && dependency.status !== 'done') blockers.push(`Waiting for: ${dependency.title}`);
          }
          if (!task.assigneeId) blockers.push('No one is assigned. Choose an agent on the task.');
          const contributionId = task.collaboration?.contributions?.find(contribution => contribution.state === 'pending' || contribution.state === 'revision-requested')?.id;
          const resolutionResult = await window.electron?.agentRuntime?.resolve?.({ projectId: task.projectIds?.[0] || task.swimlaneId });
          const resolution = resolutionResult?.value;
          if (!resolutionResult?.ok || !resolution?.ok || !resolution.profile) blockers.push(resolutionResult?.error || resolution?.error || 'The agent app isn’t available. Check it in Settings → Agent apps.');
          if (resolution?.profile?.integrationMode === 'external-handoff') blockers.push('This agent app opens outside Omvra. Start it from the task.');
          if (folder && resolution?.profile) {
            const prepared = await window.electron.agentRuntime.prepareExecution({ taskId: task.id, contributionId, projectId: task.projectIds?.[0] || task.swimlaneId, executionProfileId: resolution.profile.id, workspacePath: folder, expectedRevision: task.__mcpRevision ?? 0 });
            blockers.push(...(prepared?.blockers || []).map((blocker: { message: string }) => blocker.message));
          }
          const binding = activeBindings.find((candidate: { id: string; scope?: { taskId?: string }; state?: string }) => candidate.scope?.taskId === task.id);
          const usageEvent = binding ? [...sessionEvents].reverse().find((event: { bindingId?: string; type?: string }) => event.bindingId === binding.id && event.type === 'usage-reported') : undefined;
          const accepted = task.collaboration?.contributions?.filter(contribution => contribution.state === 'accepted').length || 0;
          const attention = getSessionAttentionState({ bindingState: binding?.state, turnState: agentRuntimeTurnState(binding), executionState: binding?.taskExecution?.state, taskStatus: task.status })
            || (blockers.length > 0 ? getAttentionState('blocked') : getAttentionState('ready'));
          return { task, folder, folderSource: agentRuntimeWorkspaceSourceLabel(workspace?.source), runtime: runtimeLabel(resolution?.profile?.integrationMode), blockers: [...new Set(blockers)], active: isAgentRuntimeTurnInFlight(binding), sessionState: binding?.state, attention, accepted, usage: usageEvent ? `${usageEvent.totalTokens ?? 'unknown'} tokens${usageEvent.cost !== undefined ? ` · ${usageEvent.cost} ${usageEvent.currency || ''}` : ''}` : undefined };
        }));
        if (!cancelled) setRows(nextRows);
      } catch (caught) {
        if (!cancelled) setError(caught instanceof Error ? caught.message : 'Omvra couldn’t check this milestone. Try again.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [linkedTasks, open, projects]);

  const content = trigger !== undefined ? (trigger ? <button type="button" onClick={() => setOpen(true)} className="text-left">{trigger}</button> : null) : <ContextMenuItem onSelect={() => setOpen(true)}>Start work</ContextMenuItem>;
  return <>
    {content}
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogSurface nested className="w-[672px]">
        <DialogSurfaceHeader title={`${milestone.title} · Start work`} description="Review the tasks that can start. Each task gets its own agent session." onClose={() => setOpen(false)} />
        <DialogSurfaceBody className="space-y-2 text-sm">
          {loading && <div className="rounded-md border border-slate-200 p-3 text-[var(--omvra-color-text-secondary)]">Checking what can start…</div>}
          {!loading && rows.length === 0 && <EmptyStateCard compact {...EMPTY_STATES.milestoneStart} onAction={onLinkTasks && (() => { setOpen(false); onLinkTasks(); })} />}
          {rows.map(row => <div key={row.task.id} className="rounded-md border border-slate-200 p-3">
            <div className="flex items-start gap-2"><div className="min-w-0 flex-1"><div className="font-medium text-[var(--omvra-color-text-heading)]">{row.task.title}</div><div className="mt-1 flex flex-wrap gap-3 text-xs text-[var(--omvra-color-text-secondary)]"><span className="inline-flex items-center gap-1"><Server className="size-3" />{row.runtime}{row.sessionState ? ` · ${row.sessionState}` : ''}</span><span className="inline-flex items-center gap-1"><Folder className="size-3" />{row.folderSource}: {row.folder || 'Unavailable'}</span>{row.accepted > 0 && <span>{row.accepted} accepted part{row.accepted === 1 ? '' : 's'}</span>}{row.usage && <span>Usage {row.usage}</span>}</div></div><span className={`inline-flex items-center gap-1 text-xs font-semibold ${row.attention.tone === 'danger' ? 'text-red-700' : row.attention.tone === 'warning' ? 'text-amber-700' : row.attention.tone === 'success' ? 'text-emerald-700' : 'text-[var(--omvra-color-text-body)]'}`} aria-label={`${row.attention.label}. ${row.attention.nextStep}`}><span aria-hidden="true">{row.attention.symbol}</span>{row.attention.label}</span></div>
            {row.blockers.length > 0 && <ul className="mt-2 space-y-1 text-xs text-amber-800">{row.blockers.map(blocker => <li key={blocker}>• {blocker}</li>)}</ul>}
            <div className="mt-2 flex justify-end"><Button variant="tertiary" size="sm" type="button" onClick={() => { const opensExistingSession = row.attention.kind !== 'ready' && row.attention.kind !== 'starting'; requestTask(row.task, { repositoryFolder: projects.find(project => row.task.projectIds?.includes(project.id))?.repositoryFolder, startOnRequest: row.active ? false : !opensExistingSession }); setOpen(false); }} disabled={row.attention.kind === 'blocked'} aria-label={row.active ? `Open session for ${row.task.title}` : row.attention.kind === 'blocked' ? `Work blocked for ${row.task.title}` : `${row.attention.nextStep} for ${row.task.title}`}>{row.active ? 'Open session' : row.attention.kind === 'blocked' ? 'Blocked' : ['review', 'outcome-review'].includes(row.attention.kind) ? 'Review task' : ['failed', 'interrupted'].includes(row.attention.kind) ? 'Open session' : row.attention.kind === 'batch-finished' ? 'Continue task' : 'Start work'}</Button></div>
          </div>)}
          {error && <ExecutionNotice tone="danger" title="Omvra couldn’t check this milestone">{error}</ExecutionNotice>}
        </DialogSurfaceBody>
        <DialogSurfaceFooter><Button variant="tertiary" type="button" onClick={() => setOpen(false)}>Close</Button></DialogSurfaceFooter>
      </DialogSurface>
    </Dialog>
  </>;
}

export function MilestoneExecutionOverflowAction({ milestone, tasks, projects }: Omit<MilestoneExecutionActionProps, 'trigger' | 'openRequest'>) {
  const [request, setRequest] = useState(0);
  return <>
    <OverflowActionMenu menuLabel={`Actions for ${milestone.title}`} items={[{ label: 'Start work', onSelect: () => setRequest(value => value + 1) }]} />
    <MilestoneExecutionAction milestone={milestone} tasks={tasks} projects={projects} trigger={null} openRequest={request} />
  </>;
}
