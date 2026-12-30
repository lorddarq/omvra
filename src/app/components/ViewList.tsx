// Parts shared by the views with a list next to a card: People, Projects and Agents.
import { useState, type KeyboardEvent, type ReactNode } from 'react';
import type { Task } from '../types';
import { formatShortDate } from '../utils/date';
import { AgentWorkGlow } from './AgentWorkGlow';
import { DropdownChevron } from './icons/DropdownChevron';
import { TASK_PRIORITY_ICONS } from './taskPriorityIcons';
import { Button } from './ui/button';

/** Up and down go through the rows of the list, across its groups. */
export function moveInList(event: KeyboardEvent<HTMLElement>, rowClass = 'people-person') {
  if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
  const rows = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>(`button.${rowClass}`));
  const index = rows.indexOf(document.activeElement as HTMLButtonElement);
  const next = rows[index + (event.key === 'ArrowDown' ? 1 : -1)];
  if (index === -1 || !next) return;
  event.preventDefault();
  next.focus();
}

export function TaskGroup({ label, count, note, startsClosed = false, footer, children }: { label: string; count: number; note?: string; startsClosed?: boolean; footer?: ReactNode; children: ReactNode }) {
  const [isOpen, setIsOpen] = useState(!startsClosed);
  return (
    <section aria-label={label}>
      <h3>
        <button type="button" className="people-group-toggle" aria-expanded={isOpen} onClick={() => setIsOpen(!isOpen)}>
          <DropdownChevron className="people-group-chevron" />
          {label} <span>{count}{note && ` · ${note}`}</span>
        </button>
      </h3>
      {isOpen && <ul className="people-group-tasks">{children}</ul>}
      {isOpen && footer}
    </section>
  );
}

interface TaskListRowProps {
  task: Task;
  milestone?: string;
  isLate: boolean;
  /** Says why, for the pointer and screen readers. */
  lateReason?: string;
  /** Who leads it, where that is not clear from the page. */
  owner?: ReactNode;
  onTaskClick: (task: Task) => void;
  onAssign?: () => void;
  /** Lights up while an agent is working on it. */
  showsAgentWork?: boolean;
}

export function TaskListRow({ task, milestone, isLate, lateReason, owner, onTaskClick, onAssign, showsAgentWork }: TaskListRowProps) {
  const priority = TASK_PRIORITY_ICONS[task.priority ?? 'normal'];
  return (
    <li className="people-task">
      {showsAgentWork && <AgentWorkGlow look="task" workKey={`task:${task.id}`} />}
      <img src={priority.src} alt={priority.label} className="size-[18px] shrink-0" />
      {/* Covers the whole row, so there is one button for it. */}
      <button type="button" className="people-task-title" title={task.title} onClick={() => onTaskClick(task)}>{task.title}</button>
      {task.archived && <span className="people-pill">Archived</span>}
      {isLate && <span className="people-pill" data-tone="danger" title={lateReason}>{lateReason ?? 'Late'}</span>}
      <span className="people-task-milestone" title={milestone}>{milestone}</span>
      {owner}
      {onAssign && <Button type="button" variant="link" className="people-task-assign" aria-label={`Assign ${task.title}`} onClick={onAssign}>Assign</Button>}
      <span className="people-task-date">{formatShortDate(task.endDate) ?? 'No date'}</span>
    </li>
  );
}
