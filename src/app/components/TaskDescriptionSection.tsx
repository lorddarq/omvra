import { EmptyStateCard } from './EmptyStateCard';
import { EMPTY_STATES } from './emptyStates';
import { MarkdownContent } from './MarkdownContent';

interface TaskDescriptionSectionProps {
  notes?: string;
  isExpanded?: boolean;
  onAdd?: () => void;
}

export function TaskDescriptionSection({ notes, isExpanded = false, onAdd }: TaskDescriptionSectionProps) {
  const normalizedNotes = notes?.trim() || '';
  const isLongDescription = normalizedNotes.length > 900 || normalizedNotes.split('\n').length > 14;

  if (!normalizedNotes) return <EmptyStateCard compact {...EMPTY_STATES.taskDescription} onAction={onAdd} />;

  return (
    <div className="min-w-0 space-y-4">
      <div
        className={`relative min-w-0 max-w-full overflow-hidden rounded-xl border border-[#71717a]/10 bg-card p-4 text-xs leading-4 text-[var(--omvra-color-text-secondary)] ${
          isLongDescription && !isExpanded ? 'max-h-[300px]' : ''
        }`}
      >
        <MarkdownContent content={normalizedNotes} />
      </div>
      {isLongDescription && !isExpanded && (
        <div className="-mt-[30px] h-8 rounded-b-xl bg-gradient-to-b from-card/0 to-card" aria-hidden="true" />
      )}
    </div>
  );
}
