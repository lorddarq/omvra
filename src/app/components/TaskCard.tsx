import { Button } from './ui/button';
import React, { memo } from 'react';
import { TaskPriority } from '../types';
import { extractTaskCardContent } from '../utils/taskNotes';
import { AgentWorkGlow } from './AgentWorkGlow';
import { TASK_PRIORITY_ICONS } from './taskPriorityIcons';

const VISIBLE_PROJECT_COUNT = 2;

interface TaskCardProps {
  /** Set where the card stands for a real task, so it can show that an agent is working on it. */
  taskId?: string;
  title: string;
  notes?: string;
  color?: string;
  project?: string;
  priority?: TaskPriority;
  orchestratorName?: string;
  contributorCount?: number;
  onClick?: () => void;
  onEdit?: () => void;
}

function TaskCardComponent({ taskId, title, notes, color, project, priority = 'normal', orchestratorName, contributorCount = 0, onClick, onEdit }: TaskCardProps) {
  const projectLabels = project
    ? project.split(',').map(label => label.trim()).filter(Boolean)
    : [];
  const priorityIcon = TASK_PRIORITY_ICONS[priority];
  const { bodyPreview, checklistItems } = extractTaskCardContent(notes);
  const checklistPreview = checklistItems.slice(0, 3);
  const remainingChecklistCount = Math.max(0, checklistItems.length - checklistPreview.length);
  const visibleProjectLabels = projectLabels.slice(0, VISIBLE_PROJECT_COUNT);
  const remainingProjectCount = Math.max(0, projectLabels.length - visibleProjectLabels.length);

  return (
    <div
      onClick={(e) => { e.stopPropagation(); onClick?.(); }}
      // A group rather than a button, because the card holds its own Edit button.
      {...(onClick ? {
        tabIndex: 0,
        role: 'group',
        'aria-label': `${title}. Press Enter to open`,
        onKeyDown: (e: React.KeyboardEvent) => {
          if (e.key !== 'Enter' || e.target !== e.currentTarget) return;
          e.preventDefault();
          onClick();
        },
      } : {})}
      className="kanban-task-card-ui"
      data-priority={priority}
    >
      <div className="kanban-task-header">
        <img src={priorityIcon.src} alt="" aria-hidden="true" className="size-4 shrink-0" />
        <p className="kanban-task-title-ui truncate-anywhere">{title}</p>
        {onEdit && (
          <Button variant="link" className="kanban-task-edit-button"
            onClick={(e) => { e.stopPropagation(); onEdit(); }}
            aria-label="Edit task"
          >
            Edit
          </Button>
        )}
      </div>

      {bodyPreview && <p className="kanban-task-description-ui">{bodyPreview}</p>}

      {checklistPreview.length > 0 && (
        <div className="kanban-task-checklist-preview">
          <div className="kanban-task-section-label">Checklist</div>
          <div className="space-y-1">
            {checklistPreview.map((item, idx) => (
              <label key={`${item.text}-${idx}`} className="kanban-task-checklist-item" data-done={item.checked || undefined}>
                <span
                  className="omvra-checkbox"
                  data-state={item.checked ? 'checked' : 'unchecked'}
                  aria-hidden="true"
                />
                <span className="truncate-anywhere">{item.text}</span>
              </label>
            ))}
          </div>
          {remainingChecklistCount > 0 && (
            <div className="kanban-task-more-count">{remainingChecklistCount} more</div>
          )}
        </div>
      )}

      {orchestratorName && (
        <div className="kanban-task-owner">
          <span className="min-w-0 flex-1 truncate" title={orchestratorName}>{orchestratorName}</span>
          {contributorCount > 0 && (
            <span
              className="kanban-task-project-pill"
              aria-label={`${contributorCount} ${contributorCount === 1 ? 'contributor' : 'contributors'}`}
            >
              +{contributorCount}
            </span>
          )}
        </div>
      )}

      {projectLabels.length > 0 && (
        <div className="kanban-task-project-list" role="group" aria-label="Projects">
          {visibleProjectLabels.map(label => (
            <span key={label} className="kanban-task-project-pill" title={label}>{label}</span>
          ))}
          {remainingProjectCount > 0 && (
            <span className="kanban-task-project-pill">{remainingProjectCount} more</span>
          )}
        </div>
      )}
      {taskId && <AgentWorkGlow workKey={`task:${taskId}`} showsAgent />}
    </div>
  );
}

export const TaskCard = memo(TaskCardComponent);
