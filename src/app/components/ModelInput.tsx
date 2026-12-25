import { useEffect, useId, useState } from 'react';
import type { AgentProvider } from '../types';
import { CLAUDE_SHORT_NAMES, getModelProblem, type ListedModel } from '../utils/modelNames';
import { Button } from './ui/button';
import { Input } from './ui/input';

interface ModelInputProps {
  id: string;
  value: string;
  provider?: AgentProvider;
  /** The models the connected agent apps say they offer. */
  listed?: ListedModel[];
  placeholder: string;
  disabled?: boolean;
  /** The id of a hint shown elsewhere. */
  describedBy?: string;
  onChange: (value: string) => void;
}

/** A model name with suggestions. A name that looks wrong gets a warning, never a block: companies can give models their own names. */
export function ModelInput({ id, value, provider, listed = [], placeholder, disabled, describedBy, onChange }: ModelInputProps) {
  const listId = useId();
  const problemId = useId();
  const [settled, setSettled] = useState(value);
  // Wait for a pause, so a name is not called wrong while it is being typed.
  useEffect(() => {
    const timer = window.setTimeout(() => setSettled(value), 600);
    return () => window.clearTimeout(timer);
  }, [value]);

  const problem = !disabled && settled === value ? getModelProblem(value, provider, listed) : null;
  const suggestions = listed.length || (provider && provider !== 'claude') ? listed : CLAUDE_SHORT_NAMES;
  const { suggestion } = problem ?? {};

  return (
    <>
      <Input
        id={id}
        list={listId}
        value={value}
        placeholder={placeholder}
        disabled={disabled}
        spellCheck={false}
        autoCapitalize="none"
        autoCorrect="off"
        aria-describedby={[describedBy, problem && problemId].filter(Boolean).join(' ') || undefined}
        onChange={event => onChange(event.target.value)}
      />
      <datalist id={listId}>{suggestions.map(model => <option key={model.id} value={model.id} label={model.label} />)}</datalist>
      <div role="status">
        {problem && (
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 pt-1">
            <p id={problemId} className="omvra-hint" data-problem>{problem.message}</p>
            {suggestion && (
              <Button type="button" variant="link" onClick={() => { onChange(suggestion); setSettled(suggestion); document.getElementById(id)?.focus(); }}>
                Use {suggestion}
              </Button>
            )}
          </div>
        )}
      </div>
    </>
  );
}
