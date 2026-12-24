const test = require('node:test');
const assert = require('node:assert/strict');
const { matchedFields, searchTasks, summarizeArchivedTask } = require('./task-search.cjs');

const tasks = [
  { id: 'now', title: 'Storage follow-up', notes: '' },
  { id: 'old', title: 'Pick a database', archived: true, archivedAt: '2026-01-01T00:00:00.000Z', comments: [{ content: 'We chose SQLite for storage' }] },
  { id: 'older', title: 'Storage research', archived: true, archivedAt: '2025-01-01T00:00:00.000Z', notes: 'Long notes' },
  { id: 'other', title: 'Unrelated', archived: true, archivedAt: '2026-02-01T00:00:00.000Z' },
];
const list = (all = tasks) => ({ search }) => all.filter(task => !search || matchedFields(task, search).length);

test('a normal search returns active tasks and says that archived ones match', () => {
  const found = searchTasks(list(), { search: 'storage' });
  assert.deepEqual(found.tasks.map(task => task.id), ['now']);
  assert.equal(found.archivedMatches, 2);
  assert.match(found.archivedHint, /^2 archived tasks also match\. .*archiveVisibility "archived"/);
});

test('plain lists and searches without archived matches stay as they were', () => {
  assert.deepEqual(searchTasks(list(), {}), { tasks: [tasks[0]] });
  assert.deepEqual(searchTasks(list(), { search: 'follow-up' }), { tasks: [tasks[0]] });
});

test('archived matches are summaries, newest first, and say where the text was found', () => {
  const found = searchTasks(list(), { search: 'storage', archiveVisibility: 'archived' });
  assert.deepEqual(found.tasks.map(task => [task.id, task.matchedIn]), [['old', ['comments']], ['older', ['title']]]);
  assert.equal(found.tasks[0].outcome, 'We chose SQLite for storage');
  assert.equal('notes' in found.tasks[1], false);
});

test('all returns active tasks in full and archived ones as summaries', () => {
  const found = searchTasks(list(), { search: 'storage', archiveVisibility: 'all' });
  assert.equal(found.tasks[0], tasks[0]);
  assert.deepEqual(found.tasks.map(task => task.id), ['now', 'old', 'older']);
});

test('a long archive is cut to the newest and says so', () => {
  const many = Array.from({ length: 60 }, (_, index) => ({ id: `t${index}`, title: 'x', archived: true, archivedAt: new Date(index * 1000).toISOString() }));
  const found = searchTasks(list(many), { archiveVisibility: 'archived' });
  assert.equal(found.tasks.length, 50);
  assert.equal(found.tasks[0].id, 't59');
  assert.equal(found.archivedMatches, 60);
  assert.match(found.archivedHint, /newest 50 of 60/);
  assert.equal(searchTasks(list(many), { archiveVisibility: 'archived', archivedLimit: 60 }).tasks.length, 60);
});

test('the outcome prefers the recorded completion and names its source', () => {
  const notes = 'Plan\n\n<!-- MCP_COMPLETION_START -->\n### Agent Completion\n- Shipped it.\n<!-- MCP_COMPLETION_END -->';
  const read = task => { const { outcome, outcomeSource } = summarizeArchivedTask({ id: 'a', ...task }); return [outcome, outcomeSource]; };
  assert.deepEqual(read({ notes, agentSummary: 'Summary' }), ['Shipped it.', 'completion']);
  assert.deepEqual(read({ notes: 'Plan', agentSummary: 'Summary' }), ['Summary', 'agentSummary']);
  assert.deepEqual(read({ notes: 'Plan' }), ['Plan', 'notes']);
  assert.deepEqual(read({}), [undefined, undefined]);
  assert.ok(read({ notes: 'long '.repeat(200) })[0].length <= 280);
});
