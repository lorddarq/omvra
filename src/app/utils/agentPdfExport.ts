import type { AgentReportRow, AgentsReport } from '../domain/agents.ts';
import { countOf } from '../domain/allocationReport.ts';
import { AGENT_PROVIDER_LABELS } from './agentPreferences.ts';
import { buildPdfDocument, createPdfFileName, escapeHtml, renderFieldsSection } from './pdfExport.ts';
import type { ReportOptions, ReportSetup } from './reportOptions.ts';
import { formatReportDate, renderBasis, reportStyles } from './reportPdf.ts';

const cell = (total: number) => (total === 0 ? 'None' : String(total));
const renderNumbers = (row: Omit<AgentReportRow, 'agent' | 'name' | 'role' | 'removed'>) => (
  `<td>${cell(row.led)}</td><td>${cell(row.helped)}</td><td>${row.logged}</td><td>${row.reporting}</td><td>${escapeHtml(row.tokens)}</td>`
);

function renderAgentsTable({ rows, total }: AgentsReport, names: boolean): string {
  if (rows.length === 0) return '<p class="empty">No agents yet.</p>';
  return `<table>
    <colgroup><col style="width:38%"><col style="width:9%"><col style="width:10%"><col style="width:12%"><col style="width:16%"><col style="width:15%"></colgroup>
    <thead><tr><th>Agent</th><th>Led</th><th>Helped</th><th>Logged</th><th>Sessions reporting</th><th>Est. tokens</th></tr></thead>
    <tbody>${names ? rows.map(row => `<tr>
      <td><strong>${escapeHtml(row.name)}</strong>${row.role ? ` <span class="muted">${escapeHtml(row.role)}</span>` : ''}${row.removed ? ' <span class="muted">(removed)</span>' : ''}</td>${renderNumbers(row)}
    </tr>`).join('') : ''}${rows.length > 1 || !names ? `<tr class="total"><td>${rows.length === 1 ? '1 agent' : `All ${countOf(rows.length, 'agent')}`}</td>${renderNumbers(total)}</tr>` : ''}</tbody>
  </table>`;
}

function renderTasks(report: AgentsReport, finished: boolean, names: boolean): string {
  const tasks = report.tasks.filter(task => task.finished === finished);
  if (tasks.length === 0) return `<p class="empty">No ${finished ? 'completed' : 'open'} tasks.</p>`;
  const withAgent = names && !report.agent;
  return `<table>
    <colgroup><col style="width:${withAgent ? 34 : 40}%"><col style="width:13%"><col style="width:20%">${withAgent ? '<col style="width:17%">' : ''}<col style="width:${withAgent ? 16 : 27}%"></colgroup>
    <thead><tr><th>Task</th><th>Status</th><th>Project</th>${withAgent ? '<th>Agent</th>' : ''}<th>Ends</th></tr></thead>
    <tbody>${tasks.map(task => `<tr>
      <td><strong>${escapeHtml(task.title)}</strong></td><td>${escapeHtml(task.status)}</td><td class="muted">${escapeHtml(task.project ?? '–')}</td>${withAgent ? `<td>${escapeHtml(task.agent)}</td>` : ''}
      <td${task.late ? ' class="late"' : ''}>${escapeHtml(task.date ?? 'No date')}${task.late ? ', late' : ''}</td>
    </tr>`).join('')}</tbody></table>`;
}

export function buildAgentReportHtml(report: AgentsReport, { include, names }: Pick<ReportOptions, 'include' | 'names'>, exportedAt = new Date()): string {
  const { agent, rows, total } = report;
  const title = agent ? (names ? agent.name : 'One agent') : 'All agents';
  const setup = agent && names ? [
    { label: 'Role', value: agent.role },
    { label: 'Agent app', value: agent.providerPreference ? AGENT_PROVIDER_LABELS[agent.providerPreference] : 'Not set' },
    { label: 'Model', value: agent.modelPreference || 'Not set' },
    { label: 'Preferred skills', value: agent.preferredSkills?.join(', ') || 'None' },
  ] : [];
  return buildPdfDocument({
    eyebrow: 'Agent report',
    title,
    entityLabel: 'ID',
    entityId: agent?.id ?? '',
    exportedAt: exportedAt.toISOString(),
    projectLabels: [],
    meta: [`Exported: ${formatReportDate(exportedAt)}`, `Covers: ${agent ? 'one agent' : countOf(rows.length, 'agent')}`],
    styles: reportStyles(`${title} · Agent report`),
    sections: [
      ...(include.includes('summary') ? [{
        title: 'Summary',
        body: renderFieldsSection([
          ...setup,
          { label: 'Tasks', value: `${total.led} led, ${total.helped} helped on` },
          { label: 'Logged time', value: total.logged },
          { label: 'Estimated tokens', value: total.tokens },
          { label: 'Sessions that said how much they used', value: total.reporting === '–' ? 'None to count' : total.reporting },
        ]),
      }] : []),
      ...(agent ? [] : [{ title: 'Use by agent', body: renderAgentsTable(report, names) }]),
      ...(include.includes('open') ? [{ title: 'Open work', body: renderTasks(report, false, names) }] : []),
      ...(include.includes('done') ? [{ title: 'Completed work', body: renderTasks(report, true, names) }] : []),
      { title: 'How these figures are made', body: renderBasis(report.basis) },
    ],
  });
}

export function agentReportSetup(agents: Array<{ id: string; name: string }>, build: (agentId?: string) => AgentsReport): ReportSetup {
  const reportFor = ({ covers }: ReportOptions) => build(covers === 'all' ? undefined : covers);
  return {
    title: 'Export agent report',
    covers: [{ id: 'all', label: 'All agents' }, ...agents.map(agent => ({ id: agent.id, label: agent.name }))],
    include: [{ id: 'summary', label: 'Summary' }, { id: 'open', label: 'Open and late tasks' }, { id: 'done', label: 'Completed tasks', off: true }],
    namesDetail: 'With role, logged time and tokens',
    totalsDetail: 'Agent counts and totals, for sharing outside the team',
    buildHtml: options => buildAgentReportHtml(reportFor(options), options),
    fileName: ({ covers, names }) => {
      const agent = names ? agents.find(item => item.id === covers) : undefined;
      return createPdfFileName(agent?.name ?? 'agents', 'agents', agent ? 'agent-report' : 'report');
    },
    entityLabel: 'agent',
  };
}
