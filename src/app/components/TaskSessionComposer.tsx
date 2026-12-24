import type { KeyboardEvent } from 'react';

interface TaskSessionComposerProps {
  value: string;
  running: boolean;
  busy: boolean;
  disabled?: boolean;
  canSubmit: boolean;
  placeholder: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
}

/** The terminal's message line. Shift+Enter adds a line. */
export function TaskSessionComposer({ value, running, busy, canSubmit, disabled = false, placeholder, onChange, onSubmit }: TaskSessionComposerProps) {
  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return;
    event.preventDefault();
    if (canSubmit && !busy) onSubmit();
  };
  return (
    <label className="omvra-terminal-composer" data-disabled={disabled || undefined} data-empty={!value || undefined}>
      <span aria-hidden="true">›</span>
      <textarea
        value={value}
        disabled={disabled}
        rows={1}
        onChange={event => onChange(event.target.value)}
        onKeyDown={handleKeyDown}
        placeholder={placeholder}
        aria-label={running ? 'Message the agent while it works' : 'Message the agent'}
      />
      {!disabled && <span className="omvra-terminal-hint" aria-hidden="true">{running ? 'Enter to queue' : 'Enter to send'}</span>}
    </label>
  );
}
