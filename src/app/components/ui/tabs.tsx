import type { KeyboardEvent, ReactNode } from 'react';

interface TabListProps<Value extends string> {
  /** Names the group for screen readers. */
  label: string;
  /** Links tabs to their TabPanel. Unique on the page. */
  id: string;
  value: Value;
  tabs: ReadonlyArray<{ value: Value; label: string }>;
  className?: string;
  onChange: (value: Value) => void;
}

/** Tabs that switch what is below them. Left, right, Home and End move between them. */
export function TabList<Value extends string>({ label, id, value, tabs, className = '', onChange }: TabListProps<Value>) {
  const move = (event: KeyboardEvent<HTMLDivElement>) => {
    const index = tabs.findIndex(tab => tab.value === value);
    const next = { ArrowRight: (index + 1) % tabs.length, ArrowLeft: (index - 1 + tabs.length) % tabs.length, Home: 0, End: tabs.length - 1 }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    onChange(tabs[next].value);
    event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus();
  };
  return (
    <div role="tablist" aria-label={label} className={`flex items-center gap-4 ${className}`} onKeyDown={move}>
      {tabs.map(tab => (
        <button
          key={tab.value}
          type="button"
          role="tab"
          id={`${id}-tab-${tab.value}`}
          aria-selected={tab.value === value}
          aria-controls={`${id}-panel`}
          data-state={tab.value === value ? 'active' : 'inactive'}
          tabIndex={tab.value === value ? 0 : -1}
          className="omvra-tab"
          onClick={() => onChange(tab.value)}
        >
          {tab.label}
        </button>
      ))}
    </div>
  );
}

export function TabPanel({ id, value, className, children }: { id: string; value: string; className?: string; children: ReactNode }) {
  return <div role="tabpanel" id={`${id}-panel`} aria-labelledby={`${id}-tab-${value}`} className={className}>{children}</div>;
}
