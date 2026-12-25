import { useState } from 'react';
import { Archive } from 'lucide-react';
import { normalizeAutoArchivePolicy } from '../../../../electron/domain/auto-archive.mjs';
import type { AutoArchivePolicy, ProjectMilestone, StorageMeter, Task } from '../../types';
import { FeatheredScrollList } from '../FeatheredScrollList';
import { TaskCheckboxControl } from '../TaskCheckboxControl';
import { Button } from '../ui/button';
import { SearchInput } from '../ui/search-input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select';
import { FileButton, NumberField, SettingsCard, SettingsEmpty, SettingsField, SettingsPage } from './SettingsLayout';
import { WorkspaceFolderSettings } from './WorkspaceFolderSettings';

export interface DataSettingsProps {
  tasks: Task[];
  milestones: ProjectMilestone[];
  autoArchivePolicy?: AutoArchivePolicy;
  storageMeter: StorageMeter;
  onAutoArchivePolicyChange: (policy: AutoArchivePolicy) => void;
  onRestoreTasks: (taskIds: string[]) => void;
  onRestoreMilestones: (milestoneIds: string[]) => void;
  onExportArchive: () => Promise<boolean>;
  onImportArchive: (file: File) => Promise<void>;
  onNukeLocalData: () => void;
  onExportWorkspaceBackup: () => Promise<boolean>;
  onImportTasksAndProjects: (file: File) => void;
}

export function DataSettings({
  tasks, milestones, autoArchivePolicy, storageMeter, onAutoArchivePolicyChange, onRestoreTasks, onRestoreMilestones,
  onExportArchive, onImportArchive, onNukeLocalData, onExportWorkspaceBackup, onImportTasksAndProjects,
}: DataSettingsProps) {
  const [search, setSearch] = useState('');
  const [selectedIds, setSelectedIds] = useState<ReadonlySet<string>>(new Set());
  const policy = normalizeAutoArchivePolicy(autoArchivePolicy);
  const query = search.trim().toLocaleLowerCase();
  const archived = [
    ...tasks.filter(task => task.archived).map(task => ({ key: `task-${task.id}`, id: task.id, title: task.title, kind: 'Task', text: `${task.title} ${task.project || ''}` })),
    ...milestones.filter(milestone => milestone.archived).map(milestone => ({ key: `milestone-${milestone.id}`, id: milestone.id, title: milestone.title, kind: 'Milestone', text: milestone.title })),
  ];
  const visible = archived.filter(item => item.text.toLocaleLowerCase().includes(query));
  const selected = visible.filter(item => selectedIds.has(item.key));
  const usagePercent = Math.min(100, Math.max(0, storageMeter.usagePercent));

  const select = (key: string, checked: boolean) => setSelectedIds(current => {
    const next = new Set(current);
    if (checked) next.add(key); else next.delete(key);
    return next;
  });
  const unarchive = () => {
    onRestoreTasks(selected.filter(item => item.kind === 'Task').map(item => item.id));
    onRestoreMilestones(selected.filter(item => item.kind === 'Milestone').map(item => item.id));
    setSelectedIds(new Set());
  };

  return (
    <SettingsPage title="Data & backup" description="Where your workspace is kept, and how to back it up, archive it and bring it back.">
      <WorkspaceFolderSettings />

      <SettingsCard
        tone="plain"
        title="Backup and restore"
        description="A backup holds your tasks, projects, people, milestones, workflows and preferences. It also holds the access token for connected apps, so keep it private. Attached files and agent sessions are not included."
        actions={(
          <>
            <Button type="button" variant="tertiary" onClick={() => { void onExportWorkspaceBackup(); }}>Back up data</Button>
            <FileButton label="Workspace backup" onFile={onImportTasksAndProjects}>Restore data</FileButton>
          </>
        )}
      />

      <SettingsCard title="Archiving">
        <SettingsField label="Archive finished tasks by itself" htmlFor="auto-archive-mode">
          <Select value={policy.mode} onValueChange={(mode: AutoArchivePolicy['mode']) => onAutoArchivePolicyChange({ ...policy, mode, enabledAt: new Date().toISOString() })}>
            <SelectTrigger id="auto-archive-mode"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="off">Off</SelectItem>
              <SelectItem value="after-completion">Some days after they are done</SelectItem>
              <SelectItem value="on-completion">As soon as they are done</SelectItem>
            </SelectContent>
          </Select>
        </SettingsField>
        {policy.mode === 'after-completion' && (
          <SettingsField label="Days after completion" htmlFor="auto-archive-days" hint="Tasks with no known finish date are skipped.">
            <NumberField id="auto-archive-days" min={1} max={36500} step={1} value={policy.days} isValid={days => Number.isInteger(days) && days >= 1 && days <= 36500} error="Enter a whole number from 1 to 36500." onChange={days => onAutoArchivePolicyChange({ ...policy, days })} />
          </SettingsField>
        )}
        {policy.mode === 'on-completion' && <p className="omvra-hint">Tasks that are already done are archived too.</p>}
        <p className="omvra-hint">Done means any column you marked as Done in Settings → Tasks. A task stays if another one waits for it or an agent is working on it. A task you bring back stays until you finish it again.</p>
      </SettingsCard>

      <SettingsCard title="Archived work" description="Bring back tasks and milestones, with their history and links." actions={(
        <>
          <Button type="button" variant="tertiary" disabled={!visible.length} onClick={() => setSelectedIds(new Set(visible.map(item => item.key)))}>Select all matching</Button>
          <Button type="button" variant="tertiary" disabled={!selected.length} onClick={unarchive}>Unarchive selected</Button>
        </>
      )}>
        <SearchInput aria-label="Search archived work" placeholder="Search archived work…" value={search} onChange={event => setSearch(event.target.value)} />
        {visible.length ? (
          <FeatheredScrollList className="omvra-surface max-h-60" scrollClassName="max-h-60">
            {visible.map(item => (
              <label key={item.key} className="flex min-h-10 cursor-pointer items-center gap-2 border-b border-[var(--omvra-color-border-subtle)] px-3 last:border-b-0 hover:bg-[var(--omvra-color-surface-hover)]">
                <TaskCheckboxControl ariaLabel={`Select ${item.kind.toLowerCase()}: ${item.title}`} checked={selectedIds.has(item.key)} onCheckedChange={checked => select(item.key, checked)} />
                <span className="shrink-0 text-xs text-[var(--omvra-color-text-muted)]">{item.kind}</span>
                <span className="min-w-0 flex-1 truncate" title={item.title}>{item.title}</span>
              </label>
            ))}
          </FeatheredScrollList>
        ) : <SettingsEmpty icon={<Archive strokeWidth={1.5} aria-hidden="true" />} title="No archived work" description={query ? 'No archived work matches this search.' : 'Tasks and milestones you archive show up here.'} />}
      </SettingsCard>

      <SettingsCard tone="plain" title="Archive file" description="What you import stays in the archive. Anything you already have is kept." actions={(
        <>
          <Button type="button" variant="tertiary" disabled={!archived.length} onClick={() => { void onExportArchive(); }}>Export archive</Button>
          <FileButton label="Archive file" onFile={file => { void onImportArchive(file); }}>Import archive</FileButton>
        </>
      )} />

      <SettingsCard title="Storage usage" description={`${formatBytes(storageMeter.usedBytes)} used${storageMeter.totalBytes === null ? '' : ` of ${formatBytes(storageMeter.totalBytes)} available (${storageMeter.usagePercent}%)`}`}>
        <div className="h-2 overflow-hidden rounded-full bg-[var(--omvra-color-surface-control)]" aria-hidden="true">
          <div className="h-full rounded-full bg-[var(--omvra-color-indicator-neutral)]" style={{ width: `${usagePercent}%` }} />
        </div>
        <p className="omvra-hint [overflow-wrap:anywhere]">Source: {storageMeter.sourceLabel}</p>
      </SettingsCard>

      <SettingsCard tone="plain" title="Erase everything on this computer" description="Deletes everything Omvra keeps on this computer. This cannot be undone." actions={(
        <Button type="button" variant="destructive-subtle" onClick={onNukeLocalData}>Erase everything on this computer</Button>
      )} />
    </SettingsPage>
  );
}

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 ** 2) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 ** 3) return `${(bytes / 1024 ** 2).toFixed(2)} MB`;
  return `${(bytes / 1024 ** 3).toFixed(1)} GB`;
}
