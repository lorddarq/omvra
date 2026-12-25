import { Textarea } from '../ui/textarea';
import { useState, useEffect, useMemo, useRef } from 'react';
import { AlertTriangle, ChevronsUpDown, FileText, RefreshCw, Trash2 } from 'lucide-react';
import { Task, TaskStatus, TimelineSwimlane, Person, TaskSize, TaskComplexity, TaskPriority, StatusColumn, ProjectMilestone, TaskAttachment, TaskCollaborationV1 } from '../../types';
import type { WorkspaceReadModel } from '../../domain/workspaceReadModel';
import { normalizeTaskDateRangeForSave, toLocalISODate } from '../../utils/date';
import { getMilestoneForTask, getMilestoneProjectIds, getTaskProjectIds, getTasksForMilestone, wouldCreateDependencyCycle } from '../../utils/roadmap';
import {
  Dialog,
  DialogDescription,
  DialogTitle,
} from '@/app/components/ui/dialog';
import { Button } from '@/app/components/ui/button';
import { Badge } from '@/app/components/ui/badge';
import { Input } from '@/app/components/ui/input';
import { Label } from '@/app/components/ui/label';
import { MagnifierIcon } from '../icons/MagnifierIcon';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/app/components/ui/select';
import { normalizeTaskNotesForSave } from '../../utils/taskNotes';
import { describeTaskFields, getEditedTaskFields, getOverwrittenTaskFields } from '../../utils/taskEditMerge';
import { TaskDependenciesSection } from '../TaskDependenciesSection';
import { AnchoredPanel, AnchoredPanelSection } from '../AnchoredPanel';
import { DialogSurface } from './DialogSurface';
import { EmptyStateCard } from '../EmptyStateCard';
import { EMPTY_STATES, noSearchMatch } from '../emptyStates';
import { taskEditIconSelectClassName } from '../taskFormStyles';
import { TASK_PRIORITY_ICONS } from '../taskPriorityIcons';
import { NodesIcon } from '../icons/NodesIcon';
import { AttachmentIcon } from '../icons/AttachmentIcon';
import { getAttachmentPlace, isWorkspaceAttachment, pickAttachments } from '../../services/taskAttachments';
import { showLinkedInstead } from '../TaskAttachmentsSection';
import { LinkFolderAgain } from '../LinkFolderAgain';
import { BasicInfoIcon } from '../icons/BasicInfoIcon';
import { DescriptionIcon } from '../icons/DescriptionIcon';
import { FolderIcon } from '../icons/FolderIcon';
import { CalendarIcon } from '../icons/CalendarIcon';
import { TaskCheckboxControl } from '../TaskCheckboxControl';
import { FeatheredScrollList } from '../FeatheredScrollList';
import { LOAD_CLASSIFICATIONS, ROADMAP_STAGES, getDefaultColumnSemantics } from '../../utils/statusColumnSemantics';
import { TaskAssignmentPopover } from '../TaskAssignmentPopover';
import { TaskContextHistorySection } from '../TaskContextHistorySection';

function formatAttachmentSize(size?: number): string {
  if (!Number.isFinite(size) || !size) return '';
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}

function formatTaskDateDisplay(value: string): string {
  const [year, month, day] = value.split('-');
  if (!year || !month || !day) return '';
  return `${day}/${month}/${year}`;
}

function getAssignmentSourceToken(task?: Pick<Task, 'assigneeId' | 'collaboration'> | null): string {
  if (!task) return '';
  return JSON.stringify({
    assigneeId: task.assigneeId,
    collaboration: task.collaboration,
  });
}

interface TaskDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (task: Partial<Task>) => void;
  onDelete?: (taskId: string) => void;
  task?: Task | null;
  defaultStatus?: TaskStatus;
  defaultDate?: Date;
  defaultEndDate?: Date;
  defaultSwimlaneId?: string;
  defaultAssigneeId?: string;
  swimlanes: TimelineSwimlane[];
  statusColumns?: StatusColumn[];
  people?: Person[];
  tasks?: Task[];
  milestones?: ProjectMilestone[];
  readModel?: WorkspaceReadModel;
}

export function TaskDialog({
  isOpen,
  onClose,
  onSave,
  onDelete,
  task,
  defaultStatus,
  defaultDate,
  defaultEndDate,
  defaultSwimlaneId,
  defaultAssigneeId,
  swimlanes,
  statusColumns,
  people = [],
  tasks = [],
  milestones = [],
  readModel,
}: TaskDialogProps) {
  const NO_TIMELINE_VALUE = 'none';
  const NO_MILESTONE_VALUE = 'none';
  const todayISO = toLocalISODate(new Date());
  const [title, setTitle] = useState('');
  const [status, setStatus] = useState<TaskStatus>('open');
  const [notes, setNotes] = useState('');
  const [size, setSize] = useState<TaskSize>('m');
  const [complexity, setComplexity] = useState<TaskComplexity>('medium');
  const [priority, setPriority] = useState<TaskPriority>('normal');
  const [blocked, setBlocked] = useState(false);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [projectIds, setProjectIds] = useState<string[]>([]);
  const [swimlaneId, setSwimlaneId] = useState(NO_TIMELINE_VALUE);
  const [milestoneId, setMilestoneId] = useState(NO_MILESTONE_VALUE);
  const [dependencyIds, setDependencyIds] = useState<string[]>([]);
  const [assigneeId, setAssigneeId] = useState('unassigned');
  const [collaboration, setCollaboration] = useState<TaskCollaborationV1 | undefined>();
  const [isAssignmentOpen, setIsAssignmentOpen] = useState(false);
  const [assignmentSourceToken, setAssignmentSourceToken] = useState('');
  const [overwriteWarning, setOverwriteWarning] = useState<string[]>([]);
  const [attachments, setAttachments] = useState<TaskAttachment[]>([]);
  const [repositoryFolder, setRepositoryFolder] = useState('');
  const [attachmentAvailabilityByPath, setAttachmentAvailabilityByPath] = useState<Record<string, boolean | undefined>>({});
  const [projectSearchQuery, setProjectSearchQuery] = useState('');
  const hasInvalidDateRange = Boolean(startDate && endDate && endDate < startDate);
  const isUnscheduled = !startDate && !endDate;
  const currentPersistedTask = task?.id ? tasks.find(candidate => candidate.id === task.id) : undefined;
  const currentAssignmentSourceToken = getAssignmentSourceToken(currentPersistedTask);
  const hasAssignmentConflict = Boolean(task && assignmentSourceToken && currentAssignmentSourceToken !== assignmentSourceToken);
  // An untouched assignment is not sent on save, so a newer one elsewhere does not block other edits.
  const isAssignmentEdited = Boolean(task) && getAssignmentSourceToken({
    assigneeId: assigneeId === 'unassigned' ? undefined : assigneeId,
    collaboration,
  }) !== getAssignmentSourceToken(task);
  const isSaveBlockedByAssignment = hasAssignmentConflict && isAssignmentEdited;
  const normalizedProjectSearchQuery = projectSearchQuery.trim().toLowerCase();
  const filteredSwimlanes = useMemo(
    () => normalizedProjectSearchQuery
      ? swimlanes.filter(swimlane => swimlane.name.toLowerCase().includes(normalizedProjectSearchQuery))
      : swimlanes,
    [normalizedProjectSearchQuery, swimlanes]
  );
  const selectedProjects = useMemo(
    () => projectIds
      .map(projectId => swimlanes.find(swimlane => swimlane.id === projectId))
      .filter((swimlane): swimlane is TimelineSwimlane => Boolean(swimlane)),
    [projectIds, swimlanes]
  );
  const availableMilestones = readModel
    ? readModel.milestones
        .filter(milestone => milestone.projects.some(project => projectIds.includes(project.id)))
        .map(milestone => milestone.milestone)
    : milestones.filter(milestone =>
        getMilestoneProjectIds(milestone).some(projectId => projectIds.includes(projectId))
      );
  const selectedMilestone = useMemo(
    () => milestoneId === NO_MILESTONE_VALUE
      ? undefined
      : readModel?.milestonesById.get(milestoneId)?.milestone
        ?? milestones.find(milestone => milestone.id === milestoneId),
    [milestoneId, milestones, readModel]
  );
  const dependencyCandidates = useMemo(
    () => {
      if (!selectedMilestone) return [];
      const milestoneCandidates = readModel?.milestonesById.get(selectedMilestone.id)?.summary.linkedTasks
        ?? getTasksForMilestone(selectedMilestone, tasks);
      const existingDependencyIds = new Set(task?.dependencyIds || []);
      const existingDependencies = tasks.filter(candidate => existingDependencyIds.has(candidate.id));
      return [...new Map(
        [...milestoneCandidates, ...existingDependencies]
          .filter(candidate => candidate.id !== task?.id)
          .filter(candidate => !candidate.archived || existingDependencyIds.has(candidate.id))
          .map(candidate => [candidate.id, candidate] as const)
      ).values()];
    },
    [readModel, selectedMilestone, task?.id, task?.dependencyIds, tasks]
  );
  const taskById = useMemo(
    () => readModel?.tasksById
      ? new Map(readModel.tasks.map(item => [item.task.id, item.task]))
      : new Map(tasks.map(item => [item.id, item])),
    [readModel, tasks]
  );

  const wouldCreateTaskDependencyCycle = (dependencyId: string): boolean => {
    if (!task?.id) return false;
    return wouldCreateDependencyCycle(
      task.id,
      dependencyId,
      currentTaskId => taskById.get(currentTaskId)?.dependencyIds
    );
  };

  useEffect(() => {
    setOverwriteWarning([]);
    if (task) {
      const initialProjectIds = getTaskProjectIds(task);
      setTitle(task.title);
      setStatus(task.status);
      setNotes(task.notes || '');
      setSize(task.size || 'm');
      setComplexity(task.complexity || 'medium');
      setPriority(task.priority || 'normal');
      setBlocked(Boolean(task.blocked));
      // Empty dates are an intentional unscheduled state; keep them empty on reopen.
      setStartDate(task.startDate || '');
      setEndDate(task.endDate || '');
      setProjectIds(initialProjectIds);
      setSwimlaneId(task.swimlaneId || (initialProjectIds[0] || NO_TIMELINE_VALUE));
      setMilestoneId(
        readModel?.tasksById.get(task.id)?.milestone?.id
          || getMilestoneForTask(task, milestones)?.id
          || NO_MILESTONE_VALUE
      );
      setDependencyIds(Array.isArray(task.dependencyIds) ? task.dependencyIds : []);
      setAssigneeId(task.assigneeId || 'unassigned');
      setCollaboration(task.collaboration);
      setAssignmentSourceToken(getAssignmentSourceToken(task));
      setAttachments(Array.isArray(task.attachments) ? task.attachments : []);
      setRepositoryFolder(task.repositoryFolder || '');
    } else {
      const initialProjectIds = defaultSwimlaneId ? [defaultSwimlaneId] : [];
      setTitle('');
      setStatus(defaultStatus || 'open');
      setNotes('');
      setSize('m');
      setComplexity('medium');
      setPriority('normal');
      setBlocked(false);
      setProjectIds(initialProjectIds);
      setSwimlaneId(defaultSwimlaneId || NO_TIMELINE_VALUE);
      setMilestoneId(NO_MILESTONE_VALUE);
      setDependencyIds([]);
      setAssigneeId(defaultAssigneeId || 'unassigned');
      setCollaboration(undefined);
      setAssignmentSourceToken('');
      setAttachments([]);
      setRepositoryFolder('');
      
      if (defaultDate) {
        const dateStr = toLocalISODate(defaultDate);
        setStartDate(dateStr);
        const endDateObj = defaultEndDate || new Date(defaultDate);
        setEndDate(toLocalISODate(endDateObj));
      } else {
        setStartDate(todayISO);
        setEndDate(todayISO);
      }
    }
  }, [isOpen, task?.id]);

  useEffect(() => {
    let isMounted = true;
    const verify = window.electron?.attachments?.verify;

    if (!verify || attachments.length === 0) {
      setAttachmentAvailabilityByPath({});
      return;
    }

    Promise.all(
      attachments.map(async attachment => {
        const result = await verify(attachment.path).catch(() => null);
        return [attachment.path, Boolean(result?.exists)] as const;
      })
    ).then(results => {
      if (!isMounted) return;
      setAttachmentAvailabilityByPath(Object.fromEntries(results));
    });

    return () => {
      isMounted = false;
    };
  }, [attachments]);

  useEffect(() => {
    if (milestoneId === NO_MILESTONE_VALUE) return;
    if (!availableMilestones.some(milestone => milestone.id === milestoneId)) {
      setMilestoneId(NO_MILESTONE_VALUE);
    }
  }, [availableMilestones, milestoneId]);

  useEffect(() => {
    if (milestoneId === NO_MILESTONE_VALUE) {
      setDependencyIds([]);
      return;
    }

    const candidateIds = new Set(dependencyCandidates.map(candidate => candidate.id));
    setDependencyIds(previousIds => previousIds.filter(dependencyId => candidateIds.has(dependencyId)));
  }, [dependencyCandidates, milestoneId]);

  const toggleDependency = (dependencyId: string) => {
    if (wouldCreateTaskDependencyCycle(dependencyId)) return;
    setDependencyIds(previousIds =>
      previousIds.includes(dependencyId)
        ? previousIds.filter(id => id !== dependencyId)
        : [...previousIds, dependencyId]
    );
  };

  const handleAddAttachments = async () => {
    const { added, linkedInstead } = await pickAttachments(attachments);
    if (added.length > 0) setAttachments(previousAttachments => [...previousAttachments, ...added]);
    showLinkedInstead(linkedInstead);
  };

  const handleRemoveAttachment = (attachmentId: string) => {
    setAttachments(previousAttachments => previousAttachments.filter(attachment => attachment.id !== attachmentId));
  };

  const buildTaskData = (): Partial<Task> => {
    const taskData: Partial<Task> = {
      ...(task && { id: task.id }),
      title: title.trim(),
      status,
      notes: normalizeTaskNotesForSave(notes),
      size,
      complexity,
      priority,
      blocked,
      projectIds,
      swimlaneOnly: projectIds.length === 0 || swimlaneId === NO_TIMELINE_VALUE,
      swimlaneId: swimlaneId === NO_TIMELINE_VALUE ? undefined : swimlaneId,
      project: projectIds
        .map(id => swimlanes.find(s => s.id === id)?.name)
        .filter(Boolean)
        .join(', ') || undefined,
      assigneeId: assigneeId === 'unassigned' ? undefined : assigneeId,
      collaboration,
      milestoneId: milestoneId === NO_MILESTONE_VALUE ? undefined : milestoneId,
      dependencyIds: milestoneId === NO_MILESTONE_VALUE ? [] : dependencyIds,
      attachments,
      repositoryFolder: repositoryFolder.trim() || undefined,
    };

    return Object.assign(taskData, normalizeTaskDateRangeForSave(startDate, endDate));
  };

  const handleSave = () => {
    if (!title.trim() || hasInvalidDateRange || isSaveBlockedByAssignment) return;

    const edited = getEditedTaskFields(buildTaskData(), task);
    const overwritten = task && currentPersistedTask ? getOverwrittenTaskFields(edited, task, currentPersistedTask) : [];
    // The first press explains what would be replaced; pressing Save again confirms it.
    if (overwritten.length > 0 && JSON.stringify(overwritten) !== JSON.stringify(overwriteWarning)) {
      setOverwriteWarning(overwritten);
      return;
    }

    onSave(edited);
    onClose();
  };

  const handleDelete = () => {
    if (task && onDelete) {
      onDelete(task.id);
      onClose();
    }
  };

  const editNavGroups = useMemo(
    () => [
      {
        label: 'Task Details',
        items: [
          { id: 'task-edit-basic', label: 'Basics', icon: BasicInfoIcon },
          { id: 'task-edit-roadmap', label: 'Dependencies', icon: NodesIcon },
          { id: 'task-edit-description', label: 'Description', icon: DescriptionIcon },
          ...(task ? [{ id: 'task-context-history', label: 'Task history', icon: FileText }] : []),
          { id: 'task-edit-attachments', label: 'Attachments', icon: AttachmentIcon },
        ],
      },
    ],
    [task]
  );
  const selectedProjectChips = selectedProjects.slice(0, 2);
  const remainingSelectedProjectCount = selectedProjects.length - selectedProjectChips.length;
  const selectedPriorityIcon = TASK_PRIORITY_ICONS[priority];

  return (
    <Dialog open={isOpen} onOpenChange={nextOpen => {
      if (!nextOpen && !isAssignmentOpen) onClose();
    }}>
      <DialogSurface
        tint="none"
        aria-describedby={undefined}
        className="flex h-[min(920px,calc(100vh-2rem))] min-h-0 w-[min(837px,calc(100vw-2rem))] max-w-[calc(100vw-2rem)] flex-col gap-0 overflow-hidden rounded-smooth-[24px] border-0 bg-card p-2 shadow-[0_2px_8px_rgba(0,0,0,0.10),0_-6px_12px_rgba(0,0,0,0.10),0_14px_28px_rgba(0,0,0,0.10)] sm:max-w-none"
      >
        <DialogTitle className="sr-only">{task ? 'Edit task' : 'New task'}</DialogTitle>
        <DialogDescription className="sr-only">
          {task ? 'Change anything you need, then update.' : 'Only the name is needed. You can add the rest later.'}
        </DialogDescription>
        <AnchoredPanel
          className="h-auto min-h-0 flex-1"
          contentClassName="space-y-8"
          title={task ? 'Edit task' : 'New task'}
          description={task ? 'Change anything you need, then update.' : 'Only the name is needed. You can add the rest later.'}
          navGroups={editNavGroups}
          footer={(
            <div className="flex min-w-0 flex-wrap items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                {task && onDelete && (
                  <Button
                    type="button"
                    variant="destructive-subtle"
                    onClick={handleDelete}
                  >
                    <Trash2 className="size-4" />
                    Delete
                  </Button>
                )}
              </div>
              {overwriteWarning.length > 0 && (
                <p role="alert" className="flex min-w-0 items-start gap-1.5 text-xs leading-4 text-[light-dark(#b45309,var(--omvra-color-feedback-warning))]">
                  <AlertTriangle aria-hidden="true" className="mt-0.5 size-3 shrink-0" />
                  <span>{describeTaskFields(overwriteWarning)} changed while you were editing. Update again to replace the newer version, or cancel to keep it.</span>
                </p>
              )}
              <div className="flex w-full shrink-0 items-center justify-end gap-3 sm:w-auto">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={onClose}
                >
                  Cancel
                </Button>
                <Button variant={task ? 'confirm' : 'primary'}
                  type="button"
                  size="sm"
                  onClick={handleSave}
                  disabled={!title.trim() || hasInvalidDateRange || isSaveBlockedByAssignment}
                >
                  <RefreshCw className="size-4" />
                  {task ? 'Update' : 'Create'}
                </Button>
              </div>
            </div>
          )}
        >
          <AnchoredPanelSection
            id="task-edit-basic"
            title="Basics"
          >
            <div className="space-y-5">
              <div className="grid grid-cols-1 gap-x-2 gap-y-5 md:grid-cols-[minmax(0,1fr)_208px]">
                <div className="space-y-1">
                  <Label htmlFor="title">Task name</Label>
                  <Input
                    id="title"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder=""
                    autoFocus
                  />
                </div>

                <div className="space-y-1">
                  <Label htmlFor="status">Status</Label>
                  <Select value={status} onValueChange={(value) => setStatus(value as TaskStatus)}>
                    <SelectTrigger id="status" title={statusColumns?.find(column => column.id === status)?.title}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {statusColumns && statusColumns.length > 0 ? (
                        statusColumns.map(col => (
                          <SelectItem key={col.id} value={col.id}>
                            {col.title}
                          </SelectItem>
                        ))
                      ) : (
                        <>
                          <SelectItem value="open">Open</SelectItem>
                          <SelectItem value="in-progress">In Progress</SelectItem>
                          <SelectItem value="under-review">Under Review</SelectItem>
                          <SelectItem value="done">Done</SelectItem>
                        </>
                      )}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="space-y-1">
                <div className="grid grid-cols-1 gap-x-2 gap-y-5 md:grid-cols-2">
                  <TaskDateSelectField
                    id="startDate"
                    label="Start date"
                    value={startDate}
                    onChange={(nextStart) => {
                      setStartDate(nextStart);
                      if (endDate && nextStart && endDate < nextStart) {
                        setEndDate(nextStart);
                      }
                    }}
                  />

                  <div>
                    <TaskDateSelectField
                      id="endDate"
                      label="End date"
                      value={endDate}
                      min={startDate || undefined}
                      onChange={(nextEnd) => {
                        if (startDate && nextEnd && nextEnd < startDate) {
                          setEndDate(startDate);
                          return;
                        }
                        setEndDate(nextEnd);
                      }}
                    />
                    {hasInvalidDateRange && (
                      <p className="mt-1 text-xs text-red-600">The end date is before the start date.</p>
                    )}
                  </div>
                </div>

                <div className="flex min-h-6 items-center justify-between gap-2">
                  <p className="text-xs leading-4 text-[var(--omvra-color-text-secondary)]" aria-live="polite">
                    {isUnscheduled ? 'Unscheduled. This task stays off the Timeline until it has dates.' : ''}
                  </p>
                  {!isUnscheduled && (
                    <Button
                      type="button"
                      variant="link"
                      onClick={() => {
                        setStartDate('');
                        setEndDate('');
                        // The button unmounts once dates are empty; keep keyboard focus in the date group.
                        document.getElementById('startDate-trigger')?.focus();
                      }}
                    >
                      Clear dates
                    </Button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-x-2 gap-y-5 md:grid-cols-[minmax(0,1fr)_72px_120px_72px]">
                <div className="space-y-1">
                  <Label htmlFor="task-priority">Priority</Label>
                  <Select value={priority} onValueChange={(value) => setPriority(value as TaskPriority)}>
                    <SelectTrigger id="task-priority" className="relative pl-8">
                      <img
                        src={selectedPriorityIcon.src}
                        alt=""
                        aria-hidden="true"
                        className="absolute left-2 top-1/2 size-4 -translate-y-1/2"
                      />
                      <span className="min-w-0 flex-1 truncate">{selectedPriorityIcon.display}</span>
                    </SelectTrigger>
                    <SelectContent>
                      {(Object.keys(TASK_PRIORITY_ICONS) as TaskPriority[]).map(priorityValue => (
                        <SelectItem key={priorityValue} value={priorityValue}>
                          <span className="flex items-center gap-2">
                            <img
                              src={TASK_PRIORITY_ICONS[priorityValue].src}
                              alt=""
                              aria-hidden="true"
                              className="size-4"
                            />
                            {TASK_PRIORITY_ICONS[priorityValue].display}
                          </span>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1">
                  <Label htmlFor="task-size">Size</Label>
                  <Select value={size} onValueChange={(value) => setSize(value as TaskSize)}>
                    <SelectTrigger id="task-size">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="xs">XS</SelectItem>
                      <SelectItem value="s">S</SelectItem>
                      <SelectItem value="m">M</SelectItem>
                      <SelectItem value="l">L</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1">
                  <Label htmlFor="task-complexity">Complexity</Label>
                  <Select value={complexity} onValueChange={(value) => setComplexity(value as TaskComplexity)}>
                    <SelectTrigger id="task-complexity">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="routine">Routine</SelectItem>
                      <SelectItem value="medium">Medium</SelectItem>
                      <SelectItem value="hard">Hard</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1">
                  <Label htmlFor="task-blocked">Blocked</Label>
                  <Select value={blocked ? 'yes' : 'no'} onValueChange={(value) => setBlocked(value === 'yes')}>
                    <SelectTrigger id="task-blocked">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="no">No</SelectItem>
                      <SelectItem value="yes">Yes</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <TaskAssignmentPopover
                value={{
                  assigneeId: assigneeId === 'unassigned' ? undefined : assigneeId,
                  collaboration,
                }}
                people={people}
                onApply={assignment => {
                  setAssigneeId(assignment.assigneeId ?? 'unassigned');
                  setCollaboration(assignment.collaboration);
                }}
                onOpenChange={setIsAssignmentOpen}
                conflictMessage={hasAssignmentConflict ? 'The assignment changed while you were editing. Reload it before changing it.' : undefined}
                onReload={currentPersistedTask ? () => {
                  setAssigneeId(currentPersistedTask.assigneeId ?? 'unassigned');
                  setCollaboration(currentPersistedTask.collaboration);
                  setAssignmentSourceToken(currentAssignmentSourceToken);
                } : undefined}
              />

              <div className="grid grid-cols-1 gap-x-2 gap-y-5 md:grid-cols-[minmax(0,1fr)_200px]">
                <div className="space-y-1">
                  <Label htmlFor="project-search">Find a project:</Label>
                  <div className="relative">
                    <MagnifierIcon className="pointer-events-none absolute left-2 top-1/2 z-10 size-[18px] -translate-y-1/2" />
                    <Input
                      type="search"
                      id="project-search"
                      value={projectSearchQuery}
                      onChange={(event) => setProjectSearchQuery(event.target.value)}
                      placeholder="Search projects..."
                      className="pl-8"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <Label htmlFor="swimlane">Project on the Timeline</Label>
                  <Select value={swimlaneId} onValueChange={setSwimlaneId}>
                    <SelectTrigger
                      id="swimlane"
                      disabled={projectIds.length === 0}
                    >
                      <SelectValue placeholder={projectIds.length ? 'Select project' : 'No project selected'} />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={NO_TIMELINE_VALUE}>Not on the Timeline</SelectItem>
                      {projectIds.map(projectId => {
                        const project = swimlanes.find(swimlane => swimlane.id === projectId);
                        if (!project) return null;
                        return (
                          <SelectItem key={project.id} value={project.id}>
                            {project.name}
                          </SelectItem>
                        );
                      })}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <FeatheredScrollList
                className="omvra-surface max-h-36"
                scrollClassName="max-h-36"
              >
                {filteredSwimlanes.length > 0 ? (
                  filteredSwimlanes.map(swimlane => {
                    const isChecked = projectIds.includes(swimlane.id);
                    return (
                      <label
                        key={swimlane.id}
                        className="flex h-10 cursor-pointer items-center gap-2 border-b border-ink/[0.06] px-3 last:border-b-0 hover:bg-[#71717a]/5"
                      >
                        <TaskCheckboxControl
                          checked={isChecked}
                          onCheckedChange={(checked) => {
                            setProjectIds(prev => {
                              const next = checked
                                ? [...new Set([...prev, swimlane.id])]
                                : prev.filter(id => id !== swimlane.id);

                              setSwimlaneId(current => {
                                if (current !== NO_TIMELINE_VALUE && !next.includes(current)) {
                                  return next[0] || NO_TIMELINE_VALUE;
                                }
                                return current;
                              });

                              return next;
                            });
                          }}
                        />
                        <FolderIcon className="size-4 shrink-0 text-[var(--omvra-color-text-secondary)]" />
                        <span className="min-w-0 flex-1 truncate text-sm font-medium text-[light-dark(#3f3f46,var(--omvra-color-text-body))]">{swimlane.name}</span>
                      </label>
                    );
                  })
                ) : (
                  <EmptyStateCard compact {...noSearchMatch('projects', projectSearchQuery)} onAction={() => setProjectSearchQuery('')} />
                )}
              </FeatheredScrollList>

              <div className="flex min-h-6 flex-wrap items-center gap-1.5 text-xs font-medium text-[var(--omvra-color-text-secondary)]">
                <span>Projects:</span>
                {selectedProjectChips.length > 0 ? (
                  <>
                    {selectedProjectChips.map(project => (
                      <Badge
                        key={project.id}
                        variant="outline"
                        className="max-w-[180px]"
                        title={project.name}
                      >
                        <span className="truncate">{project.name}</span>
                      </Badge>
                    ))}
                    {remainingSelectedProjectCount > 0 && (
                      <Badge
                        variant="outline"
                      >
                        {remainingSelectedProjectCount} More
                      </Badge>
                    )}
                  </>
                ) : (
                  <span className="text-[var(--omvra-color-text-muted)]">None</span>
                )}
              </div>
            </div>
          </AnchoredPanelSection>

          <AnchoredPanelSection id="task-edit-execution" title="For agents">
            <div className="space-y-1">
              <Label htmlFor="task-repository-folder">Folder for this task</Label>
              <Input
                id="task-repository-folder"
                value={repositoryFolder}
                onChange={(event) => setRepositoryFolder(event.target.value)}
                placeholder="Use the project’s folder"
              />
              <LinkFolderAgain record={task} folder={repositoryFolder} />
              <p className="text-xs leading-4 text-[var(--omvra-color-text-secondary)]">Agents work in this folder instead of the project’s own.</p>
            </div>
          </AnchoredPanelSection>

          <AnchoredPanelSection
            id="task-edit-roadmap"
            title="Dependencies"
          >
            <TaskDependenciesSection
              milestoneSelected={milestoneId !== NO_MILESTONE_VALUE}
              milestoneControl={(
                <div className="space-y-1">
                  <Label htmlFor="roadmap-milestone">Milestone</Label>
                  <Select
                    value={milestoneId}
                    onValueChange={setMilestoneId}
                    disabled={availableMilestones.length === 0}
                  >
                    <SelectTrigger id="roadmap-milestone">
                      <SelectValue placeholder={availableMilestones.length ? 'Select milestone' : 'No matching milestones'} />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={NO_MILESTONE_VALUE}>No milestone</SelectItem>
                      {availableMilestones.map(milestone => (
                        <SelectItem key={milestone.id} value={milestone.id}>
                          {milestone.title}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
              dependencyCandidates={dependencyCandidates}
              dependencyIds={dependencyIds}
              statusColumns={statusColumns || []}
              taskTitle={title}
              wouldCreateDependencyCycle={wouldCreateTaskDependencyCycle}
              onToggleDependency={toggleDependency}
            />
            {(() => {
              const column = statusColumns?.find(item => item.id === status);
              const defaults = getDefaultColumnSemantics(status);
              const roadmapStage = column?.roadmapStage ?? defaults.roadmapStage;
              const loadClassification = column?.loadClassification ?? defaults.loadClassification;
              return (
                <div className="mt-3 rounded-xl border border-ink/5 bg-[light-dark(#f7f7f8,var(--omvra-color-surface-subtle))] px-3 py-2 text-xs leading-5 text-[var(--omvra-color-text-secondary)]">
                  <div className="font-medium text-[var(--omvra-color-text-body)]">From “{column?.title ?? status}”</div>
                  <div>Milestones: {ROADMAP_STAGES.find(item => item.value === roadmapStage)?.label}</div>
                  <div>Load: {LOAD_CLASSIFICATIONS.find(item => item.value === loadClassification)?.label}</div>
                </div>
              );
            })()}
          </AnchoredPanelSection>

          <AnchoredPanelSection
            id="task-edit-description"
            title="Description"
          >
            <div className="space-y-2">
              <div className="flex items-baseline justify-between">
                <Label htmlFor="notes">Notes and details</Label>
                <p className="hidden text-xs text-[var(--omvra-color-text-muted)] md:block">
                  {task ? 'Change anything you need, then update.' : 'Only the name is needed. You can add the rest later.'}
                </p>
              </div>
              <Textarea className="min-h-[125px] resize-y"
                id="notes"
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                placeholder="Write anything that helps. Markdown works too."
              />
            </div>
          </AnchoredPanelSection>

          {task && (
            <TaskContextHistorySection
              taskId={task.id}
              expectedRevision={task.__mcpRevision || 0}
            />
          )}

          <AnchoredPanelSection
            id="task-edit-attachments"
            title="Attachments"
          >
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <Label>Attachments</Label>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleAddAttachments}
                  disabled={!window.electron?.attachments?.pick}
                >
                  <AttachmentIcon className="size-4" />
                  Add files
                </Button>
              </div>

              {attachments.length > 0 ? (
                <div className="max-h-72 space-y-1 overflow-y-auto rounded-xl border border-[#71717a]/10 bg-card p-2">
                  {attachments.map(attachment => {
                    const sizeLabel = formatAttachmentSize(attachment.size);
                    const isMissing = attachmentAvailabilityByPath[attachment.path] === false;
                    return (
                      <div
                        key={attachment.id}
                        className={`flex items-center justify-between gap-3 rounded-lg border px-3 py-3 ${
                          isMissing ? 'border-red-100 bg-red-50' : 'border-gray-100 bg-gray-50'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex min-w-0 items-center gap-2">
                            <div className="truncate text-xs font-medium text-[var(--omvra-color-text-secondary)]">{attachment.name}</div>
                            {isMissing && (
                              <span className="omvra-pill omvra-tone-danger">
                                <AlertTriangle className="size-3" />
                                Missing
                              </span>
                            )}
                          </div>
                          <div className={`truncate text-[11px] ${isMissing ? 'text-red-600' : 'text-[var(--omvra-color-text-muted)]'}`}>
                            {[!isMissing && sizeLabel, getAttachmentPlace(attachment.path, isMissing), !isWorkspaceAttachment(attachment.path) && attachment.path].filter(Boolean).join(' · ')}
                          </div>
                        </div>
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => handleRemoveAttachment(attachment.id)}
                          className="shrink-0"
                          aria-label={`Remove ${attachment.name}`}
                        >
                          <Trash2 className="size-4" />
                        </Button>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <EmptyStateCard compact {...EMPTY_STATES.taskFilesEditor} />
              )}
            </div>
          </AnchoredPanelSection>
        </AnchoredPanel>
      </DialogSurface>
    </Dialog>
  );
}

interface TaskDateSelectFieldProps {
  id: string;
  label: string;
  value: string;
  min?: string;
  onChange: (value: string) => void;
}

function TaskDateSelectField({ id, label, value, min, onChange }: TaskDateSelectFieldProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  const openDatePicker = () => {
    const input = inputRef.current;
    if (!input) return;

    if (typeof input.showPicker === 'function') {
      input.showPicker();
      return;
    }

    input.focus();
    input.click();
  };

  return (
    <div className="space-y-1">
      <Label htmlFor={id}>{label}</Label>
      <div
        id={`${id}-trigger`}
        role="button"
        tabIndex={0}
        aria-label={label.replace(':', '')}
        className={`${taskEditIconSelectClassName} cursor-pointer`}
        onClick={openDatePicker}
        onKeyDown={(event) => {
          if (event.key !== 'Enter' && event.key !== ' ') return;
          event.preventDefault();
          openDatePicker();
        }}
      >
        <CalendarIcon className="pointer-events-none absolute left-2 top-1/2 size-4 -translate-y-1/2 text-[var(--omvra-color-text-secondary)]" />
        <span className="min-w-0 flex-1 truncate text-[var(--omvra-color-text-secondary)]">
          {formatTaskDateDisplay(value) || 'No date'}
        </span>
        <ChevronsUpDown className="pointer-events-none absolute right-2.5 top-1/2 size-4 -translate-y-1/2 text-[var(--omvra-color-text-secondary)]" />
        <input
          ref={inputRef}
          id={id}
          type="date"
          value={value}
          min={min}
          onChange={(event) => onChange(event.target.value)}
          tabIndex={-1}
          className="pointer-events-none absolute inset-0 opacity-0"
          aria-label={label.replace(':', '')}
        />
      </div>
    </div>
  );
}
