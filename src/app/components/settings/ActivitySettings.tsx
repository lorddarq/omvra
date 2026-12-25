import { Activity } from 'lucide-react';
import { LoadIcon } from '../icons/LoadIcon';
import { Button } from '../ui/button';
import type { McpStatusText } from './mcpStatus';
import { SettingsCard, SettingsEmpty, SettingsFacts, SettingsFigures, SettingsPage } from './SettingsLayout';
import { useCopy } from './useCopy';

interface ActivitySettingsProps {
  auditLog: McpAuditEntry[];
  auditSummary: McpAuditSummary | null;
  statusText: McpStatusText;
  boundUrl?: string | null;
  restartPending: boolean;
  onRefresh: () => void;
}

export function ActivitySettings({ auditLog, auditSummary, statusText, boundUrl, restartPending, onRefresh }: ActivitySettingsProps) {
  const [copied, copy] = useCopy();
  return (
    <SettingsPage title="Activity" description="See what connected apps recently did in your workspace.">
      <SettingsCard tone="plain" title="Activity log" description="What connected apps asked Omvra to do. Kept on this computer. Look here when something changed that you didn’t expect." actions={(
        <>
          <Button type="button" variant="tertiary" onClick={onRefresh}>Refresh</Button>
          <Button type="button" variant="tertiary" onClick={() => { void copy(JSON.stringify(auditLog, null, 2)); }}>{copied ? 'Copied' : 'Copy'}</Button>
          <Button type="button" variant="tertiary" onClick={() => exportLog(auditLog)}>Export log</Button>
        </>
      )} />

      <AuditSummary summary={auditSummary} />

      {auditLog.length === 0 ? (
        <SettingsCard>
          <SettingsEmpty icon={<Activity strokeWidth={1.5} aria-hidden="true" />} title="Nothing here yet" description="Connect an app and its requests show up here." />
        </SettingsCard>
      ) : (
        <SettingsCard title="Recent requests">
          <ul className="settings-list settings-log" tabIndex={0} aria-label="Recent requests">
            {auditLog.map(entry => <LogEntry key={entry.auditId} entry={entry} />)}
          </ul>
        </SettingsCard>
      )}

      <SettingsCard title="Connection">
        <SettingsFacts facts={[
          ['Service', statusText.listener],
          ['Connection', statusText.connection],
          ['Access token', statusText.authentication],
          ...(boundUrl ? [['Address', boundUrl] as [string, string]] : []),
        ]} />
        <p className="omvra-hint">{restartPending ? 'Restart the connection service to use your changes.' : 'Your settings are in use.'}</p>
      </SettingsCard>
    </SettingsPage>
  );
}

function formatRate(value: number | null) {
  if (value === null) return 'n/a';
  const percent = value * 100;
  return `${Number.isInteger(percent) ? percent : percent.toFixed(1)}%`;
}

function AuditSummary({ summary }: { summary: McpAuditSummary | null }) {
  if (!summary || summary.sampleSize === 0) {
    return (
      <SettingsCard>
        <SettingsEmpty icon={<LoadIcon aria-hidden="true" />} title="No summary yet" description="How many requests worked, and how fast, shows up here." />
      </SettingsCard>
    );
  }
  const { overall } = summary;
  const agents = (summary.by.agent || []).slice(0, 3);
  return (
    <>
      <SettingsCard title="Summary" description={`${summary.sampleSize} recent request${summary.sampleSize === 1 ? '' : 's'}. Private details are left out.`}>
        <SettingsFigures figures={[
          ['Success', formatRate(overall.successRate)],
          ['Failure', formatRate(overall.failureRate)],
          ['Denied', formatRate(overall.deniedRate)],
          ['Typical time', overall.duration.medianMs === null ? 'n/a' : `${overall.duration.medianMs} ms`],
        ]} />
        {overall.duration.sampleSize === 0 && <p className="omvra-hint">These requests were saved without timing.</p>}
      </SettingsCard>
      {agents.length > 0 && (
        <SettingsCard title="By app">
          <SettingsFacts facts={agents.map(agent => [agent.key === 'unknown' ? 'Unknown' : agent.key, `${agent.count} · ${formatRate(agent.successRate)} success`])} />
        </SettingsCard>
      )}
    </>
  );
}

function LogEntry({ entry }: { entry: McpAuditEntry }) {
  const date = new Date(entry.timestamp || '');
  const time = Number.isNaN(date.getTime()) ? entry.timestamp || 'Unknown time' : date.toLocaleString();
  const facts: Array<[string, string]> = [];
  if (entry.agent || entry.clientName) facts.push(['Agent or client', [entry.agent || 'unknown', entry.clientName && `${entry.clientName}${entry.clientVersion ? ` ${entry.clientVersion}` : ''}`].filter(Boolean).join(' · ')]);
  if (entry.taskId) facts.push(['Task', String(entry.taskId)]);
  if (typeof entry.durationMs === 'number') facts.push(['Duration', `${entry.durationMs} ms`]);
  if (entry.failureClass) facts.push(['Failure', String(entry.failureClass)]);
  if (entry.reason) facts.push(['Reason', String(entry.reason).slice(0, 160)]);
  if (entry.transport) facts.push(['Connection type', String(entry.transport)]);
  if (entry.capabilityProfile) facts.push(['Access', String(entry.capabilityProfile)]);
  if (entry.origin) facts.push(['Origin', String(entry.origin)]);
  facts.push(['Reference', entry.auditId]);
  return (
    <li>
      <p className="[overflow-wrap:anywhere]">{entry.toolName || entry.method || entry.type || 'mcp_event'}</p>
      <p className="omvra-hint">{[entry.outcome, time].filter(Boolean).join(' · ')}</p>
      <SettingsFacts facts={facts} />
    </li>
  );
}

function exportLog(auditLog: McpAuditEntry[]) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(auditLog, null, 2)], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `omvra-mcp-audit-${new Date().toISOString().slice(0, 10)}.json`;
  link.click();
  URL.revokeObjectURL(url);
}
