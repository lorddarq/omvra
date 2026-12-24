import { getInitials } from '../domain/people';
import { AgentIcon } from './icons/AgentIcon';

type AvatarSize = 'small' | 'list' | 'profile';

/** The person's initials. Decorative: the name is always next to it. */
export function PersonAvatar({ name, size = 'list' }: { name: string; size?: AvatarSize }) {
  return <span className="person-avatar" data-size={size} aria-hidden="true">{getInitials(name)}</span>;
}

/** Initials for a person, the agent icon for an agent. */
export function ContributorAvatar({ name, kind, size = 'list' }: { name: string; kind?: string; size?: AvatarSize }) {
  if (kind !== 'agentic') return <PersonAvatar name={name} size={size} />;
  return <span className="person-avatar" data-size={size} aria-hidden="true"><AgentIcon className={size === 'small' ? 'size-3' : size === 'profile' ? 'size-5' : 'size-4'} /></span>;
}
