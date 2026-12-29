import { useRef, useState, type ComponentProps, type ComponentPropsWithoutRef, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { Button } from '../ui/button';
import { DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../ui/dialog';
import { cn } from '../ui/utils';

interface DialogSurfaceProps extends ComponentProps<typeof DialogContent> {
  /** The soft color at the top. `danger` is for deletes. */
  tint?: 'info' | 'danger' | 'positive' | 'warning' | 'none';
  /** Set when this opens on top of another dialog, so that one is dimmed too. */
  nested?: boolean;
}

/** Notes what had focus before the dialog opened. It runs while rendering, before an autofocused field takes focus. */
function RememberOpener({ onOpen }: { onOpen: (opener: Element | null) => void }) {
  useState(() => onOpen(document.activeElement));
  return null;
}

export function DialogSurface({
  className,
  children,
  tint = 'info',
  nested = false,
  overlayClassName,
  onCloseAutoFocus,
  ...props
}: DialogSurfaceProps) {
  const opener = useRef<Element | null>(null);
  // Where focus goes when the dialog's own work removed the button that opened it.
  const home = useRef<HTMLElement | null>(null);
  return (
    <DialogContent
      showClose={false}
      data-tint={tint}
      overlayClassName={cn('omvra-settings-overlay', nested && '!z-[80]', overlayClassName)}
      className={cn(
        'omvra-dialog fixed left-[50%] top-[50%] z-[80] flex max-h-[calc(100vh-2rem)] max-w-[calc(100vw-2rem)] translate-x-[-50%] translate-y-[-50%] flex-col gap-0 overflow-x-hidden overflow-y-auto border-0 p-0 sm:max-w-none',
        className,
      )}
      onCloseAutoFocus={event => {
        onCloseAutoFocus?.(event);
        const target = opener.current instanceof HTMLElement && opener.current.isConnected ? opener.current : home.current;
        if (event.defaultPrevented || !target?.isConnected) return;
        event.preventDefault();
        target.focus();
      }}
      {...props}
    >
      <RememberOpener onOpen={element => { opener.current = element; home.current = element?.closest<HTMLElement>('[data-focus-home]') ?? null; }} />
      {children}
    </DialogContent>
  );
}

interface DialogSurfaceHeaderProps extends Omit<ComponentPropsWithoutRef<'div'>, 'title'> {
  title: ReactNode;
  description?: ReactNode;
  /** Shows a close button. Leave it out when the footer already offers a way back. */
  onClose?: () => void;
  closeDisabled?: boolean;
}

export function DialogSurfaceHeader({
  title,
  description,
  onClose,
  closeDisabled,
  className,
  ...props
}: DialogSurfaceHeaderProps) {
  return (
    <DialogHeader className={cn('gap-3 px-6 pt-6 text-left', className)} {...props}>
      <div className="flex min-h-6 items-center justify-between gap-3">
        <DialogTitle className="min-w-0 break-words text-sm font-medium leading-5 text-[var(--omvra-color-text-body)] [overflow-wrap:anywhere]">
          {title}
        </DialogTitle>
        {onClose ? (
          <Button type="button" variant="ghost" size="icon" className="-my-1 -mr-2" onClick={onClose} disabled={closeDisabled} aria-label="Close dialog">
            <X className="size-[18px]" strokeWidth={1.5} />
          </Button>
        ) : null}
      </div>
      {description ? (
        <DialogDescription className="text-[13px] leading-5 text-[var(--omvra-color-text-secondary)]">
          {description}
        </DialogDescription>
      ) : null}
    </DialogHeader>
  );
}

export function DialogSurfaceBody({
  className,
  ...props
}: ComponentPropsWithoutRef<'div'>) {
  return <div className={cn('min-w-0 space-y-4 px-6 pt-5', className)} {...props} />;
}

export function DialogSurfaceSection({
  className,
  ...props
}: ComponentPropsWithoutRef<'section'>) {
  return (
    <section
      className={cn(
        'rounded-smooth-[24px] border border-ink/6 bg-card/70 p-4 shadow-[0_1px_2px_rgba(0,0,0,0.04),0_10px_24px_rgba(15,23,42,0.05)]',
        className,
      )}
      {...props}
    />
  );
}

export function DialogSurfaceFooter({
  className,
  ...props
}: ComponentPropsWithoutRef<typeof DialogFooter>) {
  return <DialogFooter className={cn('gap-2 px-6 pb-6 pt-4', className)} {...props} />;
}

/** The small explanation below a field. */
export function DialogHint({ children, id }: { children: ReactNode; id?: string }) {
  return <p id={id} className="text-xs leading-4 text-[var(--omvra-color-text-secondary)]">{children}</p>;
}
