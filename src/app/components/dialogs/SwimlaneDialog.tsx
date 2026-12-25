import { useEffect, useState } from 'react';
import type { ProjectMilestone, Task, TimelineSwimlane } from '../../types';
import { Dialog } from '../ui/dialog';
import { Button } from '../ui/button';
import { DialogHint, DialogSurface, DialogSurfaceBody, DialogSurfaceFooter, DialogSurfaceHeader } from './DialogSurface';
import { ColorField, normalizeHexColor } from '../ColorField';
import { describeProjectDelete } from '../../utils/deleteSummaries';
import { LinkFolderAgain } from '../LinkFolderAgain';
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
  tasks: Task[];
  milestones: ProjectMilestone[];
}

const FALLBACK_SWIMLANE_COLOR = '#3B82F6';

export function SwimlaneDialog({
  isOpen,
  onClose,
  onSave,
  onDelete,
  swimlane,
  tasks,
  milestones,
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
      <DialogSurface aria-describedby={undefined} className="w-[516px]">
        <form className="contents" onSubmit={event => { event.preventDefault(); handleSave(); }}>
          <DialogSurfaceHeader title={swimlane ? 'Edit project' : 'New project'} onClose={onClose} />
          <DialogSurfaceBody>
            <div className="space-y-2">
              <Label htmlFor="project-name">Project name</Label>
              <div className="flex gap-2">
                <Input id="project-name" value={name} onChange={event => setName(event.target.value)} placeholder="Project name" autoFocus />
                <ColorField label="Project color" value={color} fallback={FALLBACK_SWIMLANE_COLOR} onChange={setColor} />
              </div>
              <DialogHint>The color helps you spot this project's timeline row faster.</DialogHint>
            </div>
            <div className="space-y-2">
              <Label htmlFor="project-repository-folder">Project folder</Label>
              <Input id="project-repository-folder" value={repositoryFolder} onChange={event => setRepositoryFolder(event.target.value)} placeholder="/Users/you/Projects/website" />
              <LinkFolderAgain record={swimlane} folder={repositoryFolder} />
              <DialogHint>Agents work on the files in this folder, unless a task names another one. Leave it empty if no agent works here.</DialogHint>
            </div>
            <div className="space-y-2">
              <Label htmlFor="project-description">Description</Label>
              <Textarea id="project-description" value={description} onChange={event => setDescription(event.target.value)} className="min-h-24" />
              <DialogHint>Tells agents and people what this project is for. Supports Markdown.</DialogHint>
            </div>
          </DialogSurfaceBody>
          <DialogSurfaceFooter>
            {swimlane && onDelete && <Button type="button" variant="destructive-subtle" className="mr-auto" onClick={() => setDeleteConfirmOpen(true)}>Delete</Button>}
            <Button type="button" variant="tertiary" onClick={onClose}>Cancel</Button>
            <Button type="submit" variant={swimlane ? 'confirm' : 'primary'} disabled={!name.trim()}>{swimlane ? 'Update' : 'Create'}</Button>
          </DialogSurfaceFooter>
        </form>
      </DialogSurface>
      <DeleteConfirmDialog
        isOpen={deleteConfirmOpen}
        title={`Delete “${swimlane?.name ?? 'project'}”?`}
        description={swimlane ? describeProjectDelete(swimlane.id, tasks, milestones) : ''}
        confirmLabel="Delete project"
        onOpenChange={setDeleteConfirmOpen}
        onCancel={() => setDeleteConfirmOpen(false)}
        onConfirm={handleDelete}
      />
    </Dialog>
  );
}
