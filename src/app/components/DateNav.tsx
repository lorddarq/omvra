import type { ReactNode } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from './ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from './ui/tooltip';

interface DateNavProps {
  /** What the group moves, such as "Calendar dates". */
  label: string;
  /** The dates on screen, such as "March 2026". */
  period: string;
  /** The size of one step, used in the button names: "Previous month". */
  unit: string;
  onStep: (direction: -1 | 1) => void;
}

/** The date stepper in the Timeline, Calendar and Milestones toolbars. */
export function DateNav({ label, period, unit, onStep }: DateNavProps) {
  return (
    <div className="omvra-date-nav" role="group" aria-label={label}>
      <StepButton label={`Previous ${unit}`} onClick={() => onStep(-1)}><ChevronLeft className="size-4" /></StepButton>
      <span className="omvra-date-nav-period" aria-live="polite">{period}</span>
      <StepButton label={`Next ${unit}`} onClick={() => onStep(1)}><ChevronRight className="size-4" /></StepButton>
    </div>
  );
}

function StepButton({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button type="button" variant="ghost" size="icon" onClick={onClick} aria-label={label}>{children}</Button>
      </TooltipTrigger>
      <TooltipContent side="bottom">{label}</TooltipContent>
    </Tooltip>
  );
}
