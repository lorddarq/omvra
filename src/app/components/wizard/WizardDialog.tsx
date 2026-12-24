import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Check, X } from 'lucide-react';
import { FilesCopyIcon } from '../icons/FilesCopyIcon';
import { Dialog, DialogTitle } from '../ui/dialog';
import { Button } from '../ui/button';
import { cn } from '../ui/utils';
import { DialogSurface } from '../dialogs/DialogSurface';

interface WizardDialogProps {
  open: boolean;
  onClose: () => void;
  /** What the whole wizard does, such as "Connect an agent". */
  label: string;
  steps: string[];
  step: number;
  /** The heading of the current screen. */
  title: string;
  /** Extra context at the bottom of the step list. */
  aside?: ReactNode;
  /** The button on the left of the footer, such as Back. */
  back?: ReactNode;
  actions: ReactNode;
  children: ReactNode;
}

/** The shared frame of every setup wizard: steps on the left, one screen on the right. */
export function WizardDialog({ open, onClose, label, steps, step, title, aside, back, actions, children }: WizardDialogProps) {
  const heading = useRef<HTMLHeadingElement>(null);
  const shownStep = useRef(step);
  // The button that moved to the next step is gone, so the new heading takes focus and is read out.
  useEffect(() => {
    if (open && shownStep.current !== step) heading.current?.focus();
    shownStep.current = step;
  }, [open, step]);

  return (
    <Dialog open={open} onOpenChange={next => { if (!next) onClose(); }}>
      <DialogSurface nested tint="none" aria-describedby={undefined} className="omvra-wizard h-[520px] w-[760px] overflow-hidden" onOpenAutoFocus={event => { event.preventDefault(); heading.current?.focus(); }}>
        <div className="omvra-wizard-steps">
          <p className="px-2 pb-1 text-xs text-[var(--omvra-color-text-secondary)]">{label}</p>
          <ol className="space-y-1">
            {steps.map((name, index) => (
              <li key={name} className="omvra-wizard-step" data-state={index < step ? 'done' : index === step ? 'current' : 'next'} aria-current={index === step ? 'step' : undefined}>
                <span className="omvra-wizard-step-number" aria-hidden="true">{index < step ? <Check strokeWidth={2.5} /> : index + 1}</span>
                {name}
                {index < step && <span className="sr-only">, done</span>}
              </li>
            ))}
          </ol>
          {aside && <div className="mt-auto min-w-0 px-2 text-xs max-sm:hidden">{aside}</div>}
        </div>
        <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-4 px-6 py-4">
          <div className="flex items-center justify-between gap-3">
            <DialogTitle ref={heading} tabIndex={-1} className="min-w-0 truncate text-[15px] font-medium leading-5 text-[var(--omvra-color-text-body)] outline-none">{title}</DialogTitle>
            <Button type="button" variant="ghost" size="icon" className="-my-1 -mr-2" onClick={onClose} aria-label="Close dialog"><X className="size-[18px]" strokeWidth={1.5} /></Button>
          </div>
          <div className="-mx-1 min-h-0 flex-1 overflow-y-auto px-1 pb-1">{children}</div>
          <div className="flex items-center justify-between gap-3">
            <div>{back}</div>
            <div className="flex items-center gap-3">{actions}</div>
          </div>
        </div>
      </DialogSurface>
    </Dialog>
  );
}

interface WizardChoiceProps {
  name: string;
  value: string;
  checked: boolean;
  onSelect: () => void;
  icon?: ReactNode;
  title: string;
  detail: string;
  status?: ReactNode;
}

/** One answer in a list where a single one can be chosen. */
export function WizardChoice({ name, value, checked, onSelect, icon, title, detail, status }: WizardChoiceProps) {
  return (
    <label className="omvra-wizard-choice">
      <input type="radio" className="omvra-radio" name={name} value={value} checked={checked} onChange={onSelect} />
      {icon && <span aria-hidden="true" className="flex size-4 shrink-0 items-center justify-center">{icon}</span>}
      <span className="min-w-0 flex-1">
        <span className="block text-[13px] font-medium leading-5 text-[var(--omvra-color-text-body)]">{title}</span>
        <span className="block truncate text-xs text-[var(--omvra-color-text-secondary)]" title={detail}>{detail}</span>
      </span>
      {status}
    </label>
  );
}

interface WizardCopyFieldProps {
  label: string;
  /** What is copied. */
  value: string;
  /** What is shown instead, when the value holds a secret. */
  shown?: string;
  hint?: ReactNode;
  copyLabel?: string;
}

/** Text to take to another app, such as a command. */
export function WizardCopyField({ label, value, shown = value, hint, copyLabel = `Copy ${label.toLowerCase()}` }: WizardCopyFieldProps) {
  const id = useId();
  const [result, setResult] = useState<'copied' | 'failed' | null>(null);
  useEffect(() => {
    if (!result) return;
    const timer = setTimeout(() => setResult(null), 2000);
    return () => clearTimeout(timer);
  }, [result]);
  const copy = () => navigator.clipboard.writeText(value).then(() => setResult('copied'), () => setResult('failed'));

  return (
    <div className="space-y-1.5" role="group" aria-labelledby={id}>
      <p id={id} className="text-[13px] font-medium leading-5 text-[var(--omvra-color-text-body)]">{label}</p>
      <div className="omvra-wizard-copy">
        <code>{shown}</code>
        <Button type="button" variant="ghost" size="icon" onClick={() => void copy()} aria-label={copyLabel}>{result === 'copied' ? <Check className="size-4" /> : <FilesCopyIcon className="size-4" />}</Button>
      </div>
      <p className="text-xs leading-4 text-[var(--omvra-color-text-secondary)]" role="status">{result === 'copied' ? 'Copied.' : result === 'failed' ? 'Could not copy. Select the text and copy it yourself.' : hint}</p>
    </div>
  );
}

const CHECK_LABELS = { passed: 'Passed', unknown: 'Not known', attention: 'Needs you', failed: 'Failed', waiting: 'Checking', 'not-checked': 'Not checked' } as const;
const CHECK_MARKS = { passed: <Check strokeWidth={3} />, unknown: '?', attention: '!', failed: '!', waiting: null, 'not-checked': null } as const;

export interface WizardCheck {
  id: string;
  status: keyof typeof CHECK_LABELS;
  title: string;
  detail: string;
  action?: ReactNode;
}

/** Every check with its own result. An unknown result never looks like a passed one. */
export function WizardCheckList({ checks }: { checks: WizardCheck[] }) {
  return (
    <ul aria-live="polite">
      {checks.map(({ id, status, title, detail, action }) => (
        <li key={id} className="flex items-center gap-3 border-b border-[var(--omvra-color-border-subtle)] py-2.5 last:border-b-0">
          <span className="omvra-wizard-mark self-start" data-status={status}><span aria-hidden="true">{CHECK_MARKS[status]}</span><span className="sr-only">{CHECK_LABELS[status]}: </span></span>
          <div className="min-w-0 flex-1">
            <p className={cn('text-[13px] font-medium leading-5', status === 'not-checked' ? 'text-[var(--omvra-color-text-secondary)]' : 'text-[var(--omvra-color-text-body)]')}>{title}</p>
            <p className="text-xs leading-4 text-[var(--omvra-color-text-secondary)] [overflow-wrap:anywhere]">{detail}</p>
          </div>
          {action}
        </li>
      ))}
    </ul>
  );
}
