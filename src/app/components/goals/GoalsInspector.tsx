import { Button } from '../ui/button';
import type { ReactNode } from 'react';
import { Check, Copy, LockKeyhole, Trash2, TriangleAlert } from 'lucide-react';
import type { GoalElement } from '../../types.ts';

interface GoalsInspectorProps {
  selectedElement: GoalElement;
  selectedElementLocked: boolean;
  children: ReactNode;
  onDelete: () => void;
  goalCopyState?: 'idle' | 'copied' | 'failed';
  onCopyGoalDetails?: () => void;
}

export function GoalsInspector({ selectedElement, selectedElementLocked, children, onDelete, goalCopyState = 'idle', onCopyGoalDetails }: GoalsInspectorProps) {
  return <aside className="absolute bottom-16 right-4 top-16 z-20 w-72 overflow-auto rounded-2xl border border-[var(--omvra-color-border-subtle)] bg-[var(--omvra-color-surface-default)] p-4 shadow-[var(--omvra-button-shadow)]">
    <div className="flex items-center justify-between">
      <div>
        <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--omvra-color-text-muted)]">Details</p>
        <h2 className="mt-1 text-sm font-semibold capitalize text-[var(--omvra-color-text-heading)]">{selectedElement.type.replaceAll('-', ' ')}</h2>
        {selectedElement.type === 'goal' && <Button variant="tertiary" size="sm" className="mt-2" type="button" onClick={onCopyGoalDetails} aria-label="Copy goal details">
          {goalCopyState === 'copied' ? <Check className="size-3.5 text-emerald-600" /> : goalCopyState === 'failed' ? <TriangleAlert className="size-3.5 text-red-600" /> : <Copy className="size-3.5" />}
          {goalCopyState === 'copied' ? 'Copied' : goalCopyState === 'failed' ? 'Copy failed' : 'Copy goal details'}
        </Button>}
      </div>
    </div>
    {selectedElementLocked && <div className="omvra-notice omvra-notice--sm omvra-tone-warning mt-3 flex items-start gap-2"><LockKeyhole className="mt-0.5 size-3.5 shrink-0" /><span>{selectedElement.status === 'working' ? 'This node is already in progress. Its structure and execution contract are locked.' : 'This node is committed to execution and cannot be edited here.'}</span></div>}
    <fieldset disabled={selectedElementLocked} className="contents">
      {children}
      <Button variant="destructive-subtle" size="sm" className="mt-6" type="button" disabled={selectedElementLocked} onClick={onDelete}>
        <Trash2 className="size-3.5" /> Delete element
      </Button>
    </fieldset>
  </aside>;
}
