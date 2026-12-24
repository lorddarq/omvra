import { Textarea } from '../ui/textarea';
import { Button } from '../ui/button';
import type { FormEvent } from 'react';
import { Input } from '../ui/input';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../ui/dialog';

type DeleteGoalDialogProps = { open: boolean; onCancel: () => void; onConfirm: () => void };
export function DeleteGoalDialog({ open, onCancel, onConfirm }: DeleteGoalDialogProps) {
  if (!open) return null;
  return <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4" role="presentation">
    <div role="alertdialog" aria-modal="true" aria-labelledby="delete-goal-title" aria-describedby="delete-goal-description" className="w-full max-w-md rounded-[var(--omvra-radius-surface)] border border-[var(--omvra-color-border-subtle)] bg-[var(--omvra-color-surface-default)] p-6 shadow-[var(--omvra-elevation-floating)]">
      <h2 id="delete-goal-title" className="text-base font-semibold text-[var(--omvra-color-text-heading)]">Delete this Goal?</h2>
      <p id="delete-goal-description" className="mt-2 text-sm text-[var(--omvra-color-text-secondary)]">This removes the Goal graph and its canvas entry. Durable execution history remains preserved.</p>
      <div className="omvra-action-bar mt-6"><Button variant="tertiary" type="button" onClick={onCancel}>Cancel</Button><Button variant="destructive" type="button" onClick={onConfirm}>Delete Goal</Button></div>
    </div>
  </div>;
}

type ResetGoalExecutionDialogProps = { open: boolean; onCancel: () => void; onConfirm: () => void };
export function ResetGoalExecutionDialog({ open, onCancel, onConfirm }: ResetGoalExecutionDialogProps) {
  return <Dialog open={open} onOpenChange={nextOpen => { if (!nextOpen) onCancel(); }}>
    <DialogContent showClose={false}>
      <DialogHeader>
        <DialogTitle>Reset this Goal execution?</DialogTitle>
        <DialogDescription>The current attempt will be preserved in history and the Goal will return to its initial not-started state.</DialogDescription>
      </DialogHeader>
      <DialogFooter>
        <DialogClose asChild><Button variant="tertiary" type="button">Cancel</Button></DialogClose>
        <Button variant="destructive" type="button" onClick={onConfirm}>Reset execution</Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>;
}

type NewGoalDialogProps = { open: boolean; title: string; body: string; auditDirectory: string; existingGoalCount: number; onTitleChange: (value: string) => void; onBodyChange: (value: string) => void; onPickDirectory: () => Promise<void>; onCancel: () => void; onSubmit: (event: FormEvent<HTMLFormElement>) => void };
export function NewGoalDialog({ open, title, body, auditDirectory, existingGoalCount, onTitleChange, onBodyChange, onPickDirectory, onCancel, onSubmit }: NewGoalDialogProps) {
  if (!open) return null;
  return <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4" role="presentation">
    <form role="dialog" aria-modal="true" aria-labelledby="new-goal-title" className="w-full max-w-md rounded-[var(--omvra-radius-surface)] border border-[var(--omvra-color-border-subtle)] bg-[var(--omvra-color-surface-default)] p-6 shadow-[var(--omvra-elevation-floating)]" onSubmit={onSubmit}>
      <h2 id="new-goal-title" className="text-base font-semibold text-[var(--omvra-color-text-heading)]">Create a Goal</h2>
      <p className="mt-1 text-sm text-[var(--omvra-color-text-secondary)]">Start with the outcome. You can shape the workflow on the canvas afterward.</p>
      <label className="mt-5 block text-xs font-medium text-[var(--omvra-color-text-body)]">Goal title<Input autoFocus value={title} onChange={event => onTitleChange(event.target.value)} placeholder="e.g. Launch the workspace" className="mt-1" /></label>
      <label className="mt-4 block text-xs font-medium text-[var(--omvra-color-text-body)]">Outcome and context<Textarea className="mt-1 resize-y" value={body} onChange={event => onBodyChange(event.target.value)} rows={4} placeholder="What should be true when this Goal is complete?" /></label>
      {!auditDirectory && !existingGoalCount && <div className="mt-4 rounded-md border border-slate-200 bg-zinc-50 p-3 text-xs text-[var(--omvra-color-text-body)]"><div className="font-semibold text-[var(--omvra-color-text-body)]">Choose an audit history location</div><p className="mt-1 leading-4">Goal cleanup attempts are retained indefinitely in an external folder. You can also configure this later in Settings.</p><Button variant="tertiary" size="sm" className="mt-2" type="button" onClick={() => void onPickDirectory()}>Choose folder</Button></div>}
      <div className="omvra-action-bar mt-6"><Button variant="tertiary" type="button" onClick={onCancel}>Cancel</Button><Button variant="primary" type="submit">Create Goal</Button></div>
    </form>
  </div>;
}
