import { CircleAlert, CircleCheck, CircleStop, Circle, Hourglass, ShieldAlert, TriangleAlert } from 'lucide-react';
import type { AttentionState } from '../../utils/attention';
import { AtomSpinner } from '../ui/AtomSpinner';

export function SessionStatusIcon({ attention, className, strokeWidth }: { attention: AttentionState | null | undefined; className: string; strokeWidth: number }) {
  if (attention?.kind === 'active' || attention?.kind === 'starting') return <AtomSpinner className={className} aria-hidden="true" />;
  const Icon = attention?.kind === 'permission-required' ? ShieldAlert
      : attention?.kind === 'needs-input' ? Hourglass
        : attention?.kind === 'cancelled' ? CircleStop
          : attention?.tone === 'danger' ? CircleAlert
            : attention?.kind === 'complete' || attention?.kind === 'batch-finished' ? CircleCheck
              : attention?.tone === 'warning' ? TriangleAlert : Circle;
  return <Icon className={className} strokeWidth={strokeWidth} aria-hidden="true" />;
}
