import { getInitials } from '../domain/people';

/** The person's initials. Decorative: the name is always next to it. */
export function PersonAvatar({ name, size = 'list' }: { name: string; size?: 'small' | 'list' | 'profile' }) {
  return <span className="person-avatar" data-size={size} aria-hidden="true">{getInitials(name)}</span>;
}
