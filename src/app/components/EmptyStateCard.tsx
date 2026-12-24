import type { ReactNode } from 'react';
import { RotateCcw } from 'lucide-react';
import type { EmptyStatePicture } from './emptyStates';
import { Button } from './ui/button';
import projects from '../images/empty-states/projects.svg';
import people from '../images/empty-states/people.svg';
import tasks from '../images/empty-states/tasks.svg';
import milestones from '../images/empty-states/milestones.svg';
import tasksSmall from '../images/empty-states/tasks-small.svg';
import projectsSmall from '../images/empty-states/projects-small.svg';
import filesSmall from '../images/empty-states/files-small.svg';
import commentsSmall from '../images/empty-states/comments-small.svg';
import dependenciesSmall from '../images/empty-states/dependencies-small.svg';
import milestonesSmall from '../images/empty-states/milestones-small.svg';
import historySmall from '../images/empty-states/history-small.svg';
import peopleSmall from '../images/empty-states/people-small.svg';

const PICTURES: Record<EmptyStatePicture, string> = {
  projects,
  people,
  tasks,
  milestones,
  'tasks-small': tasksSmall,
  'projects-small': projectsSmall,
  'files-small': filesSmall,
  'comments-small': commentsSmall,
  'dependencies-small': dependenciesSmall,
  'milestones-small': milestonesSmall,
  'history-small': historySmall,
  'people-small': peopleSmall,
};

interface EmptyStateCardProps {
  picture?: EmptyStatePicture;
  /** For the few places without a picture. */
  icon?: ReactNode;
  title: string;
  description?: string;
  actionLabel?: string;
  /** The button only shows when this is given. */
  onAction?: () => void;
  creates?: boolean;
  resets?: boolean;
  /** A row inside a dialog section or a column. Without it, the message fills a whole view. */
  compact?: boolean;
  className?: string;
}

/** The one empty state. Spread a message from emptyStates.ts into it and pass `onAction`. */
export function EmptyStateCard({
  picture,
  icon,
  title,
  description,
  actionLabel,
  onAction,
  creates = false,
  resets = false,
  compact = false,
  className = '',
}: EmptyStateCardProps) {
  const image = picture
    ? <img src={PICTURES[picture]} alt="" aria-hidden="true" className="empty-state-picture" />
    : icon ? <span className="empty-state-icon" aria-hidden="true">{icon}</span> : null;
  const action = actionLabel && onAction ? (
    <Button type="button" variant={creates && !compact ? 'primary' : 'tertiary'} onClick={onAction}>
      {resets ? <RotateCcw /> : null}
      {actionLabel}
    </Button>
  ) : null;

  return (
    <div className={`empty-state ${className}`.trim()} data-variant={compact ? 'row' : 'page'}>
      {image}
      <div className="empty-state-text">
        {compact ? <div className="empty-state-title">{title}</div> : <h3 className="empty-state-title">{title}</h3>}
        {description ? <p className="empty-state-description">{description}</p> : null}
      </div>
      {action}
    </div>
  );
}
