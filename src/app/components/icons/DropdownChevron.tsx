import { ChevronDown } from 'lucide-react';

export function DropdownChevron({ className = 'size-3.5' }: { className?: string }) {
  return <ChevronDown className={`shrink-0 ${className}`} aria-hidden="true" />;
}
