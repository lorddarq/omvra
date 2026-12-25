import { useEffect, useState } from 'react';
import { LoadClassification, RoadmapStage, StatusColumn } from '../../types';
import { LOAD_CLASSIFICATIONS, ROADMAP_STAGES, getDefaultColumnSemantics } from '../../utils/statusColumnSemantics';
import { Dialog } from '../ui/dialog';
import { Button } from '../ui/button';
import { DialogHint, DialogSurface, DialogSurfaceBody, DialogSurfaceFooter, DialogSurfaceHeader } from './DialogSurface';
import { DeleteConfirmDialog } from './DeleteConfirmDialog';
import { ColorField, normalizeHexColor } from '../ColorField';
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
  /** Says what happens to the column's tasks. */
  deleteDescription?: string;
}

const FALLBACK_COLUMN_COLOR = '#9CA3AF';

export function ColumnDialog({
  isOpen,
  onClose,
  onSave,
  onDelete,
  column,
  deleteDescription = 'This removes the column.',
}: ColumnDialogProps) {
  const [title, setTitle] = useState('');
  const [color, setColor] = useState(FALLBACK_COLUMN_COLOR);
  const [description, setDescription] = useState('');
  const [loadClassification, setLoadClassification] = useState<LoadClassification>('none');
  const [roadmapStage, setRoadmapStage] = useState<RoadmapStage>('excluded');
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);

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

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogSurface aria-describedby={undefined} className="w-[516px]">
        <form className="contents" onSubmit={event => { event.preventDefault(); handleSave(); }}>
          <DialogSurfaceHeader title={column ? 'Edit column' : 'New column'} onClose={onClose} />
          <DialogSurfaceBody>
            <div className="space-y-2">
              <Label htmlFor="column-name">Column name</Label>
              <div className="flex gap-2">
                <Input id="column-name" value={title} onChange={event => setTitle(event.target.value)} placeholder="Column name" autoFocus />
                <ColorField label="Column color" value={color} fallback={FALLBACK_COLUMN_COLOR} onChange={setColor} />
              </div>
              <DialogHint>The color helps you spot this column's tasks faster.</DialogHint>
            </div>
            <div className="space-y-2">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="column-load">Counts as work in</Label>
                  <Select value={loadClassification} onValueChange={value => setLoadClassification(value as LoadClassification)}>
                    <SelectTrigger id="column-load"><SelectValue /></SelectTrigger>
                    <SelectContent>{LOAD_CLASSIFICATIONS.map(option => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="column-roadmap">Stage on milestones</Label>
                  <Select value={roadmapStage} onValueChange={value => setRoadmapStage(value as RoadmapStage)}>
                    <SelectTrigger id="column-roadmap"><SelectValue /></SelectTrigger>
                    <SelectContent>{ROADMAP_STAGES.map(option => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
              </div>
              <DialogHint>These two settings decide how tasks in this column count towards a person’s load and a milestone’s progress.</DialogHint>
            </div>
            <div className="space-y-2">
              <Label htmlFor="column-description">Description</Label>
              <Textarea id="column-description" value={description} onChange={event => setDescription(event.target.value)} className="min-h-24" />
              <DialogHint>Tells agents and people what this column is for. Supports Markdown.</DialogHint>
            </div>
          </DialogSurfaceBody>
          <DialogSurfaceFooter>
            {column && onDelete && <Button type="button" variant="destructive-subtle" className="mr-auto" onClick={() => setDeleteConfirmOpen(true)}>Delete</Button>}
            <Button type="button" variant="tertiary" onClick={onClose}>Cancel</Button>
            <Button type="submit" variant={column ? 'confirm' : 'primary'} disabled={!title.trim()}>{column ? 'Update' : 'Create'}</Button>
          </DialogSurfaceFooter>
        </form>
      </DialogSurface>
      <DeleteConfirmDialog
        isOpen={deleteConfirmOpen}
        title={`Delete “${column?.title ?? 'column'}”?`}
        description={deleteDescription}
        confirmLabel="Delete column"
        onOpenChange={setDeleteConfirmOpen}
        onCancel={() => setDeleteConfirmOpen(false)}
        onConfirm={() => { setDeleteConfirmOpen(false); onDelete?.(); onClose(); }}
      />
    </Dialog>
  );
}
