import type { Person, ProjectMilestone, StatusColumn, Task, TimelineSwimlane } from '../types.ts';
import { GOAL_POLICY_KEY } from '../utils/goalPolicy.ts';

export const TASKS_KEY = 'omvra.tasks.v1';
export const SWIMLANES_KEY = 'omvra.swimlanes.v1';
export const PEOPLE_KEY = 'omvra.people.v1';
export const MILESTONES_KEY = 'omvra.milestones.v1';
export const STATUS_COLUMNS_KEY = 'omvra.statusColumns.v1';
export const PREFERENCES_KEY = 'omvra.preferences.v1';

type Fields = Record<string, unknown>;
type WorkspaceRecord = Fields & { id: string };

export type WorkspaceChange =
  | { type: 'create'; key: string; record: WorkspaceRecord; afterId: string | null }
  | { type: 'update'; key: string; id: string; set: Fields; unset: string[]; base: Fields }
  | { type: 'delete'; key: string; id: string; expectedRevision: number }
  | { type: 'move'; key: string; id: string; afterId: string | null }
  | { type: 'replace'; key: string; value: WorkspaceRecord[] }
  | { type: 'patch'; key: string; set: Fields; unset: string[] };

export interface WorkspaceConflict {
  key: string;
  id: string;
  reason: 'changed' | 'deleted' | 'changed-before-delete';
  fields: string[];
  current: WorkspaceRecord | null;
}

export interface WorkspaceSaveResult {
  ok: true;
  changedKeys: string[];
  conflicts: WorkspaceConflict[];
  revisions: Record<string, Record<string, number>>;
}

// A field that is missing from an edited record is cleared only if this version
// knows it. Anything else was written by a newer version and must survive. The
// `Record<keyof ...>` types make a forgotten field a type error.
const KNOWN_FIELDS: Record<string, Record<string, true>> = {
  [TASKS_KEY]: {
    completedAt: true, autoArchiveSuppressed: true, id: true, __mcpRevision: true, title: true, createdAt: true,
    status: true, notes: true, startDate: true, endDate: true, color: true, size: true, complexity: true,
    blocked: true, priority: true, swimlaneOnly: true, swimlaneId: true, projectIds: true, assigneeId: true,
    collaboration: true, formerContributors: true, project: true, milestoneId: true, dependencyIds: true, parentTaskId: true,
    timeSpentMinutes: true, timeSpentNote: true, timeEntries: true, attachments: true, comments: true,
    repositoryFolder: true, needsFolder: true, mcpUpdatedAt: true, mcpLastActor: true, archived: true, archivedAt: true,
  } satisfies Record<keyof Task, true>,
  [SWIMLANES_KEY]: {
    id: true, name: true, description: true, subtitle: true, color: true, repositoryFolder: true, needsFolder: true,
  } satisfies Record<keyof TimelineSwimlane, true>,
  [PEOPLE_KEY]: {
    id: true, name: true, role: true, kind: true, avatar: true, color: true, agentInstructions: true,
    agentOperationalInstructions: true, availableForSubagentDelegation: true, modelPreference: true,
    providerPreference: true, preferredSkills: true,
  } satisfies Record<keyof Person, true>,
  [MILESTONES_KEY]: {
    id: true, convexId: true, title: true, projectIds: true, projectId: true, startDate: true, endDate: true,
    notes: true, color: true, linkedTaskIds: true, archived: true, archivedAt: true,
  } satisfies Record<keyof ProjectMilestone, true>,
  [STATUS_COLUMNS_KEY]: {
    id: true, title: true, color: true, description: true, loadClassification: true, roadmapStage: true,
  } satisfies Record<keyof StatusColumn, true>,
};
const DOCUMENT_KEYS = new Set([PREFERENCES_KEY, GOAL_POLICY_KEY]);
export const WORKSPACE_KEYS = [...Object.keys(KNOWN_FIELDS), ...DOCUMENT_KEYS];

// The main process owns these, so the interface never reports them as edits.
const OWNED_FIELDS = new Set(['id', '__mcpRevision', 'mcpUpdatedAt', 'mcpLastActor']);

/**
 * `raw` is what the store holds. `clean` is the same record after the interface
 * filled in defaults. Edits are found against `clean`, so defaults never look
 * like edits, and described against `raw`, so the store can verify them.
 */
interface RecordBaseline { raw: Map<string, WorkspaceRecord>; clean: Map<string, WorkspaceRecord>; order: string[] }
interface DocumentBaseline { clean: Fields }

function isSame(left: unknown, right: unknown): boolean {
  return Object.is(left, right) || JSON.stringify(left) === JSON.stringify(right);
}

function toStored<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function findEditedFields(clean: Fields, next: Fields, known?: Record<string, true>): string[] {
  if (clean === next) return [];
  return [...new Set([...Object.keys(clean), ...Object.keys(next)])].filter(field => {
    if (OWNED_FIELDS.has(field) || isSame(clean[field], next[field])) return false;
    return Object.hasOwn(next, field) || Boolean(known && Object.hasOwn(known, field));
  });
}

function describeEdit(next: Fields, fields: string[]): { set: Fields; unset: string[] } {
  const cleared = fields.filter(field => next[field] === undefined);
  return {
    set: toStored(Object.fromEntries(fields.filter(field => next[field] !== undefined).map(field => [field, next[field]]))),
    unset: cleared,
  };
}

/** Ids that keep their relative order, so everything else is the smallest set of moves. */
function findUnmovedIds(ids: string[], position: Map<string, number>): Set<string> {
  const tails: number[] = [];
  const previous: number[] = [];
  ids.forEach((id, index) => {
    let low = 0;
    let high = tails.length;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (position.get(ids[tails[middle]])! < position.get(id)!) low = middle + 1;
      else high = middle;
    }
    previous[index] = low > 0 ? tails[low - 1] : -1;
    tails[low] = index;
  });
  const unmoved = new Set<string>();
  for (let index = tails.length ? tails[tails.length - 1] : -1; index >= 0; index = previous[index]) unmoved.add(ids[index]);
  return unmoved;
}

/** Keeps the order of `primary` and places ids found only in `secondary` after their neighbour there. */
function mergeOrder(primary: string[], secondary: string[]): string[] {
  const known = new Set(primary);
  const added = new Map<string | null, string[]>();
  let anchor: string | null = null;
  secondary.forEach(id => {
    if (known.has(id)) anchor = id;
    else added.set(anchor, [...(added.get(anchor) ?? []), id]);
  });
  return [...(added.get(null) ?? []), ...primary.flatMap(id => [id, ...(added.get(id) ?? [])])];
}

function indexById(records: WorkspaceRecord[]): Map<string, WorkspaceRecord> {
  return new Map(records.map(record => [record.id, record]));
}

export class WorkspaceChangeTracker {
  private records = new Map<string, RecordBaseline>();
  private documents = new Map<string, DocumentBaseline>();
  private conflicts = new Map<string, WorkspaceConflict>();

  /** False until the stored value was read. Saving before that could overwrite real data. */
  isReady(key: string): boolean {
    return this.records.has(key) || this.documents.has(key);
  }

  hasConflicts(): boolean {
    return this.conflicts.size > 0;
  }

  /** Records that the store has no value for this key yet. */
  startEmpty(key: string): void {
    if (DOCUMENT_KEYS.has(key)) this.documents.set(key, { clean: {} });
    else this.records.set(key, { raw: new Map(), clean: new Map(), order: [] });
  }

  collect(key: string, state: unknown): WorkspaceChange[] {
    return this.findChanges(key, state, true);
  }

  /** Overwrites the stored value on purpose, for restoring a backup or resetting. */
  collectReplacement(key: string, state: unknown): WorkspaceChange[] {
    if (DOCUMENT_KEYS.has(key)) {
      const next = state as Fields;
      return [{ type: 'patch', key, ...describeEdit(next, Object.keys(next)) }];
    }
    return [{ type: 'replace', key, value: toStored(state as WorkspaceRecord[]) }];
  }

  private findChanges(key: string, state: unknown, skipConflicts: boolean): WorkspaceChange[] {
    const document = this.documents.get(key);
    if (document) {
      const next = state as Fields;
      const fields = findEditedFields(document.clean, next);
      return fields.length ? [{ type: 'patch', key, ...describeEdit(next, fields) }] : [];
    }
    const baseline = this.records.get(key);
    if (!baseline) return [];

    const next = state as WorkspaceRecord[];
    const nextIds = new Set(next.map(record => record.id));
    const changes: WorkspaceChange[] = [];
    const conflictFor = (id: string) => skipConflicts ? this.conflicts.get(`${key}:${id}`) : undefined;

    baseline.clean.forEach((_, id) => {
      if (nextIds.has(id) || conflictFor(id)) return;
      changes.push({ type: 'delete', key, id, expectedRevision: Number(baseline.raw.get(id)?.__mcpRevision) || 0 });
    });

    const position = new Map(baseline.order.map((id, index) => [id, index]));
    const unmoved = findUnmovedIds([...nextIds].filter(id => position.has(id)), position);
    let afterId: string | null = null;
    const seen = new Set<string>();
    next.forEach(record => {
      if (seen.has(record.id)) return;
      seen.add(record.id);
      const clean = baseline.clean.get(record.id);
      const conflict = conflictFor(record.id);
      if (!clean) {
        changes.push({ type: 'create', key, record: toStored(record), afterId });
      } else if (conflict?.reason !== 'deleted') {
        const fields = findEditedFields(clean, record, KNOWN_FIELDS[key]).filter(field => !conflict?.fields.includes(field));
        if (fields.length) {
          const raw = baseline.raw.get(record.id)!;
          const base = Object.fromEntries(fields.filter(field => raw[field] !== undefined).map(field => [field, raw[field]]));
          changes.push({ type: 'update', key, id: record.id, ...describeEdit(record, fields), base });
        }
        if (!unmoved.has(record.id)) changes.push({ type: 'move', key, id: record.id, afterId });
      }
      afterId = record.id;
    });
    return changes;
  }

  /** Marks the changes as stored. Conflicting fields stay unsaved until the person decides. */
  acknowledge(changes: WorkspaceChange[], sentState: Record<string, unknown>, result: WorkspaceSaveResult): void {
    result.conflicts.forEach(conflict => this.conflicts.set(`${conflict.key}:${conflict.id}`, conflict));
    const conflictFor = (key: string, id: string) => result.conflicts.find(item => item.key === key && item.id === id);

    for (const change of changes) {
      const { key } = change;
      if (change.type === 'patch') {
        this.documents.set(key, { clean: sentState[key] as Fields });
        continue;
      }
      const sent = sentState[key] as WorkspaceRecord[];
      if (change.type === 'replace') {
        this.records.set(key, { raw: indexById(change.value), clean: indexById(sent), order: sent.map(record => record.id) });
        this.conflicts.forEach((conflict, conflictId) => { if (conflict.key === key) this.conflicts.delete(conflictId); });
        continue;
      }
      const baseline = this.records.get(key);
      if (!baseline || change.type === 'move') continue;
      const id = change.type === 'create' ? change.record.id : change.id;
      const conflict = conflictFor(key, id);
      if (change.type === 'delete') {
        if (conflict) continue;
        baseline.raw.delete(id);
        baseline.clean.delete(id);
        continue;
      }
      if (conflict?.reason === 'deleted') continue;
      const sentRecord = sent.find(record => record.id === id)!;
      if (change.type === 'create') {
        baseline.raw.set(id, change.record);
        baseline.clean.set(id, sentRecord);
        continue;
      }
      const raw = { ...baseline.raw.get(id)! };
      const clean = { ...baseline.clean.get(id)! };
      [...Object.keys(change.set), ...change.unset].forEach(field => {
        if (conflict?.fields.includes(field)) return;
        raw[field] = change.set[field];
        clean[field] = sentRecord[field];
      });
      const revision = result.revisions[key]?.[id];
      if (revision !== undefined) raw.__mcpRevision = revision;
      baseline.raw.set(id, raw);
      baseline.clean.set(id, clean);
    }
    new Set(changes.map(change => change.key)).forEach(key => {
      const baseline = this.records.get(key);
      if (baseline) baseline.order = [...new Set((sentState[key] as WorkspaceRecord[]).map(record => record.id))];
    });
  }

  /**
   * Takes in a value written by someone else and returns the state to show.
   * Edits that are not saved yet stay on top. If both sides changed the same
   * field, the old starting value is kept so that saving reports the conflict.
   */
  applyExternal<T>(key: string, stored: unknown, cleaned: T, previous: T): T {
    if (DOCUMENT_KEYS.has(key)) {
      const edited = this.documents.has(key) ? findEditedFields(this.documents.get(key)!.clean, previous as Fields) : [];
      this.documents.set(key, { clean: cleaned as Fields });
      const next = { ...cleaned as Fields, ...Object.fromEntries(edited.map(field => [field, (previous as Fields)[field]])) };
      return isSame(previous, next) ? previous : next as T;
    }

    const before = this.records.get(key);
    const previousRecords = previous as unknown as WorkspaceRecord[];
    const local = before ? this.findChanges(key, previous, false) : [];
    const cleanRecords = cleaned as unknown as WorkspaceRecord[];
    const storedById = indexById((Array.isArray(stored) ? stored : []).filter(record => typeof record?.id === 'string'));
    const baseline: RecordBaseline = {
      raw: new Map(cleanRecords.map(record => [record.id, storedById.get(record.id) ?? record])),
      clean: indexById(cleanRecords),
      order: [...new Set(cleanRecords.map(record => record.id))],
    };
    this.records.set(key, baseline);

    const previousById = indexById(previousRecords);
    const nextById = new Map([...baseline.clean].map(([id, record]) => {
      const shown = previousById.get(id);
      if (!shown || !isSame(shown, record)) return [id, record];
      baseline.clean.set(id, shown);
      return [id, shown];
    }));

    local.forEach(change => {
      if (change.type === 'create') nextById.set(change.record.id, previousById.get(change.record.id)!);
      if (change.type === 'delete') {
        nextById.delete(change.id);
        const raw = baseline.raw.get(change.id);
        if (raw) baseline.raw.set(change.id, { ...raw, __mcpRevision: change.expectedRevision });
      }
      if (change.type !== 'update') return;
      const shown = previousById.get(change.id)!;
      const oldRaw = before!.raw.get(change.id)!;
      const oldClean = before!.clean.get(change.id)!;
      const raw = baseline.raw.get(change.id);
      if (!raw) {
        baseline.raw.set(change.id, oldRaw);
        baseline.clean.set(change.id, oldClean);
        nextById.set(change.id, shown);
        return;
      }
      const nextRaw = { ...raw };
      const nextClean = { ...baseline.clean.get(change.id)! };
      const next = { ...nextClean };
      [...Object.keys(change.set), ...change.unset].forEach(field => {
        next[field] = shown[field];
        if (isSame(raw[field], oldRaw[field])) return;
        nextRaw[field] = oldRaw[field];
        nextClean[field] = oldClean[field];
      });
      baseline.raw.set(change.id, nextRaw);
      baseline.clean.set(change.id, nextClean);
      nextById.set(change.id, next);
    });

    const previousIds = previousRecords.map(record => record.id).filter(id => nextById.has(id));
    const reordered = local.some(change => change.type === 'move' || change.type === 'create');
    const order = local.length === 0
      ? baseline.order
      : reordered ? mergeOrder(previousIds, baseline.order) : mergeOrder(baseline.order, previousIds);
    const next = order.filter(id => nextById.has(id)).map(id => nextById.get(id)!);
    const unchanged = next.length === previousRecords.length && next.every((record, index) => record === previousRecords[index]);
    return unchanged ? previous : next as unknown as T;
  }

  /** Accepts the stored version as the new starting point, so the person's version saves over it. */
  keepMine(conflict: WorkspaceConflict): void {
    this.rebase(conflict);
  }

  /** Drops the person's unsaved version and returns the state to show. */
  useStored(conflict: WorkspaceConflict, state: WorkspaceRecord[]): WorkspaceRecord[] {
    this.rebase(conflict);
    const { current, id, key, fields, reason } = conflict;
    if (reason === 'deleted' || !current) return state.filter(record => record.id !== id);
    if (reason === 'changed') {
      return state.map(record => record.id === id
        ? { ...record, ...Object.fromEntries(fields.map(field => [field, current[field]])) }
        : record);
    }
    const restored = this.records.get(key)!.clean.get(id)!;
    const byId = indexById([...state, restored]);
    return mergeOrder(state.map(record => record.id), this.records.get(key)!.order).filter(item => byId.has(item)).map(item => byId.get(item)!);
  }

  private rebase({ key, id, reason, fields, current }: WorkspaceConflict): void {
    this.conflicts.delete(`${key}:${id}`);
    const baseline = this.records.get(key);
    if (!baseline) return;
    if (reason === 'deleted' || !current) {
      baseline.raw.delete(id);
      baseline.clean.delete(id);
      baseline.order = baseline.order.filter(item => item !== id);
      return;
    }
    const changed = reason === 'changed' ? fields : Object.keys(current);
    const values = Object.fromEntries(changed.map(field => [field, current[field]]));
    baseline.raw.set(id, { ...baseline.raw.get(id), ...values, id });
    baseline.clean.set(id, { ...baseline.clean.get(id), ...values, id });
    if (!baseline.order.includes(id)) baseline.order.push(id);
  }
}
