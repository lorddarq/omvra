import { Button } from './ui/button';
import type { TaskComment } from '../types';
import { EmptyStateCard } from './EmptyStateCard';
import { EMPTY_STATES } from './emptyStates';
import { Textarea } from '@/app/components/ui/textarea';

interface TaskCommentsSectionProps {
  comments: TaskComment[];
  newComment: string;
  onNewCommentChange: (value: string) => void;
  onAddComment: () => void;
  formatDate: (dateValue?: string) => string;
  canAddComment: boolean;
}

export function TaskCommentsSection({
  comments,
  newComment,
  onNewCommentChange,
  onAddComment,
  formatDate,
  canAddComment,
}: TaskCommentsSectionProps) {
  const hasDraft = newComment.trim().length > 0;

  return (
    <div className="min-w-0 space-y-4">
      <div className="omvra-surface overflow-hidden">
        <Textarea
          value={newComment}
          onChange={(event) => onNewCommentChange(event.target.value)}
          placeholder="Add a comment..."
          className="min-h-[126px] resize-none rounded-none border-0 bg-card px-4 py-4 text-sm font-medium leading-5 text-[var(--omvra-color-text-secondary)] shadow-none outline-none placeholder:text-[light-dark(#b5b5ba,var(--omvra-color-text-muted))] focus-visible:ring-0"
        />
        <div className="flex min-h-12 items-center justify-end gap-2 border-t border-ink/[0.06] bg-card px-4">
          <Button variant="tertiary"
            type="button"
            onClick={() => onNewCommentChange('')}
            disabled={!hasDraft}
          >
            Cancel
          </Button>
          <Button variant="primary"
            type="button"
            onClick={onAddComment}
            disabled={!canAddComment}
          >
            Add
          </Button>
        </div>
      </div>

      {comments.length > 0 ? (
        // The padding leaves room for the outline and shadow of the cards, which the scroll area would cut off.
        <div className="-mx-1 -mb-2 -mt-1 max-h-96 space-y-2 overflow-y-auto px-1 pb-2 pt-1">
          {comments.map((comment) => (
            <div key={comment.id} className="omvra-surface min-w-0 px-4 py-3">
              <div className="flex min-w-0 items-center justify-between gap-3">
                <div className="min-w-0 break-words text-sm font-semibold leading-5 text-[var(--omvra-color-text-secondary)] [overflow-wrap:anywhere]">
                  {comment.author}
                </div>
                <div className="shrink-0 text-xs leading-5 text-[var(--omvra-color-text-muted)]">{formatDate(comment.createdAt)}</div>
              </div>
              <p className="mt-1 min-w-0 whitespace-pre-wrap break-words text-sm leading-5 text-[var(--omvra-color-text-secondary)] [overflow-wrap:anywhere]">
                {comment.content}
              </p>
            </div>
          ))}
        </div>
      ) : (
        <EmptyStateCard compact {...EMPTY_STATES.taskComments} />
      )}
    </div>
  );
}
