import type { FolderTone } from '../utils/dataFolder';
import { AtomSpinner } from './ui/AtomSpinner';

const FILLS: Record<Exclude<FolderTone, 'busy'>, string> = { positive: '#55C043', warning: '#9A6700', danger: '#CD0000' };

export function FolderStateIcon({ tone, className = '' }: { tone: FolderTone; className?: string }) {
  if (tone === 'busy') return <AtomSpinner className={className} aria-hidden="true" />;
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" className={`shrink-0 ${className}`} aria-hidden="true" focusable="false">
      <circle cx="8" cy="8" r="7" fill={FILLS[tone]} />
      <path d={tone === 'positive' ? 'M5 8.2L7.1 10.2L11 6' : 'M8 4.7V8.7M8 11.2V11.3'} stroke="white" strokeWidth={tone === 'positive' ? 1.5 : 1.6} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
