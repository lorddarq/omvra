// How agents search tasks. Archived tasks are history: a normal search says how
// many match, and reading them returns short summaries, newest first.
const ARCHIVED_DEFAULT_LIMIT = 50;
const ARCHIVED_MAX_LIMIT = 500;
const OUTCOME_MAX_LENGTH = 280;
const COMPLETION = /<!-- MCP_COMPLETION_START -->([\s\S]*?)<!-- MCP_COMPLETION_END -->/;

const text = value => typeof value === 'string' ? value : '';
const commentsOf = task => Array.isArray(task.comments) ? task.comments : [];

/** The fields that contain the search text: title, notes, agentSummary, comments. */
function matchedFields(task, search) {
  const wanted = text(search).trim().toLowerCase();
  if (!wanted) return [];
  const includes = value => text(value).toLowerCase().includes(wanted);
  return [
    ...['title', 'notes', 'agentSummary'].filter(field => includes(task[field])),
    ...(commentsOf(task).some(comment => includes(comment?.content)) ? ['comments'] : []),
  ];
}

function shorten(value) {
  const line = text(value).replace(/\s+/g, ' ').trim();
  return line.length > OUTCOME_MAX_LENGTH ? `${line.slice(0, OUTCOME_MAX_LENGTH - 1).trimEnd()}…` : line;
}

/** What came of the task, and which field says so, because only some tasks record a completion. */
function readOutcome(task) {
  const completion = text(COMPLETION.exec(text(task.notes))?.[1]).replace('### Agent Completion', '').replace(/^\s*-\s*/, '');
  const candidates = [
    ['completion', completion],
    ['agentSummary', task.agentSummary],
    ['lastComment', commentsOf(task).at(-1)?.content],
    ['notes', task.notes],
  ];
  const found = candidates.find(([, value]) => text(value).trim());
  return found ? { outcome: shorten(found[1]), outcomeSource: found[0] } : {};
}

function summarizeArchivedTask(task, search) {
  const matchedIn = matchedFields(task, search);
  return {
    id: task.id,
    title: task.title,
    archived: true,
    archivedAt: task.archivedAt,
    completedAt: task.completedAt,
    status: task.status,
    projectIds: Array.isArray(task.projectIds) ? task.projectIds : [],
    milestoneId: task.milestoneId,
    assigneeId: task.assigneeId,
    ...readOutcome(task),
    ...(matchedIn.length ? { matchedIn } : {}),
  };
}

function archivedLimit(limit) {
  const wanted = Math.floor(Number(limit));
  return wanted >= 1 ? Math.min(wanted, ARCHIVED_MAX_LIMIT) : ARCHIVED_DEFAULT_LIMIT;
}

const plural = count => `${count} archived task${count === 1 ? '' : 's'}`;

/** The tasks.list answer. `listTasks` applies the filters; this decides how archived matches are shown. */
function searchTasks(listTasks, args = {}) {
  const visibility = ['archived', 'all'].includes(args.archiveVisibility) ? args.archiveVisibility : 'active';
  const matches = listTasks({ ...args, archiveVisibility: 'all' });
  const active = matches.filter(task => task.archived !== true);
  const archived = matches.filter(task => task.archived === true);

  if (visibility === 'active') {
    // Only for a text search: on a plain list the number would be noise.
    if (!archived.length || !text(args.search).trim()) return { tasks: active };
    return {
      tasks: active,
      archivedMatches: archived.length,
      archivedHint: `${plural(archived.length)} also match${archived.length === 1 ? 'es' : ''}. Call tasks.list with the same filters and archiveVisibility "archived" to read them.`,
    };
  }

  const shown = archived
    .sort((a, b) => text(b.archivedAt).localeCompare(text(a.archivedAt)))
    .slice(0, archivedLimit(args.archivedLimit))
    .map(task => summarizeArchivedTask(task, args.search));
  return {
    tasks: visibility === 'all' ? [...active, ...shown] : shown,
    archivedMatches: archived.length,
    ...(archived.length ? {
      archivedHint: `${shown.length < archived.length ? `Showing the newest ${shown.length} of ${plural(archived.length)}; add a search or raise archivedLimit for more. ` : ''}Archived tasks are summaries. Call tasks.get with an id for the full record.`,
    } : {}),
  };
}

module.exports = { matchedFields, searchTasks, summarizeArchivedTask };
