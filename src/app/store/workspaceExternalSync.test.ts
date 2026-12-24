import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { toast } from 'sonner';
import type { Person, Task } from '../types.ts';
import { PEOPLE_KEY, TASKS_KEY } from './workspacePersistence.ts';
import { releaseTasks } from '../domain/people.ts';
import { createWorkspaceExternalSyncTestHost, type WorkspaceExternalSyncTestHost } from './workspaceExternalSyncTestHost.ts';
import mcpHandlers from '../../../electron/services/mcp-handlers.cjs';

const { handleToolCall } = mcpHandlers as { handleToolCall: (store: unknown, req: unknown, params: unknown) => { error?: { message: string }; result?: { structuredContent: Record<string, unknown> } } };

// This exercises the real production MCP write path (electron/services/
// mcp-handlers.cjs's handleToolCall, over a real electron-store instance --
// not the flat-keyed MemoryStore test double, and not a hand-typed JSON swap
// -- as the "agent", so an "agent write" here really does go through
// task-service.cjs's revision-checked updateTaskDescription exactly as a
// live ACP session's tool call would, AND the broadcast keys the renderer
// receives are derived the same way electron/main.cjs derives them
// (electron/domain/store-diff.cjs's diffStoreSnapshots against a real,
// nested electron-store snapshot), not hand-picked to match what the
// renderer happens to filter for. A prior version of this file used a flat
// MemoryStore and manually emitted {keys: [TASKS_KEY]}, which cannot
// reproduce the bug where electron-store's dot-notation nesting makes a live
// MCP write broadcast the single top-level key 'omvra' instead -- a key the
// renderer's exact-match filter silently discards. The renderer side is the
// real useWorkspacePersistence + useCanonicalWorkspaceHydration pair. Only
// the IPC transport itself is faked, since that's Electron plumbing with no
// in-process equivalent to call directly. Saves run through the real
// workspace-storage-service, the same one electron/ipc/store.cjs calls.


// Performs the real MCP write AND derives/emits the store/did-change
// broadcast the same way electron/main.cjs would for a live agent session --
// via bridge.emitRealStoreChangeAround, not a hand-picked key. Must be
// called inside act() by the caller, since the broadcast synchronously
// triggers renderer state updates.
function realAgentDescriptionWrite(bridge: WorkspaceExternalSyncTestHost, taskId: string, description: string) {
  return bridge.emitRealStoreChangeAround(() => {
    const before = handleToolCall(bridge.mcpStore, {}, { name: 'tasks_get', arguments: { taskId } });
    assert.equal(before.error, undefined, 'tasks_get must succeed before the agent can write');
    const expectedRevision = (before.result!.structuredContent as { __mcpRevision?: number }).__mcpRevision ?? 0;
    const write = handleToolCall(bridge.mcpStore, {}, {
      name: 'tasks_update_description',
      arguments: { taskId, expectedRevision, description },
    });
    assert.equal(write.error, undefined, `real MCP write must succeed: ${write.error?.message}`);
    return write.result!.structuredContent;
  });
}

// Performs the real MCP task creation AND derives/emits the store/did-change
// broadcast the same way electron/main.cjs would -- see
// realAgentDescriptionWrite. Must be called inside act().
function realAgentTaskCreate(bridge: WorkspaceExternalSyncTestHost) {
  return bridge.emitRealStoreChangeAround(() => {
    const write = handleToolCall(bridge.mcpStore, {}, {
      name: 'task_write',
      arguments: {
        title: 'Externally created task',
        statusId: 'open',
        projectIds: ['lane-1'],
        swimlaneId: 'lane-1',
        startDate: '2026-03-21',
        endDate: '2026-03-21',
        swimlaneOnly: false,
      },
    });
    assert.equal(write.error, undefined, `real MCP create must succeed: ${write.error?.message}`);
    return write.result!.structuredContent as { task: Task };
  });
}

test('a task created through the real MCP write path appears in renderer state', async () => {
  const bridge = await createWorkspaceExternalSyncTestHost();
  try {
    const idsBeforeCreate = new Set(bridge.get().tasks.map(item => item.id));
    const callsBeforeSync = bridge.saveCalls.length;
    let created: Task | undefined;

    await bridge.runInAct(async () => { created = realAgentTaskCreate(bridge).task; });
    await bridge.flushMicrotasks();

    assert.ok(created);
    assert.equal(idsBeforeCreate.has(created!.id), false, 'the task must begin outside renderer state');

    assert.equal(bridge.get().tasks.find(item => item.id === created!.id)?.title, 'Externally created task');
    assert.equal(bridge.get().tasks.find(item => item.id === created!.id)?.swimlaneId, 'lane-1');
    assert.equal(bridge.saveCalls.length, callsBeforeSync, 'applying the external create must not echo the full task array back to storage');
  } finally {
    await bridge.cleanup();
  }
});

test('a real MCP write applied while the renderer is idle is not echoed back to storage', async () => {
  const taskId = 'task-idle-external-sync';
  const bridge = await createWorkspaceExternalSyncTestHost({
    initialTask: { id: taskId, description: 'Idle sync initial description', revision: 7 },
  });
  try {
    assert.equal(bridge.get().tasks.find(item => item.id === taskId)?.notes, 'Idle sync initial description', 'the host must hydrate the configured initial task state');

    // Capture the baseline before the external change so any persistence
    // call caused by applying that change is observable as an echo.
    const callsBeforeSync = bridge.saveCalls.length;
    let updated: Record<string, unknown> | undefined;
    await bridge.runInAct(async () => { updated = realAgentDescriptionWrite(bridge, taskId, 'Real agent update via handleToolCall'); });
    await bridge.flushMicrotasks();

    assert.equal(updated?.revision, 8, 'the MCP mutation must advance the configured starting revision');
    assert.equal(bridge.get().tasks.find(item => item.id === taskId)?.notes, 'Real agent update via handleToolCall', 'the real MCP write should be reflected in the renderer');
    assert.equal(bridge.saveCalls.length, callsBeforeSync, 'applying the external sync must not itself trigger a new write-back');
    assert.equal(bridge.get().pendingCanonicalWritesRef.current?.[TASKS_KEY] ?? 0, 0, 'the local-write guard must not be raised by an external sync');
  } finally {
    await bridge.cleanup();
  }
});

const taskOf = (bridge: WorkspaceExternalSyncTestHost, id: string) => bridge.get().tasks.find(item => item.id === id);
const storedTaskOf = (bridge: WorkspaceExternalSyncTestHost, id: string) => (bridge.mcpStore.get(TASKS_KEY) as Task[]).find(item => item.id === id);

async function editTask(bridge: WorkspaceExternalSyncTestHost, id: string, fields: Partial<Task>) {
  await bridge.runInAct(async () => {
    bridge.get().setTasks(previous => previous.map(item => item.id === id ? { ...item, ...fields } : item));
  });
  await bridge.flushMicrotasks();
}

// Stands in for the broadcast main.cjs sends after every write, including ours.
async function broadcast(bridge: WorkspaceExternalSyncTestHost) {
  await bridge.runInAct(async () => { bridge.emitStoreChange([TASKS_KEY]); });
  await bridge.flushMicrotasks();
}

async function withHost(run: (bridge: WorkspaceExternalSyncTestHost, taskId: string) => Promise<void>) {
  const taskId = 'task-under-test';
  const bridge = await createWorkspaceExternalSyncTestHost({
    initialTask: { id: taskId, description: 'Initial description', revision: 11 },
  });
  const toasts: Array<{ kind: string; title: unknown; options: any }> = [];
  const original = { error: toast.error, warning: toast.warning, dismiss: toast.dismiss };
  toast.error = ((title: unknown, options: unknown) => { toasts.push({ kind: 'error', title, options }); return 1; }) as typeof toast.error;
  toast.warning = ((title: unknown, options: unknown) => { toasts.push({ kind: 'warning', title, options }); return 1; }) as typeof toast.warning;
  toast.dismiss = ((id: unknown) => { toasts.push({ kind: 'dismiss', title: id, options: {} }); return id; }) as typeof toast.dismiss;
  shownToasts = toasts;
  try {
    await bridge.releaseAllSaves();
    await run(bridge, taskId);
  } finally {
    Object.assign(toast, original);
    bridge.setFailSaves(false);
    await bridge.cleanup();
  }
}
let shownToasts: Array<{ kind: string; title: unknown; options: any }> = [];

test('editing one task sends one record with only the edited field', () => withHost(async (bridge, taskId) => {
  const before = bridge.saveCalls.length;
  await editTask(bridge, taskId, { title: 'Renamed' });
  assert.equal(bridge.saveCalls.length, before + 1);
  const changes = bridge.saveCalls.at(-1)!;
  assert.equal(changes.length, 1);
  assert.deepEqual(changes[0].type === 'update' && [changes[0].id, changes[0].set], [taskId, { title: 'Renamed' }]);
}));

test('an agent write to another field during a save survives, and both appear', () => withHost(async (bridge, taskId) => {
  await editTask(bridge, taskId, { title: 'Human title' });
  await bridge.runInAct(async () => { realAgentDescriptionWrite(bridge, taskId, 'Agent description'); });
  await bridge.releaseSaveForKey(TASKS_KEY);
  assert.equal(storedTaskOf(bridge, taskId)?.title, 'Human title');
  assert.equal(storedTaskOf(bridge, taskId)?.notes, 'Agent description');
  assert.equal(storedTaskOf(bridge, taskId)?.__mcpRevision, 13, 'both writes raise the revision, so an agent holding an old copy is refused');
  await broadcast(bridge);
  assert.equal(taskOf(bridge, taskId)?.notes, 'Agent description');
  assert.equal(shownToasts.some(item => item.kind === 'warning'), false);
}));

for (const choice of ['mine', 'theirs'] as const) {
  test(`an agent write to the same field is not overwritten until the person chooses (${choice})`, () => withHost(async (bridge, taskId) => {
    await editTask(bridge, taskId, { notes: 'Human description' });
    await bridge.runInAct(async () => { realAgentDescriptionWrite(bridge, taskId, 'Agent description'); });
    await bridge.releaseSaveForKey(TASKS_KEY);
    assert.equal(storedTaskOf(bridge, taskId)?.notes, 'Agent description');
    assert.equal(taskOf(bridge, taskId)?.notes, 'Human description', 'the unsaved version stays visible');
    assert.equal(bridge.closeWindow(), false, 'closing would lose the unsaved version');
    const notice = shownToasts.find(item => item.kind === 'warning')!;
    assert.equal(notice.options.duration, Infinity);

    await bridge.runInAct(async () => { (choice === 'mine' ? notice.options.action : notice.options.cancel).onClick(); });
    await bridge.flushMicrotasks();
    await bridge.releaseAllSaves();
    const expected = choice === 'mine' ? 'Human description' : 'Agent description';
    assert.equal(storedTaskOf(bridge, taskId)?.notes, expected);
    assert.equal(taskOf(bridge, taskId)?.notes, expected);
    assert.equal(bridge.closeWindow(), true);
  }));
}

test('a failed save is shown, keeps every edit and recovers on retry', () => withHost(async (bridge, taskId) => {
  bridge.setFailSaves(true);
  await editTask(bridge, taskId, { title: 'First edit' });
  await bridge.releaseAllSaves();
  const notice = shownToasts.find(item => item.kind === 'error')!;
  assert.equal(notice.options.duration, Infinity);
  assert.equal(notice.options.dismissible, false);
  assert.equal(bridge.closeWindow(), false, 'the window must not close silently');

  await bridge.runInAct(async () => { realAgentDescriptionWrite(bridge, taskId, 'Agent description'); });
  await bridge.flushMicrotasks();
  assert.equal(taskOf(bridge, taskId)?.title, 'First edit', 'an external change must not drop the unsaved edit');

  bridge.setFailSaves(false);
  await bridge.runInAct(async () => { notice.options.action.onClick({ preventDefault() {} }); });
  await bridge.flushMicrotasks();
  await bridge.releaseAllSaves();
  assert.equal(storedTaskOf(bridge, taskId)?.title, 'First edit');
  assert.equal(storedTaskOf(bridge, taskId)?.notes, 'Agent description');
  assert.equal(shownToasts.at(-1)?.kind, 'dismiss');
}));

test('removing a person and handing over their work is one save, stored whole or not at all', () => withHost(async (bridge, taskId) => {
  const people: Person[] = [
    { id: 'leaver', name: 'Leaver', role: 'Lead', kind: 'human' },
    { id: 'receiver', name: 'Receiver', role: 'Lead', kind: 'human' },
  ];
  await bridge.runInAct(async () => {
    bridge.get().setPeople(people);
    bridge.get().setTasks(previous => previous.map(task => ({ ...task, status: 'open', assigneeId: 'leaver' })));
  });
  await bridge.flushMicrotasks();
  await bridge.releaseAllSaves();
  const stored = () => JSON.stringify([bridge.mcpStore.get(PEOPLE_KEY), bridge.mcpStore.get(TASKS_KEY)]);
  const before = stored();
  const savesBefore = bridge.saveCalls.length;

  bridge.setFailSaves(true);
  await bridge.runInAct(async () => {
    bridge.get().setPeople(previous => previous.filter(person => person.id !== 'leaver'));
    bridge.get().setTasks(previous => releaseTasks(previous, people[0], { toPersonId: 'receiver', columns: [] }));
  });
  await bridge.flushMicrotasks();
  assert.equal(bridge.saveCalls.length, savesBefore + 1);
  assert.deepEqual([...new Set(bridge.saveCalls.at(-1)!.map(change => change.key))].sort(), [PEOPLE_KEY, TASKS_KEY].sort());
  await bridge.releaseAllSaves();
  assert.equal(stored(), before, 'a failed save leaves the person and every task as they were');

  bridge.setFailSaves(false);
  await bridge.runInAct(async () => { shownToasts.find(item => item.kind === 'error')!.options.action.onClick({ preventDefault() {} }); });
  await bridge.flushMicrotasks();
  await bridge.releaseAllSaves();
  assert.deepEqual((bridge.mcpStore.get(PEOPLE_KEY) as Person[]).map(person => person.id), ['receiver']);
  assert.equal((bridge.mcpStore.get(TASKS_KEY) as Task[]).every(task => task.assigneeId === 'receiver'), true);
  assert.deepEqual(storedTaskOf(bridge, taskId)?.formerContributors?.map(item => item.name), ['Leaver']);
}));

test('a change made right before closing is written before the window goes', () => withHost(async (bridge, taskId) => {
  await editTask(bridge, taskId, { title: 'Last words' });
  assert.notEqual(storedTaskOf(bridge, taskId)?.title, 'Last words', 'the normal save has not been handled yet');
  assert.equal(bridge.closeWindow(), true);
  assert.equal(storedTaskOf(bridge, taskId)?.title, 'Last words');
  await bridge.releaseAllSaves();
  assert.equal(shownToasts.some(item => item.kind === 'warning'), false, 'the late duplicate is not a conflict');
}));

test('a field from a newer version survives an edit', () => withHost(async (bridge, taskId) => {
  const tasks = bridge.mcpStore.get(TASKS_KEY) as Array<Record<string, unknown>>;
  bridge.mcpStore.set(TASKS_KEY, tasks.map(task => task.id === taskId ? { ...task, future: { kept: true } } : task));
  await broadcast(bridge);
  await editTask(bridge, taskId, { title: 'Edited' });
  await bridge.releaseAllSaves();
  assert.deepEqual((storedTaskOf(bridge, taskId) as unknown as Record<string, unknown>).future, { kept: true });
}));

test('a restore overwrites the stored workspace even when it moved on', () => withHost(async (bridge, taskId) => {
  await bridge.runInAct(async () => { realAgentTaskCreate(bridge); });
  await bridge.runInAct(async () => {
    bridge.get().setTasks(previous => previous.filter(item => item.id === taskId));
    bridge.get().setReplacement(count => count + 1);
  });
  await bridge.flushMicrotasks();
  await bridge.releaseAllSaves();
  assert.deepEqual((bridge.mcpStore.get(TASKS_KEY) as Task[]).map(task => task.id), [taskId]);
}));

test('a workspace that cannot be read is never written over', async () => {
  const bridge = await createWorkspaceExternalSyncTestHost({ failLoad: true });
  try {
    const before = JSON.stringify(bridge.mcpStore.store);
    await bridge.runInAct(async () => { bridge.get().setTasks([{ id: 'x', title: 'X', status: 'open' }]); });
    await bridge.flushMicrotasks();
    assert.equal(bridge.saveCalls.length, 0);
    assert.equal(JSON.stringify(bridge.mcpStore.store), before);
  } finally {
    await bridge.cleanup();
  }
});

test('host cleanup drains writes, clears timers, restores window, and removes its temporary store', async () => {
  const hadWindow = 'window' in globalThis;
  const originalWindow = (globalThis as { window?: unknown }).window;
  const host = await createWorkspaceExternalSyncTestHost();
  const storePath = host.mcpStore.path;

  assert.equal(existsSync(storePath), true);
  await host.cleanup();

  assert.equal(host.pendingSaves.length, 0);
  assert.equal(host.activeTimerCount, 0);
  assert.equal(existsSync(storePath), false);
  assert.equal('window' in globalThis, hadWindow);
  if (hadWindow) assert.equal((globalThis as { window?: unknown }).window, originalWindow);
});
