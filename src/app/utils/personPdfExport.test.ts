import test from 'node:test';
import assert from 'node:assert/strict';
import type { StatusColumn } from '../types.ts';
import { buildPersonExport, buildPersonPdfExportHtml, createPersonPdfFileName } from './personPdfExport.ts';

test('createPersonPdfFileName sanitizes person names', () => {
  assert.equal(createPersonPdfFileName(' Ted / Export? '), 'ted-export-details.pdf');
  assert.equal(createPersonPdfFileName(''), 'person-details.pdf');
});

test('buildPersonPdfExportHtml renders empty assigned-task state', () => {
  const html = buildPersonPdfExportHtml({
    person: {
      id: 'person-1',
      name: 'Ted',
      role: 'Designer',
      kind: 'human',
    },
    exportedAt: '2026-06-30T12:00:00.000Z',
    projectLabels: ['omvra'],
    summaryFields: [
      { label: 'Assigned Tasks', value: 0 },
    ],
    assignedTasks: [],
  });

  assert.match(html, /Person export/);
  assert.match(html, /No tasks currently assigned\./);
  assert.match(html, /Ted/);
});

test('buildPersonPdfExportHtml includes agent behaviour, operational instructions, and task metadata', () => {
  const html = buildPersonPdfExportHtml({
    person: {
      id: 'agent-1',
      name: 'Pericles',
      role: 'Agent',
      kind: 'agentic',
      agentInstructions: 'Review roadmap tasks carefully.',
      agentOperationalInstructions: 'Start by reading the task and checking linked roadmap items.',
    },
    exportedAt: '2026-06-30T12:00:00.000Z',
    projectLabels: ['omvra'],
    summaryFields: [
      { label: 'Assigned Tasks', value: 1 },
    ],
    assignedTasks: [
      {
        title: 'Refine roadmap export',
        detail: 'Projects: omvra | Priority: normal',
        badge: 'In Progress',
      },
    ],
  });

  assert.match(html, /Agent behaviour/);
  assert.match(html, /Review roadmap tasks carefully\./);
  assert.match(html, /Operational instructions/);
  assert.match(html, /Start by reading the task and checking linked roadmap items\./);
  assert.match(html, /Refine roadmap export/);
  assert.match(html, /In Progress/);
});

test('buildPersonExport shows the load, the status names and the projects of the person', () => {
  const html = buildPersonExport({
    person: { id: 'ana', name: 'Ana', role: 'QA lead', kind: 'human' },
    tasks: [
      { id: 'a', title: 'Check the release', status: 'in-progress', size: 'l', complexity: 'medium', assigneeId: 'ana', swimlaneId: 'p1' },
      { id: 'b', title: 'Plan the beta', status: 'open', size: 'm', complexity: 'medium', assigneeId: 'ana' },
      { id: 'c', title: 'Not hers', status: 'open', assigneeId: 'john' },
    ],
    projects: [{ id: 'p1', name: 'Desktop', color: '#1459b3' }],
    statusColumns: [{ id: 'open', title: 'Backlog' }, { id: 'in-progress', title: 'Doing' }] as StatusColumn[],
    loadStatuses: { execution: ['in-progress'], pipeline: ['open'] },
  }, '2026-06-30T12:00:00.000Z');
  for (const expected of ['Ana', 'QA lead', 'Person', '50%', '12%', '7.4 / 12', 'Check the release', 'Doing', 'Backlog', 'Desktop']) {
    assert.ok(html.includes(expected), expected);
  }
  assert.doesNotMatch(html, /Not hers/);
});
