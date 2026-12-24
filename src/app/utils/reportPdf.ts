// Parts shared by the project and agent reports. Every figure arrives as finished text from
// domain/allocationReport.ts, so a report shows exactly what the screen shows.
import type { AllocationReport, AllocationRow, AllocationSide } from '../domain/allocationReport.ts';
import { parseISODateLocal } from './date.ts';
import { escapeHtml } from './pdfExport.ts';

/** Unlike the short exports, a report runs over pages: it has margins and page numbers, and only rows stay whole. */
export function reportStyles(footer: string): string {
  // Inside a CSS string, so line breaks and quotes need escaping. "<" could end the style element.
  const label = footer.replace(/[\\"<]/g, character => `\\${character.charCodeAt(0).toString(16)} `).replace(/\s+/g, ' ');
  return `
    @page {
      margin: 28px 28px 44px;
      @bottom-left { content: "${label}"; color: #71717a; font: 10px Inter, system-ui, sans-serif; max-width: 560px; overflow: hidden; white-space: nowrap; }
      @bottom-right { content: "Page " counter(page) " of " counter(pages); color: #71717a; font: 10px Inter, system-ui, sans-serif; }
    }
    .page { padding: 0; }
    .section { break-inside: auto; }
    h2, h3, .split { break-after: avoid; }
    .split { margin-top: 6px; }
    .split.last { margin-bottom: 16px; }
    .field, .milestone, tr, .side { break-inside: avoid; }
    table { width: 100%; border-collapse: collapse; table-layout: fixed; margin-bottom: 18px; }
    th { padding: 6px 8px 6px 0; border-bottom: 1px solid #ededf0; color: #71717a; font-size: 10px; font-weight: 600; text-align: left; }
    td { padding: 9px 8px 9px 0; border-bottom: 1px solid #ededf0; overflow-wrap: anywhere; vertical-align: top; font-variant-numeric: tabular-nums; }
    td strong { font-weight: 650; }
    .muted { color: #71717a; }
    .late, .at-risk { color: #b42318; font-weight: 650; }
    .in-progress { color: #1459b3; font-weight: 650; }
    .complete { color: #16803c; font-weight: 650; }
    .total td { background: #f6f6f7; font-weight: 650; }
    .bar { display: flex; height: 5px; gap: 2px; border-radius: 3px; overflow: hidden; background: #ececee; }
    .bar span { background: #4a4a4f; }
    .bar .person { background: #b4b4ba; }
    .share { display: flex; align-items: center; gap: 8px; }
    .share .bar { flex: 1; }
    .share b { width: 44px; flex: none; white-space: nowrap; font-weight: 650; }
    .milestone { padding: 0 0 10px; margin-bottom: 10px; border-bottom: 1px solid #ededf0; }
    .milestone .bar { margin: 6px 0; }
    .between { display: flex; justify-content: space-between; gap: 14px; }
    .between > :first-child { min-width: 0; overflow-wrap: anywhere; }
    .between > :last-child { flex: none; }
    h3 { margin: 0; font-size: 13px; font-weight: 650; }
    .sides { display: grid; grid-template-columns: 1fr 1fr; gap: 28px; margin-bottom: 10px; }
    .big { font-size: 20px; font-weight: 650; line-height: 1.3; }
    .basis p { margin: 0 0 8px; color: #52525b; }
  `;
}

export function formatReportDate(value: string | Date | null): string {
  const date = typeof value === 'string' ? parseISODateLocal(value) : value;
  return date ? date.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : 'No date';
}

const bar = (percent: number, isPerson = false) => `<div class="bar" style="flex:1"><span${isPerson ? ' class="person"' : ''} style="width:${Math.max(0, Math.min(100, percent))}%"></span></div>`;
export const renderProgressBar = (percent: number) => bar(percent);

export function renderSplitBar({ agents, people }: AllocationReport): string {
  return `<div class="bar">${agents.percent > 0 ? `<span style="width:${agents.percent}%"></span>` : ''}${people.percent > 0 ? `<span class="person" style="width:${people.percent}%"></span>` : ''}</div>`;
}

function renderSide(title: string, side: AllocationSide): string {
  return `<div class="side"><div class="label">${title}</div><div class="big">${escapeHtml(side.share)}</div><div class="muted">${escapeHtml(`${side.label} · ${side.detail}`)}</div></div>`;
}

export function renderSides(allocation: AllocationReport): string {
  return `<div class="sides">${renderSide('Agents', allocation.agents)}${renderSide('People', allocation.people)}</div>${allocation.hasShares ? renderSplitBar(allocation) : ''}`;
}

function renderRow(row: AllocationRow): string {
  return `<tr>
    <td><strong>${escapeHtml(row.name)}</strong>${row.role ? ` <span class="muted">${escapeHtml(row.role)}</span>` : ''}${row.removed ? ' <span class="muted">(removed)</span>' : ''}</td>
    <td>${row.type}</td>
    <td><div class="share">${bar(row.percent, row.kind === 'human')}<b>${row.share}</b></div></td>
    <td>${row.led}</td><td>${row.helped}</td><td>${row.logged}</td><td>${escapeHtml(row.tokens)}</td>
  </tr>`;
}

/** The contributors of a project, a milestone or the whole workspace. */
export function renderAllocationTable(allocation: AllocationReport): string {
  if (allocation.rows.length === 0) return '<p class="empty">No one has worked on this yet.</p>';
  const { agents, rows, tokens } = allocation;
  const total = agents.count > 1 ? `<tr class="total">
    <td>All agents</td><td>Agent</td><td><div class="share">${bar(agents.percent)}<b>${agents.share}</b></div></td>
    <td>${agents.led}</td><td>${agents.helped}</td><td>${agents.logged}</td><td>${escapeHtml(tokens)}</td>
  </tr>` : '';
  return `<table>
    <colgroup><col style="width:31%"><col style="width:9%"><col style="width:23%"><col style="width:7%"><col style="width:8%"><col style="width:10%"><col style="width:12%"></colgroup>
    <thead><tr><th>Contributor</th><th>Type</th><th>Estimated contribution</th><th>Led</th><th>Helped</th><th>Logged</th><th>Est. tokens</th></tr></thead>
    <tbody>${rows.filter(row => row.kind === 'agentic').map(renderRow).join('')}${total}${rows.filter(row => row.kind === 'human').map(renderRow).join('')}</tbody>
  </table>`;
}

export function renderBasis(paragraphs: string[]): string {
  return `<div class="basis">${paragraphs.map(text => `<p>${escapeHtml(text)}</p>`).join('')}</div>`;
}
