import { X } from 'lucide-react';
import type { AgentProvider } from '../types';
import { AGENT_PROVIDER_LABELS } from '../utils/agentPreferences';
import { ProviderIcon } from './icons/ProviderIcons';

interface SkillTagProps {
  name: string;
  /** Omvra does not have the skill, so the agent's provider has to. */
  isByName: boolean;
  provider?: AgentProvider;
  disabled?: boolean;
  onRemove: () => void;
}

export function SkillTag({ name, isByName, provider, disabled, onRemove }: SkillTagProps) {
  return (
    <li className="skill-tag">
      {isByName && <SkillProviderIcon provider={provider} />}
      <span className="truncate" title={name}>{name}</span>
      <button type="button" aria-label={`Remove ${name}`} disabled={disabled} onClick={onRemove}><X aria-hidden="true" /></button>
    </li>
  );
}

export function SkillProviderIcon({ provider }: { provider?: AgentProvider }) {
  return (
    <>
      <ProviderIcon provider={provider === 'claude' || provider === 'codex' ? provider : 'other'} className="size-3 shrink-0" />
      <span className="sr-only">From {provider && provider !== 'acp' ? AGENT_PROVIDER_LABELS[provider] : 'the provider'}: </span>
    </>
  );
}
