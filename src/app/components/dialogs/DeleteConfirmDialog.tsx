import { useRef } from 'react';
import { Dialog } from '../ui/dialog';
import { Button } from '../ui/button';
import { DialogSurface, DialogSurfaceFooter, DialogSurfaceHeader } from './DialogSurface';

interface DeleteConfirmDialogProps {
  isOpen: boolean;
  title: string;
  /** Say what is lost and what is kept. */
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
  const cancelRef = useRef<HTMLButtonElement>(null);
  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogSurface
        role="alertdialog"
        tint="danger"
        nested
        className="w-[428px]"
        onOpenAutoFocus={event => { event.preventDefault(); cancelRef.current?.focus(); }}
      >
        <DialogSurfaceHeader title={title} description={description} />
        <DialogSurfaceFooter>
          <Button ref={cancelRef} type="button" variant="tertiary" onClick={onCancel}>Cancel</Button>
          <Button type="button" variant="destructive" onClick={onConfirm}>{confirmLabel}</Button>
        </DialogSurfaceFooter>
      </DialogSurface>
    </Dialog>
  );
}
