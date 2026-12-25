import { X } from 'lucide-react';
import { useEffect, useRef, useState, type ComponentType, type ReactNode } from 'react';
import { AgentIcon } from './icons/AgentIcon';
import {
  AboutIcon, GaugeIcon, HelpIcon, HistoryIcon, LayersIcon, PlugIcon, SlidersIcon, TasksIcon, UpdatesIcon, WindowPointerIcon,
} from './icons/SettingsIcons';
import { WorkflowsIcon } from './icons/WorkflowsIcon';
import { SETTINGS_PAGE_GROUPS, type SettingsPageId } from './settings/settingsPages';
import { Button } from './ui/button';
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetTitle } from './ui/sheet';

const PAGE_ICONS: Record<SettingsPageId, ComponentType<{ className?: string }>> = {
  general: SlidersIcon,
  tasks: TasksIcon,
  workflows: WorkflowsIcon,
  acp: AgentIcon,
  mcp: PlugIcon,
  troubleshooting: GaugeIcon,
  activity: WindowPointerIcon,
  'agent-activity-cache': HistoryIcon,
  data: LayersIcon,
  about: AboutIcon,
  updates: UpdatesIcon,
  help: HelpIcon,
};

interface SettingsPanelProps {
  isOpen: boolean;
  onClose: () => void;
  page: SettingsPageId;
  onPageChange: (page: SettingsPageId) => void;
  renderPage: (page: SettingsPageId) => ReactNode;
}

export function SettingsPanel({ isOpen, onClose, page, onPageChange, renderPage }: SettingsPanelProps) {
  const nav = useRef<HTMLElement>(null);
  return (
    <Sheet open={isOpen} onOpenChange={open => { if (!open) onClose(); }}>
      <SheetContent
        data-draft-free // Settings save as you go, so newer work may load behind them.
        className="omvra-settings-sheet !bottom-[var(--omvra-space-window-sheet)] !left-auto !right-[var(--omvra-space-window-sheet)] !top-[var(--omvra-space-window-sheet)] !h-auto !w-[min(650px,calc(100vw-16px))] !translate-x-0 !translate-y-0 gap-0 overflow-hidden rounded-l-[calc(var(--omvra-radius-dialog)*var(--omvra-corner-scale))] rounded-r-[calc(var(--omvra-radius-sheet)*var(--omvra-corner-scale))] border-0 bg-card p-2 shadow-[0_2px_8px_rgba(0,0,0,0.10),0_-6px_12px_rgba(0,0,0,0.10),0_14px_28px_rgba(0,0,0,0.10)] sm:max-w-none"
        overlayClassName="omvra-settings-overlay"
        showClose={false}
        onOpenAutoFocus={event => {
          event.preventDefault();
          nav.current?.querySelector<HTMLElement>('[aria-current]')?.focus();
        }}
      >
        <SheetTitle className="sr-only">Settings</SheetTitle>
        <SheetDescription className="sr-only">Preferences, agent connections, local data, updates and help.</SheetDescription>
        <div className="settings-frame">
          <nav ref={nav} className="settings-nav" aria-label="Settings pages">
            {SETTINGS_PAGE_GROUPS.map(group => (
              <div key={group.label}>
                <h3>{group.label}</h3>
                <ul>
                  {group.pages.map(([id, label]) => {
                    const Icon = PAGE_ICONS[id];
                    return (
                      <li key={id}>
                        <button type="button" aria-current={page === id ? 'page' : undefined} onClick={() => onPageChange(id)}>
                          <Icon className="size-[18px]" aria-hidden="true" />
                          {label}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </nav>
          <SettingsPages page={page} renderPage={renderPage} />
        </div>
      </SheetContent>
    </Sheet>
  );
}

/** Pages stay in place once opened, so half-finished text is still there when you come back. */
function SettingsPages({ page, renderPage }: Pick<SettingsPanelProps, 'page' | 'renderPage'>) {
  const [opened, setOpened] = useState<SettingsPageId[]>([page]);
  const scroll = useRef<HTMLDivElement>(null);
  if (!opened.includes(page)) setOpened([...opened, page]);
  useEffect(() => { scroll.current?.scrollTo(0, 0); }, [page]);
  return (
    <div className="settings-content">
      <div ref={scroll} className="settings-scroll">
        {opened.map(id => <div key={id} hidden={id !== page}>{renderPage(id)}</div>)}
      </div>
      <SheetClose asChild>
        <Button type="button" variant="ghost" size="icon" className="settings-close" aria-label="Close settings"><X className="size-4" aria-hidden="true" /></Button>
      </SheetClose>
    </div>
  );
}
