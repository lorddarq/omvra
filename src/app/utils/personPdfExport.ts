import { hideCompletionMarkers } from './taskNotes.ts';
import type { Person, StatusColumn, Task, TimelineSwimlane } from '../types.ts';
import { DEFAULT_PERSON_ROLE, getLoad, getTasksLedBy, type LoadStatuses } from '../domain/people.ts';
import { getStatusLabel, getTaskProjectIds } from './roadmap.ts';
import { getTaskLoadPoints, PERSON_CAPACITY_POINTS } from './taskLoad.ts';
import { buildPdfDocument, createPdfFileName, exportPdfDocument, type PdfField, type PdfListItem, renderFieldsSection, renderListSection, renderNotesSection } from './pdfExport.ts';

export interface PersonPdfExportInput {
  person: Person;
  exportedAt: string;
  projectLabels: string[];
  summaryFields: PdfField[];
  assignedTasks: PdfListItem[];
}

export function createPersonPdfFileName(name: string): string {
  return createPdfFileName(name, 'person');
}

export function buildPersonPdfExportHtml(input: PersonPdfExportInput): string {
  return buildPdfDocument({
    eyebrow: input.person.kind === 'agentic' ? 'Agent export' : 'Person export',
    title: input.person.name,
    entityLabel: 'ID',
    entityId: input.person.id,
    exportedAt: input.exportedAt,
    projectLabels: input.projectLabels,
    sections: [
      { title: 'Summary', body: renderFieldsSection(input.summaryFields) },
      ...(input.person.kind === 'agentic' && input.person.agentInstructions?.trim()
        ? [{ title: 'Agent behaviour', body: renderNotesSection(input.person.agentInstructions.trim()) }]
        : []),
      ...(input.person.kind === 'agentic' && input.person.agentOperationalInstructions?.trim()
        ? [{ title: 'Operational instructions', body: renderNotesSection(input.person.agentOperationalInstructions.trim()) }]
        : []),
      { title: 'Assigned Tasks', body: renderListSection(input.assignedTasks, 'No tasks currently assigned.') },
    ],
  });
}

export function buildPersonTaskExportListItem(task: Task, options: {
  statusLabel: string;
  projectLabels: string[];
}): PdfListItem {
  const notes = hideCompletionMarkers(task.notes ?? '').trim();
  const detailParts = [
    options.projectLabels.length > 0 ? `Projects: ${options.projectLabels.join(', ')}` : null,
    task.priority ? `Priority: ${task.priority}` : null,
    task.size ? `Size: ${task.size.toUpperCase()}` : null,
    task.complexity ? `Complexity: ${task.complexity}` : null,
    task.startDate || task.endDate ? `Dates: ${task.startDate || 'No start'} to ${task.endDate || 'No end'}` : null,
    task.blocked ? 'Blocked: Yes' : null,
    notes ? `Notes: ${notes.replace(/\s+/g, ' ').slice(0, 180)}${notes.length > 180 ? '...' : ''}` : null,
  ].filter(Boolean);

  return {
    title: task.title,
    detail: detailParts.join(' | '),
    badge: options.statusLabel,
  };
}

interface PersonExportSource {
  person: Person;
  tasks: Task[];
  projects: TimelineSwimlane[];
  statusColumns: StatusColumn[];
  loadStatuses: LoadStatuses;
}

/** The person's or agent's tasks and load as a printable page. */
export function buildPersonExport({ person, tasks, projects, statusColumns, loadStatuses }: PersonExportSource, exportedAt = new Date().toISOString()): string {
  const assignedTasks = getTasksLedBy(tasks, person.id);
  const load = getLoad(assignedTasks, loadStatuses);
  const projectLabelsOf = (task: Task) => [...new Set([
    ...getTaskProjectIds(task).map(id => projects.find(project => project.id === id)?.name),
    task.project?.trim(),
  ].filter((label): label is string => Boolean(label)))];
  const rows = assignedTasks
    .map(task => ({ task, statusLabel: getStatusLabel(statusColumns, task.status) }))
    .sort((left, right) => left.statusLabel.localeCompare(right.statusLabel) || left.task.title.localeCompare(right.task.title));
  return buildPersonPdfExportHtml({
    person,
    exportedAt,
    projectLabels: [...new Set(assignedTasks.flatMap(projectLabelsOf))],
    summaryFields: [
      { label: 'Type', value: person.kind === 'agentic' ? 'Agent' : 'Person' },
      { label: 'Role', value: person.role || DEFAULT_PERSON_ROLE },
      { label: 'Assigned Tasks', value: assignedTasks.length },
      { label: 'Load now', value: `${load.execution}%` },
      { label: 'Load coming up', value: `${load.pipeline}%` },
      { label: 'Load points', value: `${assignedTasks.reduce((sum, task) => sum + getTaskLoadPoints(task), 0).toFixed(1)} / ${PERSON_CAPACITY_POINTS}` },
    ],
    assignedTasks: rows.map(({ task, statusLabel }) => buildPersonTaskExportListItem(task, { statusLabel, projectLabels: projectLabelsOf(task) })),
  });
}

export async function exportPersonPdf(source: PersonExportSource): Promise<void> {
  await exportPdfDocument({
    html: buildPersonExport(source),
    defaultFileName: createPersonPdfFileName(source.person.name),
    entityLabel: source.person.kind === 'agentic' ? 'agent' : 'person',
  });
}
