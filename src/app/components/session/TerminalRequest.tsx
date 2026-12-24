import type { KeyboardEvent } from 'react';
import type { TerminalRow } from '../../utils/agentRuntimeDelivery.ts';
import type { RuntimePermissionField, RuntimePermissionRequest } from '../RuntimePermissionCard';
import { NativeCheckbox } from '../ui/native-checkbox';

interface TerminalRequestProps {
  agent: string;
  requests: RuntimePermissionRequest[];
  /** What the agent is waiting to do, when it said so. */
  action?: Extract<TerminalRow, { kind: 'action' }>;
  busy: boolean;
  getValue: (request: RuntimePermissionRequest, field: RuntimePermissionField) => unknown;
  isMissing: (request: RuntimePermissionRequest, field: RuntimePermissionField) => boolean;
  onValueChange: (request: RuntimePermissionRequest, field: RuntimePermissionField, value: unknown) => void;
  onRespond: (request: RuntimePermissionRequest, action: 'accept' | 'decline', optionId?: string) => void;
}

/** A question from the agent, answered inside the terminal. Number keys work once the box has focus. */
export function TerminalRequest({ agent, requests, action, busy, getValue, isMissing, onValueChange, onRespond }: TerminalRequestProps) {
  const request = requests[0];
  const hasFields = request.fields.length > 0;
  const missing = request.fields.some(field => isMissing(request, field));
  const choices = request.options?.length
    ? request.options.map(option => ({ label: option.name, disabled: option.kind.startsWith('allow') && missing, choose: () => onRespond(request, option.kind.startsWith('allow') ? 'accept' : 'decline', option.optionId) }))
    : [
        { label: hasFields ? 'Send answer' : 'Allow once', disabled: missing, choose: () => onRespond(request, 'accept') },
        { label: hasFields ? 'Decline' : 'Deny', disabled: false, choose: () => onRespond(request, 'decline') },
      ];
  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if ((event.target as HTMLElement).tagName !== 'BUTTON' || event.metaKey || event.ctrlKey || event.altKey) return;
    const buttons = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('button'));
    const index = buttons.indexOf(event.target as HTMLButtonElement);
    const move = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (move) { event.preventDefault(); buttons[(index + move + buttons.length) % buttons.length]?.focus(); return; }
    const choice = choices[Number(event.key) - 1];
    if (choice && !choice.disabled && !busy && !event.repeat) { event.preventDefault(); choice.choose(); }
  };
  return (
    <div className="omvra-terminal-request" role="group" aria-labelledby="terminal-request-title" onKeyDown={handleKeyDown}>
      <p id="terminal-request-title" className="omvra-terminal-accent" aria-live="assertive">
        {hasFields ? `${agent} has a question` : `${agent} needs your permission`}{requests.length > 1 ? ` · 1 of ${requests.length}` : ''}
      </p>
      {action ? <p>{action.verb} <span className="font-medium text-[var(--omvra-color-text-inverse)]">{action.target}</span></p> : <p>{request.message}</p>}
      {request.fields.map(field => {
        const value = getValue(request, field);
        return (
          <label key={field.name} className="omvra-terminal-field">
            <span>{field.title}{field.required ? ' (required)' : ''}{field.description && <span className="omvra-terminal-muted"> {field.description}</span>}</span>
            {field.type === 'boolean'
              ? <NativeCheckbox checked={Boolean(value)} onChange={event => onValueChange(request, field, event.target.checked)} />
              : field.options?.length
                ? <select value={String(value)} onChange={event => onValueChange(request, field, event.target.value)}><option value="">Select…</option>{field.options.map(option => <option key={String(option)} value={String(option)}>{String(option)}</option>)}</select>
                : <input type={field.type === 'number' || field.type === 'integer' ? 'number' : 'text'} value={String(value)} onChange={event => onValueChange(request, field, event.target.value)} />}
          </label>
        );
      })}
      <div className="mt-1.5 flex flex-col">
        {choices.map((choice, index) => (
          <button key={choice.label} type="button" className="omvra-terminal-choice" disabled={busy || choice.disabled} onClick={choice.choose}>
            <span className="omvra-terminal-muted" aria-hidden="true">{index + 1}</span> {choice.label}
          </button>
        ))}
      </div>
    </div>
  );
}
