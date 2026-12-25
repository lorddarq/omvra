import { ArrowLeft, ArrowRight, Check, RotateCcw, X } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Button } from '../ui/button';
import { chapterProgress } from './tourProgress.ts';

export interface TourStep { title: string; body: ReactNode; sentence: string }

interface TourDialogProps {
  open: boolean;
  /** Starts the ids of the title and text. */
  id: string;
  closeLabel: string;
  steps: TourStep[];
  /** Steps per progress bar. A step in none of them is a cover: no progress, no Replay. */
  groups: number[][];
  /** Small line over the title. */
  eyebrow?: string;
  renderScene: (step: { index: number; playKey: number; replay: () => void }) => ReactNode;
  /** Under the text of the cover. */
  coverActions?: ReactNode;
  /** Shows a way out next to Next on every step but the last. */
  skipLabel?: string;
  /** Closed by any means. `finished` is true from the last step. */
  onClose: (finished: boolean) => void;
}

/** The window that the onboarding tour and What's new share: steps, progress, keyboard and focus. */
export function TourDialog({ open, id, closeLabel, steps, groups, eyebrow, renderScene, coverActions, skipLabel, onClose }: TourDialogProps) {
  const [index, setIndex] = useState(0);
  // Bumping playKey restarts the current illustration (on every step change and on Replay).
  const [playKey, setPlayKey] = useState(0);
  const dialogRef = useRef<HTMLElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const last = steps.length - 1;
  const close = () => onClose(index === last);
  const closeRef = useRef(close);
  closeRef.current = close;

  useEffect(() => {
    if (!open) return;
    previousFocusRef.current = document.activeElement as HTMLElement;
    setIndex(0);
    closeButtonRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); closeRef.current(); }
      if (event.key === 'ArrowRight') setIndex(value => Math.min(last, value + 1));
      if (event.key === 'ArrowLeft') setIndex(value => Math.max(0, value - 1));
      if (event.key === 'Tab') {
        const focusable = Array.from(dialogRef.current?.querySelectorAll<HTMLElement>('button:not(:disabled)') ?? []).filter(element => !element.closest('[inert]'));
        if (!focusable.length) return;
        const current = focusable.indexOf(document.activeElement as HTMLElement);
        const next = focusable[(current + (event.shiftKey ? -1 : 1) + focusable.length) % focusable.length];
        if (current === -1 || (!event.shiftKey && current === focusable.length - 1) || (event.shiftKey && current === 0)) { event.preventDefault(); next.focus(); }
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      const previousFocus = previousFocusRef.current;
      const focusTarget = previousFocus?.isConnected && previousFocus !== document.body
        ? previousFocus
        : document.querySelector<HTMLElement>('.app-sidebar [aria-label="Settings"]');
      window.requestAnimationFrame(() => { if (focusTarget?.isConnected) focusTarget.focus(); });
    };
  }, [open, last]);
  useEffect(() => { setPlayKey(key => key + 1); }, [index]);
  if (!open) return null;

  const step = steps[index];
  const hasCover = !groups.flat().includes(0);
  const isCover = hasCover && index === 0;
  const total = hasCover ? last : steps.length;
  const replay = () => setPlayKey(key => key + 1);
  return <div className="omvra-onboarding-overlay" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) close(); }}>
    <section ref={dialogRef} className="omvra-onboarding-dialog omvra-light-surface" role="dialog" aria-modal="true" aria-labelledby={`${id}-title`} aria-describedby={`${id}-body`}>
      <button ref={closeButtonRef} type="button" className="omvra-onboarding-close" aria-label={closeLabel} onClick={close}><X size={18} /></button>
      <div className={`omvra-onboarding-gradient ${isCover ? '' : 'is-tour'}`} aria-hidden="true" />
      <div className="omvra-onboarding-content">
        <div className="omvra-onboarding-visual">
          {renderScene({ index, playKey, replay })}
          <p className="sr-only">{step.sentence}</p>
          {!isCover && <button type="button" className="omvra-scene-replay" aria-label="Replay illustration" title="Replay" onClick={replay}><RotateCcw size={14} aria-hidden="true" /></button>}
        </div>
        <div className="omvra-onboarding-copy" aria-live="polite">
          {eyebrow && <p className="omvra-onboarding-eyebrow">{eyebrow}</p>}
          <h2 id={`${id}-title`}>{step.title}</h2>
          <p id={`${id}-body`}>{step.body}</p>
          {isCover && coverActions}
        </div>
      </div>
      <footer className="omvra-onboarding-footer">
        <button type="button" className="omvra-onboarding-secondary" onClick={() => setIndex(value => Math.max(0, value - 1))} disabled={index === 0}><ArrowLeft size={15} /> Back</button>
        <div className="omvra-onboarding-chapters" role="img" style={{ visibility: isCover ? 'hidden' : undefined }} aria-label={`Step ${hasCover ? index : index + 1} of ${total}`}>
          {groups.map(group => <span key={group[0]} className="omvra-onboarding-progress"><span style={{ transform: `scaleX(${chapterProgress(group, index)})` }} /></span>)}
        </div>
        <div className="omvra-onboarding-actions">
          {skipLabel && index !== last && <button type="button" className="omvra-onboarding-secondary" onClick={close}>{skipLabel}</button>}
          {isCover ? <button type="button" className="omvra-onboarding-secondary" onClick={() => setIndex(1)}>Take a tour <ArrowRight size={15} /></button>
            : index === last ? <Button type="button" className="omvra-onboarding-next" onClick={close}><Check /> Done</Button>
              : <Button type="button" className="omvra-onboarding-next" onClick={() => setIndex(value => value + 1)}>Next <ArrowRight /></Button>}
        </div>
      </footer>
    </section>
  </div>;
}
