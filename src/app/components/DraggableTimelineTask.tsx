import { useRef, useState } from 'react';
import { useDrag } from 'react-dnd';
import { Play, Trash2 } from 'lucide-react';
import { Task } from '../types';
import type { TimelineKeyboardDateAction } from '../utils/date';
import { AgentWorkGlow } from './AgentWorkGlow';
import { PenWritingIcon } from './icons/PenWritingIcon';
import { FilesCopyIcon } from './icons/FilesCopyIcon';
import { useAgentSessionLauncher } from './AgentSessionSupervisor';
import { TASK_PRIORITY_ICONS } from './taskPriorityIcons';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger,
} from './ui/context-menu';

const TIMELINE_TASK_TYPE = 'TIMELINE_TASK';

interface DraggableTimelineTaskProps {
  task: Task;
  getTaskColor: (status: string) => { className?: string; style?: React.CSSProperties; textClass?: string };
  handleResizeStart: (e: React.MouseEvent, task: Task, edge: 'start' | 'end') => void;
  onTaskClick: (task: Task) => void;
  onTaskEdit: (task: Task) => void;
  onTaskDelete: (taskId: string) => void;
  onTaskDuplicate: (task: Task) => void;
  repositoryFolder?: string;
  resizingTaskId: string | null;
  statusLabel: string;
  onKeyboardDateChange?: (task: Task, action: TimelineKeyboardDateAction, direction: -1 | 1) => void;
}

export function DraggableTimelineTask({
  task,
  getTaskColor,
  handleResizeStart,
  onTaskClick,
  onTaskEdit,
  onTaskDelete,
  onTaskDuplicate,
  repositoryFolder,
  resizingTaskId,
  statusLabel,
  onKeyboardDateChange,
}: DraggableTimelineTaskProps) {
  const ref = useRef<HTMLDivElement>(null);
  const dragHandleRef = useRef<HTMLDivElement>(null);
  const [contextMenuOpen, setContextMenuOpen] = useState(false);
  const { requestTask } = useAgentSessionLauncher();
  const mouseDownPos = useRef<{ x: number; y: number } | null>(null);
  const dragOffsetXRef = useRef(0);

  const [{ isDragging }, drag] = useDrag({
    type: TIMELINE_TASK_TYPE,
    item: () => ({
      type: TIMELINE_TASK_TYPE,
      task,
      dragOffsetX: dragOffsetXRef.current,
    }),
    canDrag: () => !resizingTaskId, // disable dragging while any task is being resized
    collect: (monitor) => ({
      isDragging: monitor.isDragging(),
    }),
  });

  drag(dragHandleRef);

  const color = getTaskColor(task.status);
  const backgroundClass = color.className ?? '';
  const textClass = color.textClass ?? 'text-white';
  const priorityIcon = TASK_PRIORITY_ICONS[task.priority || 'normal'] ?? TASK_PRIORITY_ICONS.normal;

  function handleMouseDown(e: React.MouseEvent) {
    if (e.button !== 0) return;
    mouseDownPos.current = { x: e.clientX, y: e.clientY };
    const rect = ref.current?.getBoundingClientRect();
    dragOffsetXRef.current = rect ? e.clientX - rect.left : 0;
  }

  function handleMouseUp(e: React.MouseEvent) {
    if (e.button !== 0) return;
    if (!mouseDownPos.current) return;
    
    const dx = Math.abs(e.clientX - mouseDownPos.current.x);
    const dy = Math.abs(e.clientY - mouseDownPos.current.y);
    
    // If mouse didn't move much (< 5px), treat it as a click
    if (dx < 5 && dy < 5) {
      onTaskClick(task);
    }
    
    mouseDownPos.current = null;
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLDivElement>) {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onTaskClick(task);
      return;
    }
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    const action: TimelineKeyboardDateAction = e.altKey
      ? 'resize-start'
      : e.shiftKey
        ? 'resize-end'
        : 'move';
    onKeyboardDateChange?.(task, action, e.key === 'ArrowLeft' ? -1 : 1);
  }

  const isResizing = resizingTaskId === task.id;
  const startDateLabel = task.startDate || 'unscheduled';
  const endDateLabel = task.endDate || task.startDate || 'unscheduled';
  const accessibleLabel = `${task.title}. Status: ${statusLabel}. Dates: ${startDateLabel} to ${endDateLabel}. Priority: ${task.priority || 'normal'}. Arrow keys move; Alt plus Arrow resizes the start; Shift plus Arrow resizes the end.`;

  function handleEditFromContextMenu() {
    setContextMenuOpen(false);
    window.setTimeout(() => onTaskEdit(task), 0);
  }

  return (
    <>
      <ContextMenu open={contextMenuOpen} onOpenChange={setContextMenuOpen}>
      <ContextMenuTrigger asChild>
        <div
          ref={ref}
          role="button"
          tabIndex={0}
          aria-label={accessibleLabel}
          className={`timeline-task-bar ${backgroundClass} ${textClass} ${
            isResizing ? 'is-resizing z-10' : ''
          } ${isDragging ? 'is-dragging opacity-0' : ''}`}
          style={color.style}
          onMouseDown={handleMouseDown}
          onMouseUp={handleMouseUp}
          onKeyDown={handleKeyDown}
        >
      <AgentWorkGlow look="task" workKey={`task:${task.id}`} textClass={textClass} />
      {/* Left resize handle */}
      <div
        aria-hidden="true"
        className="timeline-task-resize-grip" data-edge="start"
        onMouseDown={(e) => {
          e.preventDefault();
          e.stopPropagation();
          handleResizeStart(e, task, 'start');
        }}
      >
        <span className="timeline-task-resize-grip-indicator" />
      </div>

      <div ref={dragHandleRef} className="flex h-full min-w-0 flex-1 items-center">
        <span className="timeline-task-label">
          <span className="timeline-task-priority shrink-0">
            <img src={priorityIcon.src} alt="" aria-hidden="true" className="size-4" />
          </span>
          <span className="truncate flex-1 text-left">{task.title}</span>
        </span>
      </div>

      {/* Right resize handle */}
      <div
        aria-hidden="true"
        className="timeline-task-resize-grip" data-edge="end"
        onMouseDown={(e) => {
          e.preventDefault();
          e.stopPropagation();
          handleResizeStart(e, task, 'end');
        }}
      >
        <span className="timeline-task-resize-grip-indicator" />
      </div>
        </div>
      </ContextMenuTrigger>
      <ContextMenuContent aria-label={`Actions for ${task.title}`}>
        <ContextMenuItem onSelect={handleEditFromContextMenu}>
          <PenWritingIcon />
          Edit
        </ContextMenuItem>
        <ContextMenuItem onSelect={() => requestTask(task, { repositoryFolder })}>
          <Play />
          Start work
        </ContextMenuItem>
        <ContextMenuItem variant="destructive" onSelect={() => onTaskDelete(task.id)}>
          <Trash2 />
          Delete
        </ContextMenuItem>
        <ContextMenuItem onSelect={() => onTaskDuplicate(task)}>
          <FilesCopyIcon />
          Duplicate
        </ContextMenuItem>
      </ContextMenuContent>
      </ContextMenu>
    </>
  );
}

export { TIMELINE_TASK_TYPE };
