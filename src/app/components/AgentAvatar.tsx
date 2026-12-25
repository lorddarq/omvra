import type { Person } from '../types';
import { AGENT_PROVIDER_LABELS } from '../utils/agentPreferences';
import { ProviderIcon } from './icons/ProviderIcons';
import { ContributorAvatar } from './PersonAvatar';

export const iconOf = (provider: Person['providerPreference']) => (provider === 'acp' ? 'other' : provider);

/** An agent with the mark of the app it runs in. */
export function AgentAvatar({ agent, size = 'list' }: { agent: Pick<Person, 'name' | 'providerPreference'>; size?: 'list' | 'profile' }) {
  const provider = iconOf(agent.providerPreference);
  return (
    <span className="agents-avatar" data-size={size}>
      <ContributorAvatar name={agent.name} kind="agentic" size={size} />
      {provider && <span><ProviderIcon provider={provider} className={size === 'profile' ? 'size-3.5' : 'size-2.5'} /><span className="sr-only">{AGENT_PROVIDER_LABELS[agent.providerPreference!]}</span></span>}
    </span>
  );
}
