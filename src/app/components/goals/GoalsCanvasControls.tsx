import { Button } from '../ui/button';
import { Minus, ZoomIn } from 'lucide-react';

type GoalsCanvasControlsProps = {
  spacePressed: boolean;
  panMode: boolean;
  zoom: number;
  onTogglePanMode: () => void;
  onZoomOut: () => void;
  onZoomIn: () => void;
};

export function GoalsCanvasControls({ spacePressed, panMode, zoom, onTogglePanMode, onZoomOut, onZoomIn }: GoalsCanvasControlsProps) {
  return <div className="absolute bottom-4 left-1/2 z-20 flex -translate-x-1/2 flex-col items-center gap-2">
    {(spacePressed || panMode) && <div className="pointer-events-none rounded bg-slate-900/80 px-2 py-1 text-xs text-white shadow-[var(--omvra-button-shadow)]">{spacePressed ? 'Release space to edit' : 'Pan mode · drag to move'}</div>}
    <div className="flex items-center gap-2 rounded-full border border-[var(--omvra-color-border-subtle)] bg-[var(--omvra-color-surface-default)] p-2 text-xs text-[var(--omvra-color-text-secondary)] shadow-[var(--omvra-button-shadow)]">
      <Button variant="ghost" size="sm" className={panMode ? 'bg-[var(--omvra-color-surface-accent-subtle)] text-[var(--omvra-color-text-accent)]' : undefined} type="button" onClick={onTogglePanMode} aria-pressed={panMode} aria-label="Pan canvas">Pan</Button>
      <div className="flex h-8 items-center gap-1 rounded-full border border-[var(--omvra-color-border-subtle)] bg-[var(--omvra-color-surface-default)] p-1">
        <Button variant="ghost" size="icon-sm" type="button" onClick={onZoomOut} aria-label="Zoom out"><Minus className="size-3" /></Button>
        <span className="min-w-9 text-center font-medium tabular-nums text-[var(--omvra-color-text-body)]">{Math.round(zoom * 100)}%</span>
        <Button variant="ghost" size="icon-sm" type="button" onClick={onZoomIn} aria-label="Zoom in"><ZoomIn className="size-3" /></Button>
      </div>
    </div>
  </div>;
}
