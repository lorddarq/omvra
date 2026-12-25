const { createHash } = require('node:crypto');
const { isDeepStrictEqual } = require('node:util');
const { isPlainObject } = require('./store-diff.cjs');

const CHOICES_KEY = 'omvra.workspaceChoices.v1';
const REVISION_FIELDS = ['__mcpRevision', 'revision'];
const REVISIONED_KEYS = new Set(['omvra.tasks.v1', 'omvra.milestones.v1']);
/** Fields the apps keep themselves. They follow the edit and never cause a question. */
const BOOKKEEPING = new Set([...REVISION_FIELDS, 'updatedAt', 'mcpUpdatedAt', 'mcpLastActor']);
const TIME_FIELDS = ['updatedAt', 'mcpUpdatedAt', 'chosenAt', 'completedAt', 'archivedAt', 'createdAt'];
/** Totals: both computers may have added to them. */
const TOTALS = new Set(['timeSpentMinutes']);
/** What a person or agent writes in words. Losing one version would lose work. */
const TEXT_FIELDS = new Set(['title', 'name', 'notes', 'text', 'body', 'description', 'summary', 'details', 'instructions',
  'completionDescription', 'completionSummary', 'agentSummary', 'label', 'outcome', 'question', 'answer']);
const LONG_TEXT = 60;
/** A record kept on one side may point at one the other side deleted. */
const REFERENCES = [
  ['omvra.tasks.v1', 'swimlaneId', 'omvra.swimlanes.v1'],
  ['omvra.tasks.v1', 'status', 'omvra.statusColumns.v1'],
  ['omvra.tasks.v1', 'milestoneId', 'omvra.milestones.v1'],
  ['omvra.tasks.v1', 'assigneeId', 'omvra.people.v1'],
];

const same = isDeepStrictEqual;
const hasId = item => isPlainObject(item) && typeof item.id === 'string' && item.id !== '';
const listOf = value => (Array.isArray(value) ? value : []);
const missing = value => value === undefined || value === null || value === '';

/** The same text for the same content, whatever order the fields were written in. */
function canonical(value) {
  if (Array.isArray(value)) return `[${value.map(item => canonical(item === undefined ? null : item)).join(',')}]`;
  if (!isPlainObject(value)) return JSON.stringify(value) ?? 'null';
  return `{${Object.keys(value).filter(key => value[key] !== undefined).sort().map(key => `${JSON.stringify(key)}:${canonical(value[key])}`).join(',')}}`;
}

const digestOf = value => createHash('sha256').update(canonical(value)).digest('hex');

function timeOf(record) {
  if (!isPlainObject(record)) return 0;
  return Math.max(0, ...TIME_FIELDS.map(field => Date.parse(record[field]) || 0));
}

const revisionOf = (record, field) => (Number.isFinite(record?.[field]) && record[field] > 0 ? Math.floor(record[field]) : 0);

/**
 * Which side wins a value that is not text. Both computers must reach the same
 * answer, so nothing here depends on which one is asking.
 */
function newerSide(local, remote) {
  const byTime = timeOf(local) - timeOf(remote);
  if (byTime) return byTime > 0 ? 'local' : 'remote';
  const byRevision = Math.max(...REVISION_FIELDS.map(field => revisionOf(local, field))) - Math.max(...REVISION_FIELDS.map(field => revisionOf(remote, field)));
  if (byRevision) return byRevision > 0 ? 'local' : 'remote';
  return canonical(local) >= canonical(remote) ? 'local' : 'remote';
}

function withoutBookkeeping(record) {
  return Object.fromEntries(Object.entries(record).filter(([field, value]) => !BOOKKEEPING.has(field) && value !== undefined));
}

/** Keeps the order of the side that moved things, and puts each addition after its old neighbour. */
function mergeOrder(base, local, remote) {
  const inAll = new Set(base.filter(id => local.includes(id) && remote.includes(id)));
  const kept = ids => ids.filter(id => inAll.has(id)).join('\n');
  const moved = { local: kept(local) !== kept(base), remote: kept(remote) !== kept(base) };
  const localLeads = moved.local === moved.remote ? local.join('\n') >= remote.join('\n') : moved.local;
  const order = localLeads ? [...local] : [...remote];
  const seen = new Set(order);
  const other = localLeads ? remote : local;
  other.forEach((id, index) => {
    if (seen.has(id)) return;
    seen.add(id);
    order.splice(index === 0 ? 0 : order.indexOf(other[index - 1]) + 1, 0, id);
  });
  return order;
}

/**
 * Combines two versions of a workspace that started from `base`. With no known
 * start, both sides are kept whole: nothing counts as deleted. When `base` may
 * lack work both sides share (`exactBase` false), totals are not added up.
 */
function mergeWorkspaces({ base = {}, exactBase = true, local, remote, names = {} }) {
  const choices = [];

  function mergeText(a, b, context) {
    const versions = [{ text: a, computer: names.local || '' }, { text: b, computer: names.remote || '' }]
      .sort((one, two) => (one.text < two.text ? -1 : 1));
    choices.push({
      id: `choice_${digestOf([context.key, context.path, versions.map(version => version.text)]).slice(0, 24)}`,
      key: context.key,
      recordId: context.recordId,
      path: context.path,
      versions,
      createdAt: new Date(context.time || 0).toISOString(),
    });
    return context.newer === 'local' ? a : b;
  }

  /** Time added on both computers is added up, also when it is the same amount. */
  function mergeTotal(start, a, b, context) {
    if (a === start) return b;
    if (b === start) return a;
    if (!context.hasStart) return Math.max(a, b);
    const before = Number.isFinite(start) ? start : 0;
    // Lowering it is a correction, not time to subtract twice.
    if (a < before && b < before) return context.newer === 'local' ? a : b;
    return Math.max(0, a + b - before);
  }

  function mergeValue(start, a, b, context) {
    if (TOTALS.has(context.path.at(-1)) && Number.isFinite(a) && Number.isFinite(b)) return mergeTotal(start, a, b, context);
    if (same(a, b)) return a;
    if (same(start, a)) return b;
    if (same(start, b)) return a;
    const field = context.path.at(-1);
    if (Array.isArray(a) && Array.isArray(b)) return mergeList(listOf(start), a, b, context);
    if (isPlainObject(a) && isPlainObject(b)) return mergeFields(isPlainObject(start) ? start : {}, a, b, context);
    // Clearing or removing something never beats changing it.
    if (missing(a) !== missing(b)) return missing(a) ? b : a;
    if (typeof a === 'string' && typeof b === 'string' && (TEXT_FIELDS.has(field) || a.length > LONG_TEXT || b.length > LONG_TEXT)) return mergeText(a, b, context);
    return context.newer === 'local' ? a : b;
  }

  function mergeFields(start, a, b, context) {
    const merged = {};
    // Field order follows this computer. It carries no meaning.
    for (const field of new Set([...Object.keys(a), ...Object.keys(b)])) {
      if (field === '__proto__') continue;
      const value = BOOKKEEPING.has(field)
        ? (context.newer === 'local' ? a[field] ?? b[field] : b[field] ?? a[field])
        : mergeValue(start[field], a[field], b[field], { ...context, path: [...context.path, field] });
      if (value !== undefined) merged[field] = value;
    }
    return merged;
  }

  function mergeRecord(start, a, b, context) {
    if (same(a, b)) return a;
    const newer = newerSide(a, b);
    const merged = mergeFields(start || {}, a, b, { ...context, newer, hasStart: exactBase && Boolean(start), time: Math.max(timeOf(a), timeOf(b)) });
    const content = withoutBookkeeping(merged);
    const matches = { local: same(content, withoutBookkeeping(a)), remote: same(content, withoutBookkeeping(b)) };
    if (matches.local !== matches.remote) {
      const [winner] = matches.local ? [a] : [b];
      for (const field of BOOKKEEPING) if (winner[field] === undefined) delete merged[field]; else merged[field] = winner[field];
    }
    for (const field of REVISION_FIELDS) {
      const revisions = [revisionOf(a, field), revisionOf(b, field)];
      const used = a[field] !== undefined || b[field] !== undefined || (field === '__mcpRevision' && REVISIONED_KEYS.has(context.key) && !context.nested);
      if (!used) continue;
      const highest = Math.max(...revisions);
      // Anyone still holding the other version must be refused, so its number may not stand.
      const alreadyNewer = matches.local !== matches.remote && (matches.local ? revisions[0] > revisions[1] : revisions[1] > revisions[0]);
      merged[field] = (matches.local && matches.remote) || alreadyNewer ? highest : highest + 1;
    }
    return merged;
  }

  function mergeList(start, a, b, context) {
    if (![start, a, b].every(list => list.every(hasId))) {
      // Tags, links and other plain lists: keep every addition and every removal.
      const inStart = new Set(start.map(canonical));
      const index = list => new Map(list.map(item => [canonical(item), item]));
      const [mine, theirs] = [index(a), index(b)];
      return mergeOrder([...inStart], [...mine.keys()], [...theirs.keys()])
        .filter(key => !inStart.has(key) || (mine.has(key) && theirs.has(key)))
        .map(key => mine.get(key) ?? theirs.get(key));
    }
    const byId = list => new Map(list.map(item => [item.id, item]));
    const [before, mine, theirs] = [start, a, b].map(byId);
    const merged = [];
    for (const id of mergeOrder([...before.keys()], [...mine.keys()], [...theirs.keys()])) {
      const [old, left, right] = [before.get(id), mine.get(id), theirs.get(id)];
      if (left && right) merged.push(same(old, left) && !same(left, right) && !needsRaise(left, right) ? right
        : mergeRecord(old, left, right, { ...context, recordId: context.recordId ?? id, nested: context.recordId !== undefined, path: context.recordId === undefined ? [] : [...context.path, { id }] }));
      else if (!old || !same(old, left ?? right)) merged.push(left ?? right); // Added, or changed on one side and deleted on the other.
    }
    return merged;
  }

  /** A changed record whose number did not go up would let an agent write over it. */
  function needsRaise(left, right) {
    return REVISION_FIELDS.some(field => right[field] !== undefined && revisionOf(right, field) <= revisionOf(left, field));
  }

  const values = {};
  for (const key of new Set([...Object.keys(local), ...Object.keys(remote)])) {
    if (key === CHOICES_KEY) continue;
    const context = { key, path: [], newer: newerSide(local[key], remote[key]) };
    const value = mergeValue(base[key], local[key], remote[key], context);
    if (value !== undefined) values[key] = value;
  }

  for (const [key, field, target] of REFERENCES) {
    const present = new Set(listOf(values[target]).map(record => record?.id));
    for (const record of listOf(values[key])) {
      const id = record?.[field];
      if (!id || present.has(id)) continue;
      const kept = [...listOf(local[target]), ...listOf(remote[target])].find(item => item?.id === id);
      if (!kept) continue;
      values[target] = [...listOf(values[target]), kept];
      present.add(id);
    }
  }

  // Questions both sides already know, their answers, and the new ones.
  const known = mergeValue(base[CHOICES_KEY], listOf(local[CHOICES_KEY]), listOf(remote[CHOICES_KEY]), { key: CHOICES_KEY, path: [], newer: 'local' });
  const ids = new Set(listOf(known).map(choice => choice.id));
  const added = choices.filter(choice => !ids.has(choice.id));
  if (listOf(known).length || added.length) values[CHOICES_KEY] = [...listOf(known), ...added];
  return { values, choices: added };
}

module.exports = { CHOICES_KEY, canonical, digestOf, mergeWorkspaces };
