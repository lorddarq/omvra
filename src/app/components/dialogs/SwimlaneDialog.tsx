import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { TimelineSwimlane } from '../../types';
import { Dialog, DialogTitle } from '../ui/dialog';
import { Button } from '../ui/button';
import { DialogSurface } from './DialogSurface';
import { Input } from '../ui/input';
import { Label } from '../ui/label';
import { DeleteConfirmDialog } from './DeleteConfirmDialog';
import { Textarea } from '../ui/textarea';

interface SwimlaneDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (swimlane: Partial<TimelineSwimlane>) => void;
  onDelete?: (swimlaneId: string) => void;
  swimlane?: TimelineSwimlane | null;
}

const FALLBACK_SWIMLANE_COLOR = '#3B82F6';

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

export function SwimlaneDialog({
  isOpen,
  onClose,
  onSave,
  onDelete,
  swimlane,
}: SwimlaneDialogProps) {
  const [name, setName] = useState('');
  const [color, setColor] = useState(FALLBACK_SWIMLANE_COLOR);
  const [description, setDescription] = useState('');
  const [repositoryFolder, setRepositoryFolder] = useState('');
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);

  useEffect(() => {
    if (swimlane) {
      setName(swimlane.name);
      setColor(swimlane.color || FALLBACK_SWIMLANE_COLOR);
      setDescription(swimlane.description || swimlane.subtitle || '');
      setRepositoryFolder(swimlane.repositoryFolder || '');
    } else {
      setName('');
      setColor(FALLBACK_SWIMLANE_COLOR);
      setDescription('');
      setRepositoryFolder('');
    }
  }, [isOpen, swimlane?.id]);

  const normalizedColor = normalizeHexColor(color) ?? FALLBACK_SWIMLANE_COLOR;

  const handleSave = () => {
    if (!name.trim()) return;

    const swimlaneData: Partial<TimelineSwimlane> = {
      ...(swimlane && { id: swimlane.id }),
      name: name.trim(),
      description: description.trim() || undefined,
      color: normalizedColor,
      repositoryFolder: repositoryFolder.trim() || undefined,
    };

    onSave(swimlaneData);
    onClose();
  };

  const handleDelete = () => {
    if (swimlane && onDelete) {
      onDelete(swimlane.id);
      setDeleteConfirmOpen(false);
      onClose();
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogSurface
        showClose={false}
        aria-describedby={undefined}
        overlayClassName="omvra-settings-overlay"
        className="w-[min(429px,calc(100vw-2rem))] gap-0 overflow-hidden p-0 sm:max-w-none"
      >
        <div className="flex items-start justify-between px-8 pb-0 pt-8">
          <DialogTitle className="text-[15px] font-medium tracking-[-0.02em] text-[var(--omvra-color-text-secondary)]">
            {swimlane ? 'Edit Swimlane' : 'Create Swimlane'}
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
            <Label htmlFor="name">
              Swimlane name
            </Label>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1fr)_128px]">
              <Input
                id="name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder={swimlane ? '' : 'Swimlane name'}
                autoFocus
              />
              <div className="omvra-field relative flex items-center focus-within:shadow-[var(--omvra-focus-ring)]">
                <input
                  id="color"
                  type="color"
                  value={normalizedColor}
                  onChange={(event) => setColor(event.target.value)}
                  className="absolute inset-0 cursor-pointer opacity-0"
                  aria-label="Pick swimlane color"
                />
                <span
                  aria-hidden="true"
                  className="mr-3 size-4 rounded-full border border-black/5"
                  style={{ backgroundColor: normalizedColor }}
                />
                <Input
                  value={color}
                  onChange={(event) => setColor(event.target.value)}
                  placeholder={FALLBACK_SWIMLANE_COLOR}
                  className="h-full bg-transparent px-0 font-mono shadow-none focus-visible:shadow-none"
                />
              </div>
            </div>
            <p className="max-w-[365px] text-[13px] leading-4 text-[var(--omvra-color-text-secondary)]">
              Assign a default color for the swimlane to help you identify timeline rows faster.
            </p>
          </div>

          <div className="space-y-2">
            <Label htmlFor="swimlane-repository-folder">Repository folder</Label>
            <Input
              id="swimlane-repository-folder"
              value={repositoryFolder}
              onChange={(event) => setRepositoryFolder(event.target.value)}
              placeholder="/absolute/path/to/project"
            />
            <p className="max-w-[365px] text-[13px] leading-4 text-[var(--omvra-color-text-secondary)]">Default working folder for task execution. A task-level override takes precedence.</p>
          </div>

          <div className="space-y-2">
            <div className="flex items-baseline justify-between gap-3">
              <Label htmlFor="swimlane-description">
                Description
              </Label>
              <span className="text-xs text-[var(--omvra-color-text-muted)]">Supports Markdown</span>
            </div>
            <Textarea
              id="swimlane-description"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="Describe this project in markdown..."
              className="min-h-[96px]"
            />
            <p className="max-w-[365px] text-[13px] leading-4 text-[var(--omvra-color-text-secondary)]">
              Add a short note so agents can understand the purpose of this swimlane at a glance.
            </p>
          </div>

          <div className="flex items-end justify-between gap-3 pt-8">
            <div>
              {swimlane && onDelete && (
                <Button
                  type="button"
                  variant="destructive-subtle"
                  onClick={() => setDeleteConfirmOpen(true)}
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
              <Button variant={swimlane ? 'confirm' : 'primary'}
                type="button"
                size="sm"
                onClick={handleSave}
                disabled={!name.trim()}
              >
                {swimlane ? 'Update' : 'Create'}
              </Button>
            </div>
          </div>
        </div>
      </DialogSurface>

      <DeleteConfirmDialog
        isOpen={deleteConfirmOpen}
        title="Delete swimlane?"
        description="This removes the swimlane from your roadmap layout."
        confirmLabel="Delete swimlane"
        onOpenChange={setDeleteConfirmOpen}
        onCancel={() => setDeleteConfirmOpen(false)}
        onConfirm={handleDelete}
      />
    </Dialog>
  );
}
