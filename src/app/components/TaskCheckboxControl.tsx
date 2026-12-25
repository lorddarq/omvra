interface TaskCheckboxIndicatorProps {
  checked: boolean;
  disabled?: boolean;
}

export function TaskCheckboxIndicator({ checked, disabled = false }: TaskCheckboxIndicatorProps) {
  return (
    <span className="flex h-[18px] w-4 shrink-0 items-start pt-0.5" aria-hidden="true">
      <span
        className="omvra-checkbox"
        data-state={checked ? 'checked' : 'unchecked'}
        data-disabled={disabled ? '' : undefined}
      />
    </span>
  );
}

interface TaskCheckboxControlProps {
  checked: boolean;
  disabled?: boolean;
  ariaLabel?: string;
  onCheckedChange: (checked: boolean) => void;
}

export function TaskCheckboxControl({
  checked,
  disabled = false,
  ariaLabel,
  onCheckedChange,
}: TaskCheckboxControlProps) {
  return (
    <span className="relative inline-flex size-4 shrink-0 items-center justify-center">
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        aria-label={ariaLabel}
        onChange={(event) => onCheckedChange(event.target.checked)}
        className="peer sr-only"
      />
      <span className="pointer-events-none rounded-tight-[6px]">
        <TaskCheckboxIndicator checked={checked} disabled={disabled} />
      </span>
    </span>
  );
}
