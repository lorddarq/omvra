import { Dialog } from '../ui/dialog';
import { Button } from '../ui/button';
import { DialogSurface, DialogSurfaceFooter, DialogSurfaceHeader } from './DialogSurface';

interface DeleteConfirmDialogProps {
  isOpen: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  onOpenChange: (open: boolean) => void;
  onCancel: () => void;
  onConfirm: () => void;
}

export function DeleteConfirmDialog({
  isOpen,
  title,
  description,
  confirmLabel,
  onOpenChange,
  onCancel,
  onConfirm,
}: DeleteConfirmDialogProps) {
  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
        <DialogSurface
          showClose={false}
          overlayClassName="omvra-settings-overlay"
          className="max-w-[430px]"
        >
          <DialogSurfaceHeader
            title={title}
            description={description}
            className="border-b-0"
          />
        <DialogSurfaceFooter className="border-t-0 bg-white pt-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onCancel}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="destructive"
            onClick={onConfirm}
          >
            {confirmLabel}
          </Button>
        </DialogSurfaceFooter>
      </DialogSurface>
    </Dialog>
  );
}
