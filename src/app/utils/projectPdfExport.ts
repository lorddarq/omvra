import type { AllocationReport } from '../domain/allocationReport.ts';
import type { ProjectReport, ProjectReportTask } from '../domain/projects.ts';
import { buildPdfDocument, createPdfFileName, escapeHtml, renderFieldsSection } from './pdfExport.ts';
import type { ReportOptions, ReportSetup } from './reportOptions.ts';
import { formatReportDate, renderAllocationTable, renderBasis, renderProgressBar, renderSides, renderSplitBar, reportStyles } from './reportPdf.ts';

const ALL: ReportOptions = { covers: 'all', include: ['summary', 'milestones', 'open'], names: true };

function renderTasks(tasks: ProjectReportTask[], names: boolean, empty: string): string {
  if (tasks.length === 0) return `<p class="empty">${empty}</p>`;
  const describeOwner = ({ owner }: ProjectReportTask) => {
    if (!owner) return 'No one';
    const kind = owner.kind === 'agentic' ? 'agent' : 'person';
    return names ? `${escapeHtml(owner.name)} (${kind})` : `${kind === 'agent' ? 'Agent' : 'Person'}`;
  };
  return `<table>
    <colgroup><col style="width:36%"><col style="width:13%"><col style="width:20%"><col style="width:16%"><col style="width:15%"></colgroup>
    <thead><tr><th>Task</th><th>Status</th><th>Milestone</th><th>Assigned to</th><th>Ends</th></tr></thead>
    <tbody>${tasks.map(task => `<tr>
      <td><strong>${escapeHtml(task.title)}</strong></td><td>${escapeHtml(task.status)}</td><td class="muted">${escapeHtml(task.milestone ?? '–')}</td>
      <td>${describeOwner(task)}</td>
      <td${task.late ? ' class="late"' : ''}>${escapeHtml(task.date ?? 'No date')}${task.late ? ', late' : ''}</td>
    </tr>`).join('')}</tbody></table>`;
}

const renderAllocation = (allocation: AllocationReport, names: boolean) => `${renderSides(allocation)}${names ? renderAllocationTable(allocation) : ''}`;
const describeTokens = ({ agents, tokens }: AllocationReport) => (agents.count > 0 ? `${tokens} for ${agents.count === 1 ? agents.label : `all ${agents.label}`}` : 'No agents worked on this');
const describeLogged = ({ agents, people }: AllocationReport) => `Agents: ${agents.logged.toLowerCase()}. People: ${people.logged.toLowerCase()}`;

/** The project page as a printable report, for the whole project or one of its milestones. */
export function buildProjectReportHtml(report: ProjectReport, options: ReportOptions = ALL, exportedAt = new Date()): string {
  const { project } = report;
  const { include, names } = options;
  const only = report.milestones.find(item => item.id === options.covers);
  const allocation = only?.allocation ?? report.allocation;
  const planned = report.milestones.filter(item => item.milestone && !item.milestone.archived);
  const worked = report.milestones.filter(item => item.allocation && item.allocation.rows.length > 0);
  const covered = report.groups.filter(group => group.counted)
    .map(group => ({ ...group, tasks: group.tasks.filter(task => !only || task.milestoneId === (only.milestone?.id ?? null)) }));
  const open = covered.filter(group => !group.finished).flatMap(group => group.tasks);
  const done = covered.filter(group => group.finished).flatMap(group => group.tasks);
  const health = only ? only.healthLabel : report.healthLabel;
  const covers = only ? only.title : 'whole project';
  return buildPdfDocument({
    eyebrow: 'Project report',
    title: project.name,
    entityLabel: 'ID',
    entityId: project.id,
    exportedAt: exportedAt.toISOString(),
    projectLabels: [],
    meta: [`Exported: ${formatReportDate(exportedAt)}`, `Covers: ${covers}`, ...(health ? [`Health: ${health.toLowerCase()}`] : [])],
    styles: reportStyles(`${project.name} · Project report`),
    sections: [
      ...(include.includes('summary') ? [{
        title: 'Summary',
        body: only ? renderFieldsSection([
          { label: 'Health', value: health },
          { label: 'Progress', value: only.progress },
          { label: 'Ends', value: only.milestone ? `${formatReportDate(only.date)}${only.overdue ? ', overdue' : ''}` : '' },
          { label: 'Estimated tokens', value: describeTokens(allocation) },
          { label: 'Contributors', value: allocation.crew },
          { label: 'Logged time', value: describeLogged(allocation) },
        ]) : `${report.description ? `<p class="description">${escapeHtml(report.description)}</p>` : ''}${renderFieldsSection([
          { label: 'Health', value: report.risks.length > 0 ? `${report.healthLabel}: ${report.risks.join('. ')}` : report.healthLabel },
          { label: 'Progress', value: report.progress },
          { label: 'Open work', value: report.openWork },
          { label: 'Estimated tokens', value: describeTokens(allocation) },
          { label: 'Contributors', value: allocation.crew },
          { label: 'Logged time', value: describeLogged(allocation) },
        ])}`,
      }] : []),
      ...(include.includes('summary') && !only ? [{
        title: 'Milestones',
        body: planned.length === 0 ? '<p class="empty">No milestones yet.</p>' : planned.map(item => `<div class="milestone">
          <div class="between"><h3>${escapeHtml(item.title)}</h3><div>${escapeHtml(item.progress)} &nbsp; <span class="${item.overdue ? 'late' : 'muted'}">${escapeHtml(formatReportDate(item.date))}${item.overdue ? ', overdue' : ''}</span> &nbsp; <span class="${item.health}">${escapeHtml(item.healthLabel)}</span></div></div>
          ${renderProgressBar(item.percent)}
          <div class="muted">${escapeHtml((names ? item.allocation?.crewNames : item.allocation?.crew) ?? 'No one yet.')}</div>
        </div>`).join(''),
      }] : []),
      { title: only ? 'Allocation' : 'Allocation across the project', body: renderAllocation(allocation, names) },
      ...(include.includes('milestones') && !only ? [{
        title: 'Allocation by milestone',
        body: worked.map(item => `<h3 class="between"><span>${escapeHtml(item.title)}</span><span class="muted">${escapeHtml(item.allocation.crew)}${item.allocation.hasShares && item.allocation.agents.count > 0 ? ` · agents ${escapeHtml(item.allocation.agents.share)}` : ''}</span></h3>
          ${item.allocation.hasShares ? `<div class="split${names ? '' : ' last'}">${renderSplitBar(item.allocation)}</div>` : ''}${names ? renderAllocationTable(item.allocation) : ''}`).join(''),
      }] : []),
      ...(include.includes('open') ? [{ title: 'Open work', body: renderTasks(open, names, 'No open tasks.') }] : []),
      ...(include.includes('done') ? [{ title: 'Completed work', body: renderTasks(done, names, 'No completed tasks.') }] : []),
      { title: 'How these figures are estimated', body: renderBasis(allocation.basis) },
    ],
  });
}

export function projectReportSetup(report: ProjectReport): ReportSetup {
  return {
    title: 'Export project report',
    covers: [{ id: 'all', label: 'Whole project' }, ...report.milestones.filter(item => item.allocation).map(item => ({ id: item.id, label: item.title }))],
    include: [
      { id: 'summary', label: 'Summary and milestones' }, { id: 'milestones', label: 'Allocation by milestone' },
      { id: 'open', label: 'Open and late tasks' }, { id: 'done', label: 'Completed tasks', off: true },
    ],
    namesDetail: 'With role, estimate, logged time and tokens',
    totalsDetail: 'Agent and people counts, for sharing outside the team',
    buildHtml: options => buildProjectReportHtml(report, options),
    fileName: () => createPdfFileName(report.project.name, 'project', 'project-report'),
    entityLabel: 'project',
  };
}
