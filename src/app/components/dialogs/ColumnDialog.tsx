import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { LoadClassification, RoadmapStage, StatusColumn } from '../../types';
import { LOAD_CLASSIFICATIONS, ROADMAP_STAGES, getDefaultColumnSemantics } from '../../utils/statusColumnSemantics';
import { Dialog, DialogTitle } from '../ui/dialog';
import { Button } from '../ui/button';
import { DialogSurface } from './DialogSurface';
import { Input } from '../ui/input';
import { Label } from '../ui/label';
import { Textarea } from '../ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select';

interface ColumnDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (column: Omit<StatusColumn, 'id'>) => void;
  onDelete?: () => void;
  column?: StatusColumn | null;
}

const FALLBACK_COLUMN_COLOR = '#9CA3AF';
function normalizeHexColor(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;

  const prefixed = trimmed.startsWith('#') ? trimmed : `#${trimmed}`;
  if (!/^#([\da-fA-F]{3}|[\da-fA-F]{6})$/.test(prefixed)) {
    return null;
  }

  if (prefixed.length === 4) {
    const [, r, g, b] = prefixed;
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }

  return prefixed.toUpperCase();
}

export function ColumnDialog({
  isOpen,
  onClose,
  onSave,
  onDelete,
  column,
}: ColumnDialogProps) {
  const [title, setTitle] = useState('');
  const [color, setColor] = useState(FALLBACK_COLUMN_COLOR);
  const [description, setDescription] = useState('');
  const [loadClassification, setLoadClassification] = useState<LoadClassification>('none');
  const [roadmapStage, setRoadmapStage] = useState<RoadmapStage>('excluded');

  useEffect(() => {
    if (column) {
      setTitle(column.title || '');
      setColor(column.color || FALLBACK_COLUMN_COLOR);
      setDescription(column.description || '');
      const defaults = getDefaultColumnSemantics(column.id);
      setLoadClassification(column.loadClassification ?? defaults.loadClassification);
      setRoadmapStage(column.roadmapStage ?? defaults.roadmapStage);
    } else {
      const defaults = getDefaultColumnSemantics('custom');
      setTitle('');
      setColor(FALLBACK_COLUMN_COLOR);
      setDescription('');
      setLoadClassification(defaults.loadClassification);
      setRoadmapStage(defaults.roadmapStage);
    }
  }, [column?.id, isOpen]);

  const normalizedColor = normalizeHexColor(color) ?? FALLBACK_COLUMN_COLOR;

  const handleSave = () => {
    if (!title.trim()) return;
    const normalizedDescription = description.trim();
    onSave({
      title: title.trim(),
      color: normalizedColor,
      description: normalizedDescription || undefined,
      loadClassification,
      roadmapStage,
    });
    onClose();
  };

  const handleDelete = () => {
    if (onDelete) {
      onDelete();
      onClose();
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogSurface
        showClose={false}
        aria-describedby={undefined}
        overlayClassName="omvra-settings-overlay"
        className="max-h-[calc(100vh-2rem)] w-[min(520px,calc(100vw-2rem))] gap-0 overflow-y-auto p-0 sm:max-w-none"
      >
        <div className="flex items-start justify-between px-8 pb-0 pt-8">
          <DialogTitle className="text-[15px] font-medium tracking-[-0.02em] text-[var(--omvra-color-text-secondary)]">
            {column ? 'Edit Column' : 'Create Column'}
          </DialogTitle>
          <Button variant="ghost" size="icon"
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
          >
            <X className="size-5 stroke-[1.75]" />
          </Button>
        </div>

        <div className="space-y-5 px-8 pb-8 pt-7">
          <div className="space-y-2">
            <Label htmlFor="title">
              Column name
            </Label>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1fr)_128px]">
              <Input
                id="title"
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder={column ? '' : 'Column name'}
                autoFocus
              />
              <div className="omvra-field relative flex items-center focus-within:shadow-[var(--omvra-focus-ring)]">
                <input
                  id="color"
                  type="color"
                  value={normalizedColor}
                  onChange={(event) => setColor(event.target.value)}
                  className="absolute inset-0 cursor-pointer opacity-0"
                  aria-label="Pick column color"
                />
                <span
                  aria-hidden="true"
                  className="mr-3 size-4 rounded-full border border-black/5"
                  style={{ backgroundColor: normalizedColor }}
                />
                <Input
                  value={color}
                  onChange={(event) => setColor(event.target.value)}
                  placeholder={FALLBACK_COLUMN_COLOR}
                  className="h-full bg-transparent px-0 font-mono shadow-none focus-visible:shadow-none"
                />
              </div>
            </div>
            <p className="max-w-[365px] text-[13px] leading-4 text-[var(--omvra-color-text-secondary)]">
              Assign a default color for the column to help you identify tasks associated faster.
            </p>
          </div>

          <div className="space-y-4 border-t border-black/5 pt-5">
            <div>
              <h3 className="text-[15px] font-medium text-[var(--omvra-color-text-secondary)]">Workflow semantics</h3>
              <p className="mt-1 text-[13px] leading-4 text-[var(--omvra-color-text-secondary)]">Roadmap and workload views derive their state from this column.</p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="column-load">Workload classification</Label>
                <Select value={loadClassification} onValueChange={value => setLoadClassification(value as LoadClassification)}>
                  <SelectTrigger id="column-load"><SelectValue /></SelectTrigger>
                  <SelectContent>{LOAD_CLASSIFICATIONS.map(option => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="column-roadmap">Roadmap stage</Label>
                <Select value={roadmapStage} onValueChange={value => setRoadmapStage(value as RoadmapStage)}>
                  <SelectTrigger id="column-roadmap"><SelectValue /></SelectTrigger>
                  <SelectContent>{ROADMAP_STAGES.map(option => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}</SelectContent>
                </Select>
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-baseline justify-between gap-3">
              <Label htmlFor="column-description">
                Description
              </Label>
              <span className="text-xs text-[var(--omvra-color-text-muted)]">Supports Markdown</span>
            </div>
            <Textarea
              id="column-description"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="Describe this board in markdown..."
              className="min-h-[96px]"
            />
            <p className="max-w-[365px] text-[13px] leading-4 text-[var(--omvra-color-text-secondary)]">
              Give agents and collaborators a short note about the purpose of this board.
            </p>
          </div>

          <div className="flex items-end justify-between gap-3 pt-8">
            <div>
              {column && onDelete && (
                <Button
                  type="button"
                  variant="destructive-subtle"
                  onClick={handleDelete}
                >
                  Delete
                </Button>
              )}
            </div>
            <div className="flex items-center gap-3">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onClose}
              >
                Cancel
              </Button>
              <Button variant={column ? 'confirm' : 'primary'}
                type="button"
                size="sm"
                onClick={handleSave}
                disabled={!title.trim()}
              >
                {column ? 'Update' : 'Create'}
              </Button>
            </div>
          </div>
        </div>
      </DialogSurface>
    </Dialog>
  );
}
