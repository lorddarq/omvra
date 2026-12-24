// Copies in the linked folder and how they descend from each other. Everything
// needed to decide what to load is in the file name, so a copy that has not
// downloaded yet already tells which computer made it and what it was made from.
const COPY_FORMAT = 1;
const MISSING = '0';
const COPY_NAME = /^v(\d+)_(\d{8}T\d{9}Z)_([0-9a-f]{12})_([0-9a-f]{12})_(0|[0-9a-f]{12}(?:-[0-9a-f]{12})*)_([0-9a-f]{64})\.omvra$/;
/** Older macOS versions show a file that is not downloaded as `.<name>.icloud`. */
const PLACEHOLDER = /^\.(.+)\.icloud$/;

function copyName({ createdAt, id, computerId, parents, hash }) {
  return `v${COPY_FORMAT}_${createdAt.replace(/[-:.]/g, '')}_${id}_${computerId}_${parents.length ? [...parents].sort().join('-') : MISSING}_${hash}.omvra`;
}

function parseCopyName(fileName) {
  const placeholder = PLACEHOLDER.exec(fileName);
  const name = placeholder ? placeholder[1] : fileName;
  const match = COPY_NAME.exec(name);
  if (!match) return null;
  const [, format, stamp, id, computerId, parents, hash] = match;
  const createdAt = stamp.replace(/^(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)(\d{3})Z$/, '$1-$2-$3T$4:$5:$6.$7Z');
  if (Number.isNaN(Date.parse(createdAt))) return null;
  return { name, id, computerId, parents: parents === MISSING ? [] : parents.split('-'), hash, createdAt, format: Number(format), placeholder: Boolean(placeholder) };
}

/** All copies this one was made from, itself included. */
function lineage(graph, ids) {
  const seen = new Set();
  const open = [...ids];
  while (open.length) {
    const id = open.pop();
    if (seen.has(id)) continue;
    seen.add(id);
    open.push(...(graph[id]?.parents || []));
  }
  return seen;
}

/** Drops every id that another one was already made from. */
function newestOf(graph, ids) {
  const unique = [...new Set(ids)];
  return unique.filter(id => !unique.some(other => other !== id && lineage(graph, [other]).has(id)));
}

/** The newest copy both sides were made from. */
function lastShared(graph, ids, otherIds) {
  const others = lineage(graph, otherIds);
  const shared = newestOf(graph, [...lineage(graph, ids)].filter(id => others.has(id)));
  return shared.sort((a, b) => (graph[b]?.createdAt || '').localeCompare(graph[a]?.createdAt || '') || a.localeCompare(b));
}

/** Forgets old copies but keeps who descends from whom, so an old copy never looks new again. */
function trimHistory(graph, neededIds, limit) {
  const all = Object.entries(graph);
  if (all.length <= limit * 2) return graph;
  all.sort(([, a], [, b]) => b.createdAt.localeCompare(a.createdAt));
  const keep = new Set(neededIds);
  const computers = new Set();
  all.forEach(([id, copy], index) => {
    if (index < limit || !computers.has(copy.computerId)) keep.add(id);
    computers.add(copy.computerId);
  });
  const nearest = (ids, seen = new Set()) => ids.flatMap(id => {
    if (seen.has(id)) return [];
    seen.add(id);
    return keep.has(id) ? [id] : nearest(graph[id]?.parents || [], seen);
  });
  return Object.fromEntries(all.filter(([id]) => keep.has(id)).map(([id, copy]) => [id, { ...copy, parents: nearest(copy.parents) }]));
}

/**
 * Copies nobody needs any more. Never one whose work is not in `loaded`, a newer
 * format, or a file that is not ours.
 */
function copiesToRemove({ copies, graph, loaded, now, keepNewest = 10, keepHours = 24, keepDays = 7 }) {
  const inUse = lineage(graph, loaded);
  const byAge = [...copies].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const keep = new Set([...loaded, ...byAge.slice(0, keepNewest).map(copy => copy.id)]);
  const latestByComputer = new Map();
  for (const [id, copy] of Object.entries(graph)) {
    const latest = latestByComputer.get(copy.computerId);
    if (!latest || graph[latest].createdAt < copy.createdAt) latestByComputer.set(copy.computerId, id);
  }
  // The start for combining the work of any two computers.
  const latest = [...latestByComputer.values()];
  latest.forEach((id, index) => latest.slice(index + 1).forEach(other => lastShared(graph, [id], [other]).forEach(shared => keep.add(shared))));
  // To go back to: the last copy of each hour for a day, and of each day for a week.
  const HOUR_MS = 60 * 60 * 1000;
  for (const [length, oldest] of [['2026-12-24T10'.length, now.getTime() - keepHours * HOUR_MS], ['2026-12-24'.length, now.getTime() - keepDays * 24 * HOUR_MS]]) {
    const seen = new Set();
    for (const copy of byAge) {
      const period = copy.createdAt.slice(0, length);
      if (Date.parse(copy.createdAt) < oldest || seen.has(period)) continue;
      seen.add(period);
      keep.add(copy.id);
    }
  }
  return byAge.filter(copy => copy.format === COPY_FORMAT && inUse.has(copy.id) && !keep.has(copy.id));
}

module.exports = { COPY_FORMAT, copiesToRemove, copyName, lastShared, lineage, newestOf, parseCopyName, trimHistory };
