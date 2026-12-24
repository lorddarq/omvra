import type { FormEvent } from 'react';
import { DeleteConfirmDialog } from '../dialogs/DeleteConfirmDialog';
import { DialogHint, DialogSurface, DialogSurfaceBody, DialogSurfaceFooter, DialogSurfaceHeader } from '../dialogs/DialogSurface';
import { Button } from '../ui/button';
import { Dialog } from '../ui/dialog';
import { Input } from '../ui/input';
import { Label } from '../ui/label';
import { Textarea } from '../ui/textarea';

type ConfirmProps = { open: boolean; onCancel: () => void; onConfirm: () => void };

export function DeleteGoalDialog({ open, onCancel, onConfirm }: ConfirmProps) {
  return <DeleteConfirmDialog
    isOpen={open}
    title="Delete this Goal?"
    description="This removes the Goal and everything on its canvas. The history of its past runs is kept."
    confirmLabel="Delete Goal"
    onOpenChange={next => { if (!next) onCancel(); }}
    onCancel={onCancel}
    onConfirm={onConfirm}
  />;
}

export function ResetGoalExecutionDialog({ open, onCancel, onConfirm }: ConfirmProps) {
  return <DeleteConfirmDialog
    isOpen={open}
    title="Reset this Goal execution?"
    description="The Goal goes back to not started. The current attempt is kept in its history."
    confirmLabel="Reset execution"
    onOpenChange={next => { if (!next) onCancel(); }}
    onCancel={onCancel}
    onConfirm={onConfirm}
  />;
}

type NewGoalDialogProps = { open: boolean; title: string; body: string; auditDirectory: string; existingGoalCount: number; onTitleChange: (value: string) => void; onBodyChange: (value: string) => void; onPickDirectory: () => Promise<void>; onCancel: () => void; onSubmit: (event: FormEvent<HTMLFormElement>) => void };
export function NewGoalDialog({ open, title, body, auditDirectory, existingGoalCount, onTitleChange, onBodyChange, onPickDirectory, onCancel, onSubmit }: NewGoalDialogProps) {
  const isFirstGoal = existingGoalCount === 0;
  return <Dialog open={open} onOpenChange={next => { if (!next) onCancel(); }}>
    <DialogSurface className="w-[444px]">
      <form className="contents" onSubmit={onSubmit}>
        <DialogSurfaceHeader title="Create a Goal" description="Start with the outcome. You can shape the workflow on the canvas afterward." onClose={onCancel} />
        <DialogSurfaceBody>
          <div className="space-y-2">
            <Label htmlFor="new-goal-title">Goal title</Label>
            <Input id="new-goal-title" autoFocus value={title} onChange={event => onTitleChange(event.target.value)} placeholder="e.g. Launch the workspace" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="new-goal-body">Outcome and context</Label>
            <Textarea id="new-goal-body" value={body} onChange={event => onBodyChange(event.target.value)} rows={4} placeholder="What should be true when this Goal is complete?" />
            <DialogHint>Supports Markdown</DialogHint>
          </div>
          {!auditDirectory && isFirstGoal && <div className="omvra-surface flex items-center gap-3 p-3">
            <div className="min-w-0 flex-1 space-y-1">
              <p className="text-xs font-medium text-[var(--omvra-color-text-body)]">Choose an audit history location</p>
              <DialogHint>Records of Goal clean-ups are kept there for good. You can also set this later in Settings → Workflows.</DialogHint>
            </div>
            <Button variant="tertiary" size="sm" type="button" onClick={() => void onPickDirectory()}>Choose folder</Button>
          </div>}
        </DialogSurfaceBody>
        <DialogSurfaceFooter>
          <Button variant="tertiary" type="button" onClick={onCancel}>Cancel</Button>
          <Button variant={isFirstGoal ? 'primary' : 'confirm'} type="submit">Create Goal</Button>
        </DialogSurfaceFooter>
      </form>
    </DialogSurface>
  </Dialog>;
}
