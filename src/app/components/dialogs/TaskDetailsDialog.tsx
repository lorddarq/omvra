import { Button } from '../ui/button';
import { Task, TimelineSwimlane, Person, TaskStatus, StatusColumn, ProjectMilestone, TaskAttachment } from '../../types';
import { useMemo, useState } from 'react';
import { FileText } from 'lucide-react';
import { toast } from 'sonner';
import {
  Dialog,
  DialogDescription,
  DialogTitle,
} from '@/app/components/ui/dialog';
import { formatDateRangeLabel } from '../../utils/dateRange';
import { useAgentChangePulse } from '../../hooks/useAgentChangePulse';
import { getTaskLoadContributionPercent, getTaskLoadPoints, PERSON_CAPACITY_POINTS } from '../../utils/taskLoad';
import { getMilestoneForTask, getStatusLabel, getStatusVisual } from '../../utils/roadmap';
import { formatTaskDetailsForClipboard } from '../../utils/taskClipboard';
import { buildTaskPdfExportHtml, createTaskPdfFileName } from '../../utils/taskPdfExport';
import { exportPdfDocument } from '../../utils/pdfExport';
import { showLinkedInstead, TaskAttachmentsSection } from '../TaskAttachmentsSection';
import { isWorkspaceAttachment, pickAttachments } from '../../services/taskAttachments';
import { TaskCommentsSection } from '../TaskCommentsSection';
import { TaskDescriptionSection } from '../TaskDescriptionSection';
import { TaskContextHistorySection } from '../TaskContextHistorySection';
import { TaskDetailsActionMenu } from '../TaskDetailsActionMenu';
import { useAgentSessionSupervisor } from '../AgentSessionSupervisor';
import { TaskFooterActions } from '../TaskFooterActions';
import { TaskDependencyDetailsSection, TaskLoadDetailsSection, TaskSummarySection } from '../TaskSummarySection';
import { AnchoredPanel, AnchoredPanelSection } from '../AnchoredPanel';
import type { WorkspaceReadModel } from '../../domain/workspaceReadModel';
import { DialogSurface } from './DialogSurface';
import { MessagesIcon } from '../icons/MessagesIcon';
import { NodesIcon } from '../icons/NodesIcon';
import { LoadIcon } from '../icons/LoadIcon';
import { AttachmentIcon } from '../icons/AttachmentIcon';
import { BasicInfoIcon } from '../icons/BasicInfoIcon';
import { DescriptionIcon } from '../icons/DescriptionIcon';
import { ExecutionNotice } from '../ExecutionNotice';
import type { AttentionKind } from '../../utils/attention';

const SESSION_NOTICE_KINDS = new Set<AttentionKind>(['active', 'failed', 'needs-input', 'permission-required', 'blocked', 'cancelled']);

interface TaskDetailsDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onEdit?: (task: Task) => void;
  onMoveAgentTaskToReview?: (taskId: string) => void;
  onAddComment?: (taskId: string, content: string) => void;
  onUpdateAttachments?: (taskId: string, attachments: TaskAttachment[]) => void;
  onArchive?: (taskId: string) => void;
  onRestore?: (taskId: string) => void;
  task?: Task | null;
  swimlanes: TimelineSwimlane[];
  people: Person[];
  statusColumns: StatusColumn[];
  tasks?: Task[];
  milestones?: ProjectMilestone[];
  readModel?: WorkspaceReadModel;
}

function formatDate(dateValue?: string): string {
  if (!dateValue) return 'Not set';
  const date = new Date(dateValue);
  if (isNaN(date.getTime())) return dateValue;
  return date.toLocaleDateString();
}

export function TaskDetailsDialog({
  isOpen,
  onClose,
  onEdit,
  onMoveAgentTaskToReview,
  onAddComment,
  onUpdateAttachments,
  onArchive,
  onRestore,
  task,
  swimlanes,
  people,
  statusColumns,
  tasks = [],
  milestones = [],
  readModel,
}: TaskDetailsDialogProps) {
  const surface = useAgentChangePulse(task, isOpen);
  const { requestTask, sessionDock, sessions, openSession } = useAgentSessionSupervisor();
  const lastRun = sessions.find(({ binding }) => binding.scope?.taskId === task?.id && binding.latestSummaryIsMessage && binding.latestSummary)?.binding;
  const hasLastRun = Boolean(lastRun);
  const [newComment, setNewComment] = useState('');
  const [isDescriptionExpanded, setIsDescriptionExpanded] = useState(false);
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>('idle');
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const enrichedTask = task ? readModel?.tasksById.get(task.id) : undefined;
  const primaryTimelineProject = enrichedTask?.primaryTimelineProject?.name
    ?? (task?.swimlaneId
    ? swimlanes.find(s => s.id === task.swimlaneId)?.name ?? 'Unknown project'
    : 'No timeline project');
  const projectLabels = enrichedTask
    ? enrichedTask.projects.map(project => project.name)
    : task?.projectIds?.length
    ? task.projectIds
        .map(projectId => swimlanes.find(s => s.id === projectId)?.name)
        .filter((label): label is string => Boolean(label))
    : [];
  const personLabel = enrichedTask?.assignee?.name
    ? enrichedTask.assignee.name
    : task?.assigneeId
    ? people.find(p => p.id === task.assigneeId)?.name ?? 'Unknown assignee'
    : 'Unassigned';
  const milestone = enrichedTask?.milestone ?? getMilestoneForTask(task, milestones);
  const dependencyTasks = enrichedTask
    ? enrichedTask.dependencyTasks.map(item => item.task)
    : task
      ? (task.dependencyIds || [])
          .map(dependencyId => tasks.find(item => item.id === dependencyId))
          .filter((item): item is Task => Boolean(item))
      : [];
  const assignee = enrichedTask?.assignee ?? (task?.assigneeId ? people.find(p => p.id === task.assigneeId) : null);
  const statusLabel = task
    ? enrichedTask?.statusColumn?.title ?? getStatusLabel(statusColumns, task.status)
    : '';
  const taskLoadPoints = task ? getTaskLoadPoints(task) : 0;
  const taskLoadContribution = task && task.assigneeId
    ? getTaskLoadContributionPercent(task)
    : null;
  const assigneeLabel = `${personLabel}${assignee ? ` (${assignee.kind === 'agentic' ? 'Agent' : 'Person'})` : ''}`;
  const timelineLabel = task ? formatDateRangeLabel(task.startDate, task.endDate) : '';
  const milestoneLabel = milestone ? `${milestone.title} (${formatDate(milestone.endDate)})` : 'No milestone';
  const priorityLabel = task
    ? ({
        urgent: 'Urgent',
        moderate: 'Moderate',
        normal: 'Normal',
        low: 'Low priority',
      } as const)[task.priority || 'normal']
    : '';
  const canMoveAgentTaskToReview = Boolean(
    task &&
    assignee &&
    assignee.kind === 'agentic' &&
    task.status === 'in-progress'
  );
  // Same resolved attention as in Notifications; only states that ask for a decision get a notice here.
  const sessionAttention = sessionDock.task?.id === task?.id && sessionDock.attention && SESSION_NOTICE_KINDS.has(sessionDock.attention.kind)
    ? sessionDock.attention
    : undefined;
  const sortedComments = useMemo(
    () => [...(task?.comments || [])].sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
    [task?.comments]
  );
  const normalizedNotes = task?.notes?.trim() || '';
  const isLongDescription = normalizedNotes.length > 900 || normalizedNotes.split('\n').length > 14;
  const detailsNavGroups = useMemo(
    () => [
      {
        label: 'Task Details',
        items: [
          { id: 'task-basic', label: 'Basics', icon: BasicInfoIcon },
          { id: 'task-description', label: 'Description', icon: DescriptionIcon },
          ...(hasLastRun ? [{ id: 'task-last-run', label: 'Last agent run', icon: MessagesIcon }] : []),
          { id: 'task-context-history', label: 'Task history', icon: FileText },
          { id: 'task-load', label: 'Load', icon: LoadIcon },
          { id: 'task-dependencies', label: 'Dependencies', icon: NodesIcon },
          { id: 'task-attachments', label: 'Attachments', icon: AttachmentIcon },
          { id: 'task-comments', label: 'Comments', icon: MessagesIcon },
        ],
      },
    ],
    [hasLastRun]
  );

  const handleAddComment = () => {
    if (!task || !onAddComment || !newComment.trim()) return;
    onAddComment(task.id, newComment);
    setNewComment('');
  };

  const handleCopyTaskDetails = async () => {
    if (!task) return;

    const text = formatTaskDetailsForClipboard({
      taskId: task.id,
      title: task.title,
      assigneeLabel: personLabel,
      projectLabels,
      statusLabel,
    });

    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else if (typeof window !== 'undefined') {
        const textarea = document.createElement('textarea');
        textarea.value = text;
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
      } else {
        throw new Error('Omvra couldn’t copy this. Try again.');
      }

      setCopyState('copied');
      window.setTimeout(() => setCopyState('idle'), 1400);
    } catch {
      setCopyState('failed');
      window.setTimeout(() => setCopyState('idle'), 1800);
    }
  };

  const handleExportPdf = async () => {
    if (!task || !window.electron?.tasks?.exportPdf || isExportingPdf) return;

    setIsExportingPdf(true);

    const html = buildTaskPdfExportHtml({
      taskId: task.id,
      title: task.title,
      exportedAt: new Date().toISOString(),
      summaryFields: [
        { label: 'Status', value: statusLabel },
        { label: 'Assignee', value: assigneeLabel },
        { label: 'Size', value: (task.size || 'm').toUpperCase() },
        { label: 'Complexity', value: task.complexity || 'medium' },
        { label: 'Priority', value: priorityLabel },
        { label: 'Blocked', value: task.blocked ? 'Yes' : 'No' },
        { label: 'Main project', value: primaryTimelineProject },
        { label: 'Milestone', value: milestoneLabel },
        { label: 'Timeline', value: timelineLabel },
      ],
      projectLabels,
      description: task.notes,
      loadFields: [
        { label: 'Load points', value: `${taskLoadPoints.toFixed(1)} / ${PERSON_CAPACITY_POINTS}` },
        { label: 'Share of capacity', value: taskLoadContribution !== null ? `${taskLoadContribution}%` : 'N/A' },
      ],
      dependencies: dependencyTasks.map(dependencyTask => ({
        title: dependencyTask.title,
        detail: getStatusLabel(statusColumns, dependencyTask.status),
      })),
      attachments: (task.attachments || []).map(attachment => ({
        title: attachment.name,
        detail: isWorkspaceAttachment(attachment.path) ? 'In your workspace' : attachment.path,
      })),
      comments: sortedComments.map(comment => ({
        author: comment.author,
        content: comment.content,
        createdAt: formatDate(comment.createdAt),
      })),
    });

    try {
      await exportPdfDocument({
        html,
        defaultFileName: createTaskPdfFileName(task.title),
        entityLabel: 'task',
      });
    } finally {
      setIsExportingPdf(false);
    }
  };

  const handleRevealAttachment = async (filePath: string) => {
    const result = await window.electron?.attachments?.reveal?.(filePath);
    if (result && !result.success) toast.error(result.error || 'Omvra couldn’t show this file.');
  };

  const handleAddAttachments = async () => {
    if (!task || !onUpdateAttachments) return;

    const existingAttachments = task.attachments || [];
    const { added, linkedInstead } = await pickAttachments(existingAttachments);
    if (added.length > 0) onUpdateAttachments(task.id, [...existingAttachments, ...added]);
    showLinkedInstead(linkedInstead);
  };

  const handleEditTask = () => {
    if (!task || !onEdit) return;
    onEdit(task);
  };

  const handleMoveAgentTaskToReview = () => {
    if (!task || !onMoveAgentTaskToReview) return;
    onMoveAgentTaskToReview(task.id);
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogSurface
        ref={surface}
        tint="none"
        className="flex h-[min(920px,calc(100vh-2rem))] min-h-0 w-[min(837px,calc(100vw-2rem))] max-w-[calc(100vw-2rem)] flex-col gap-0 overflow-hidden rounded-smooth-[24px] border-0 bg-card p-2 shadow-[0_2px_8px_rgba(0,0,0,0.10),0_-6px_12px_rgba(0,0,0,0.10),0_14px_28px_rgba(0,0,0,0.10)] sm:max-w-none"
      >
        <div className="sr-only">
          <DialogTitle>{task?.title || 'Task details'}</DialogTitle>
          <DialogDescription>Everything about this task.</DialogDescription>
        </div>
        <AnchoredPanel
          className="h-auto min-h-0 flex-1"
          contentClassName="space-y-8"
          title={task?.title || 'Task details'}
          description="Everything about this task."
          navGroups={detailsNavGroups}
          headerAction={task && (
            <TaskDetailsActionMenu
              copyState={copyState}
              canEdit={Boolean(onEdit)}
              canExportPdf={Boolean(window.electron?.tasks?.exportPdf && !isExportingPdf)}
              onEdit={handleEditTask}
              onCopy={handleCopyTaskDetails}
              onExportPdf={handleExportPdf}
              onArchive={!task.archived && onArchive ? () => onArchive(task.id) : undefined}
              onRestore={task.archived && onRestore ? () => onRestore(task.id) : undefined}
              isArchived={Boolean(task.archived)}
              onStartWork={() => {
                if (task) requestTask(task, { repositoryFolder: swimlanes.find(project => project.id === task.swimlaneId || task.projectIds?.includes(project.id))?.repositoryFolder });
                onClose();
              }}
            />
          )}
          footer={(
            <TaskFooterActions
              canMoveToReview={Boolean(task && canMoveAgentTaskToReview && onMoveAgentTaskToReview)}
              onMoveToReview={handleMoveAgentTaskToReview}
              onClose={onClose}
            />
          )}
        >
          <AnchoredPanelSection
            id="task-basic"
            title="Basics"
          >
            {task && (
              <TaskSummarySection
                statusLabel={statusLabel}
                primaryTimelineProject={primaryTimelineProject}
                assigneeLabel={assigneeLabel}
                timelineLabel={timelineLabel}
                taskSizeLabel={(task.size || 'm').toUpperCase()}
                complexityLabel={task.complexity || 'medium'}
                priorityLabel={priorityLabel}
                priority={task.priority || 'normal'}
                blockedLabel={task.blocked ? 'Yes' : 'No'}
                blocked={Boolean(task.blocked)}
                blockedNextStep={dependencyTasks.length > 0 ? 'See Dependencies below for what this task is waiting for.' : undefined}
                assigneeKind={assignee?.kind}
                milestoneLabel={milestoneLabel}
              />
            )}
            {sessionAttention && (
              <div className="mt-4">
                <ExecutionNotice
                  tone={sessionAttention.tone === 'danger' ? 'danger' : sessionAttention.tone === 'warning' ? 'warning' : 'info'}
                  title={sessionAttention.label}
                  nextStep={sessionAttention.nextStep}
                  assertive={sessionAttention.kind === 'failed' || sessionAttention.kind === 'blocked'}
                >
                  {sessionAttention.description}
                </ExecutionNotice>
              </div>
            )}
          </AnchoredPanelSection>

          <AnchoredPanelSection
            id="task-description"
            title="Description"
            headerAction={isLongDescription ? (
              <Button variant="tertiary" size="sm"
                type="button"
                onClick={() => setIsDescriptionExpanded(value => !value)}
              >
                {isDescriptionExpanded ? 'Collapse' : 'Expand'}
              </Button>
            ) : undefined}
          >
            <TaskDescriptionSection notes={task?.notes} isExpanded={isDescriptionExpanded} onAdd={onEdit ? handleEditTask : undefined} />
          </AnchoredPanelSection>

          {lastRun && (
            <AnchoredPanelSection
              id="task-last-run"
              title="Last agent run"
              headerAction={<Button variant="tertiary" size="sm" type="button" onClick={() => openSession(lastRun)}>Open run</Button>}
            >
              <p className="whitespace-pre-wrap break-words text-sm leading-5 text-[var(--omvra-color-text-body)] [overflow-wrap:anywhere]">{lastRun.latestSummary}</p>
              <p className="mt-2 text-xs text-[var(--omvra-color-text-secondary)]">
                The agent’s last message{lastRun.turn?.updatedAt ? ` · ${new Date(lastRun.turn.updatedAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}` : ''}. Kept on this computer.
              </p>
            </AnchoredPanelSection>
          )}

          <TaskContextHistorySection
            taskId={task?.id}
            expectedRevision={task?.__mcpRevision || 0}
          />

          <AnchoredPanelSection
            id="task-load"
            title="Load"
          >
            <TaskLoadDetailsSection
              taskLoadPoints={taskLoadPoints}
              taskLoadContribution={taskLoadContribution}
            />
          </AnchoredPanelSection>

          <AnchoredPanelSection
            id="task-dependencies"
            title="Dependencies"
          >
            <TaskDependencyDetailsSection
              onAdd={onEdit ? handleEditTask : undefined}
              dependencies={dependencyTasks.map(dependencyTask => {
                const dependencyStatusVisual = getStatusVisual(
                  statusColumns,
                  dependencyTask.status,
                  enrichedTask?.dependencyTasks.find(item => item.task.id === dependencyTask.id)?.statusColumn?.color
                );
                return {
                  id: dependencyTask.id,
                  title: dependencyTask.title,
                  status: dependencyStatusVisual.label,
                  statusColor: dependencyStatusVisual.color,
                };
              })}
            />
          </AnchoredPanelSection>

          <AnchoredPanelSection
            id="task-attachments"
            title="Attachments"
            headerAction={(
              <Button variant="link"
                type="button"
                onClick={handleAddAttachments}
                disabled={!task || !onUpdateAttachments || !window.electron?.attachments?.pick}
              >
                Add
              </Button>
            )}
          >
            <TaskAttachmentsSection
              attachments={task?.attachments}
              canReveal={Boolean(window.electron?.attachments?.reveal)}
              onRevealAttachment={handleRevealAttachment}
              onAdd={onUpdateAttachments && window.electron?.attachments?.pick ? handleAddAttachments : undefined}
            />
          </AnchoredPanelSection>

          <AnchoredPanelSection
            id="task-comments"
            title="Comments"
          >
            <TaskCommentsSection
              comments={sortedComments}
              newComment={newComment}
              onNewCommentChange={setNewComment}
              onAddComment={handleAddComment}
              formatDate={formatDate}
              canAddComment={Boolean(newComment.trim() && task)}
            />
          </AnchoredPanelSection>
        </AnchoredPanel>
      </DialogSurface>
    </Dialog>
  );
}
