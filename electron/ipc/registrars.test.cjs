const test = require('node:test');
const assert = require('node:assert/strict');

const { registerStoreIpcHandlers } = require('./store.cjs');
const { registerGoalIpcHandlers } = require('./goals.cjs');
const { registerDocumentIpcHandlers, sanitizePdfFileName } = require('./documents.cjs');
const { registerAttachmentIpcHandlers } = require('./attachments.cjs');
const { registerSkillIpcHandlers } = require('./skills.cjs');
const { registerExternalLinkIpcHandlers } = require('./external-links.cjs');
const { registerRuntimeIpcHandlers } = require('./runtime.cjs');
const { registerAgentRuntimeIpcHandlers } = require('./agent-runtime.cjs');
const { registerTaskContextIpcHandlers } = require('./task-context.cjs');
const { registerPerformanceIpcHandlers } = require('./performance.cjs');

function createIpcHarness() {
  const handlers = new Map();
  return {
    handlers,
    ipcMain: { handle: (channel, handler) => handlers.set(channel, handler) },
  };
}

test('store registrar preserves channels and reports preference writes after persistence', () => {
  const { handlers, ipcMain } = createIpcHarness();
  const values = new Map();
  let persistedValue;
  const store = {
    get: key => values.get(key),
    set: (key, value) => { values.set(key, value); return value; },
    delete: key => values.delete(key),
    get store() { return Object.fromEntries(values); },
  };
  registerStoreIpcHandlers({
    ipcMain,
    store,
    preferencesKey: 'preferences',
    onPreferencesSet: value => { persistedValue = value; },
  });

  const value = { updateChannel: 'rc' };
  assert.equal(handlers.get('store/set')(null, 'preferences', value), value);
  assert.equal(store.get('preferences'), value);
  assert.equal(persistedValue, value);
  assert.deepEqual([...handlers.keys()].sort(), ['store/apply-changes', 'store/delete', 'store/export', 'store/get', 'store/get-many', 'store/set', 'store/set-many', 'store/usage']);
});

test('an export leaves out records that are only true here or made from the preferences', () => {
  const { handlers, ipcMain } = createIpcHarness();
  const values = { omvra: { tasks: { v1: [{ id: 'a' }] }, loadedCopy: { v1: { loads: 3 } }, workspaceSettings: { v1: { skillFallback: 'stop' } } } };
  registerStoreIpcHandlers({ ipcMain, store: { get: () => undefined, set() {}, delete() {}, store: values }, preferencesKey: 'preferences' });
  assert.deepEqual(handlers.get('store/export')(), { omvra: { tasks: { v1: [{ id: 'a' }] } } });
  assert.ok(values.omvra.loadedCopy, 'the store itself is unchanged');
});

test('store registrar batches workspace writes into one store assignment', () => {
  const { handlers, ipcMain } = createIpcHarness();
  let persistedStore = { existing: true };
  let writes = 0;
  const store = {
    get: key => persistedStore[key],
    set: (key, value) => { persistedStore[key] = value; writes += 1; return value; },
    delete: key => delete persistedStore[key],
    get store() { return persistedStore; },
    set store(value) { persistedStore = value; writes += 1; },
  };
  registerStoreIpcHandlers({ ipcMain, store, preferencesKey: 'preferences' });

  assert.deepEqual(handlers.get('store/set-many')(null, { tasks: [1], people: [2] }), { count: 2 });
  assert.deepEqual(persistedStore, { existing: true, tasks: [1], people: [2] });
  assert.equal(writes, 1);
});

test('store registrar reads and writes dotted electron-store keys', () => {
  const { handlers, ipcMain } = createIpcHarness();
  let persistedStore = { omvra: { tasks: { v1: ['old'] } } };
  const store = {
    get: key => key === 'omvra.tasks.v1' ? persistedStore.omvra.tasks.v1 : undefined,
    set: () => { throw new Error('set fallback should not be used'); },
    delete: () => true,
    get store() { return persistedStore; },
    set store(value) { persistedStore = value; },
  };
  registerStoreIpcHandlers({ ipcMain, store, preferencesKey: 'preferences' });

  assert.deepEqual(handlers.get('store/get-many')(null, ['omvra.tasks.v1']), { 'omvra.tasks.v1': ['old'] });
  assert.deepEqual(handlers.get('store/set-many')(null, { 'omvra.tasks.v1': ['new'] }), { count: 1 });
  assert.deepEqual(persistedStore, { omvra: { tasks: { v1: ['new'] } } });
});

test('store registrar reports renderer mutation keys without reading the whole store', () => {
  const { handlers, ipcMain } = createIpcHarness();
  const mutations = [];
  const store = {
    get: () => undefined,
    set: (key, value) => value,
    delete: () => true,
    get store() { return {}; },
    set store(value) { void value; },
  };
  registerStoreIpcHandlers({ ipcMain, store, preferencesKey: 'preferences', onStoreMutation: keys => mutations.push(keys) });

  handlers.get('store/set')(null, 'tasks', [1]);
  handlers.get('store/set-many')(null, { people: [2], projects: [3] });
  handlers.get('store/delete')(null, 'filters');

  assert.deepEqual(mutations, [['tasks'], ['people', 'projects'], ['filters']]);
});

test('store registrar applies record changes, hints only written keys and clears hints after a failure', () => {
  const { handlers, ipcMain } = createIpcHarness();
  let persisted = { omvra: { tasks: { v1: [{ id: 'a', title: 'A' }] } } };
  let fail = false;
  const hints = [];
  let settled = 0;
  const store = {
    get: () => undefined,
    get store() { return structuredClone(persisted); },
    set store(value) { if (fail) throw new Error('disk full'); persisted = value; },
  };
  registerStoreIpcHandlers({ ipcMain, store, preferencesKey: 'preferences', onStoreMutation: keys => hints.push(keys), onStoreMutationSettled: () => { settled += 1; } });
  const edit = (title, base) => ({ changes: [{ type: 'update', key: 'omvra.tasks.v1', id: 'a', set: { title }, unset: [], base: { title: base } }] });

  assert.equal(handlers.get('store/apply-changes')(null, edit('B', 'A')).ok, true);
  assert.equal(persisted.omvra.tasks.v1[0].title, 'B');
  fail = true;
  assert.throws(() => handlers.get('store/apply-changes')(null, edit('C', 'B')), /disk full/);
  assert.deepEqual(hints, [['omvra.tasks.v1'], ['omvra.tasks.v1']]);
  assert.equal(settled, 2);
});

test('store registrar reads only requested keys', () => {
  const { handlers, ipcMain } = createIpcHarness();
  const values = { tasks: [1], people: [2], runtime: [3] };
  const store = {
    get: key => values[key],
    set: () => {},
    delete: () => {},
    get store() { throw new Error('get-many should use targeted reads'); },
  };
  registerStoreIpcHandlers({ ipcMain, store, preferencesKey: 'preferences' });

  assert.deepEqual(handlers.get('store/get-many')(null, ['tasks', 'people']), {
    tasks: [1],
    people: [2],
  });
});

test('performance registrar delegates timing records and local log controls', async () => {
  const { handlers, ipcMain } = createIpcHarness();
  const calls = [];
  registerPerformanceIpcHandlers({
    ipcMain,
    performanceLog: {
      record: details => { calls.push(['record', details]); return { ok: true }; },
      recordMany: events => { calls.push(['record-batch', events]); return { ok: true }; },
      openFolder: () => { calls.push(['open']); return { ok: true }; },
      clear: () => { calls.push(['clear']); return { ok: true }; },
    },
  });

  assert.deepEqual(await handlers.get('performance/record')(null, { operation: 'render' }), { ok: true });
  assert.deepEqual(await handlers.get('performance/record-batch')(null, [{ operation: 'render' }]), { ok: true });
  assert.deepEqual(await handlers.get('performance/open-logs-folder')(), { ok: true });
  assert.deepEqual(await handlers.get('performance/clear-logs')(), { ok: true });
  assert.deepEqual(calls, [['record', { operation: 'render' }], ['record-batch', [{ operation: 'render' }]], ['open'], ['clear']]);
});

test('agent runtime session listing is read-only and never reconciles bindings', async () => {
  const { handlers, ipcMain } = createIpcHarness();
  let reconcileCalls = 0;
  registerAgentRuntimeIpcHandlers({
    ipcMain,
    listAgentRuntimeSessions: payload => ({ ok: true, payload }),
    reconcileAgentRuntimeSessions: () => { reconcileCalls += 1; },
  });

  assert.deepEqual(await handlers.get('agent-runtime/sessions/list')(null, { limit: 25 }), {
    ok: true,
    payload: { limit: 25 },
  });
  assert.equal(reconcileCalls, 0);
});

test('Goal registrar rejects missing reset ids before creating a lifecycle service', () => {
  const { handlers, ipcMain } = createIpcHarness();
  let lifecycleCreated = false;
  registerGoalIpcHandlers({
    ipcMain,
    goalRuntime: { get: () => null, emit: () => {} },
    recordPolicyImpact: () => ({ ok: true, changed: false }),
    createLifecycle: () => { lifecycleCreated = true; return {}; },
    updateGoal: () => ({}),
    updateGoalArtifacts: () => ({}),
    createCommandId: () => 'command-1',
  });

  assert.deepEqual(handlers.get('goals/reset-execution')(null, {}), {
    ok: false,
    error: 'GOAL_ID_REQUIRED',
    message: 'goalId is required.',
  });
  assert.equal(lifecycleCreated, false);
});

test('document and attachment registrars keep invalid inputs fail-safe', async () => {
  const { handlers, ipcMain } = createIpcHarness();
  const BrowserWindow = { fromWebContents: () => null };
  const dialog = { showSaveDialog: async () => ({ canceled: true }), showOpenDialog: async () => ({ canceled: true, filePaths: [] }) };
  const fs = { promises: { stat: async () => { throw new Error('not found'); } } };
  const shell = { showItemInFolder: () => {} };
  registerDocumentIpcHandlers({ ipcMain, BrowserWindow, dialog, fs, shell });
  registerAttachmentIpcHandlers({ ipcMain, dialog, fs, shell, attachments: {} });

  assert.equal(sanitizePdfFileName('unsafe/name'), 'unsafe-name.pdf');
  assert.deepEqual(await handlers.get('tasks/export-pdf')({}, {}), { success: false, error: 'PDF content is missing.' });
  assert.deepEqual(await handlers.get('agent-configurations/export')({}, {}), { success: false, error: 'Agent configuration data is missing.' });
  assert.deepEqual(await handlers.get('attachments/reveal')(null, ''), { success: false, error: 'Attachment path is required' });
});

test('external-link and runtime registrars preserve denial behavior', async () => {
  const { handlers, ipcMain } = createIpcHarness();
  let opened = false;
  registerExternalLinkIpcHandlers({ ipcMain, shell: { openExternal: async () => { opened = true; } } });
  registerRuntimeIpcHandlers({
    ipcMain,
    getAppRuntimeInfo: () => ({ name: 'Omvra' }),
    restartMcpServer: () => {},
    isMcpServerRunning: () => false,
    getMcpListenerStatus: () => ({}),
  });

  assert.deepEqual(await handlers.get('open-external')(null, 'file:///tmp/private'), { success: false, error: 'Invalid protocol' });
  assert.equal(opened, false);
  assert.equal((await handlers.get('mcp/restart-server')()).success, false);
  assert.deepEqual(handlers.get('app/get-runtime-info')(), { name: 'Omvra' });
});

test('agent runtime registrar validates writes and keeps custom schemes behind its dedicated boundary', async () => {
  const { handlers, ipcMain } = createIpcHarness();
  const values = new Map();
  const store = { get: key => values.get(key), set: (key, value) => values.set(key, value) };
  let opened;
  registerAgentRuntimeIpcHandlers({
    ipcMain,
    store,
    shell: { openExternal: async url => { opened = url; } },
    evaluateAgentRuntimeGovernance: payload => ({ ok: true, bindingId: payload.bindingId, action: 'warn' }),
    readAgentWorkHistory: async () => ({ ok: true, sessions: [], attempts: [] }),
    continueAgentRuntimeTaskSession: bindingId => ({ ok: true, bindingId }),
    resolveManagedWorkspace: taskId => ({ workspacePath: `/tmp/agent-workspaces/${taskId}`, source: 'scratch-workspace' }),
  });

  const saved = await handlers.get('agent-runtime/save-profile')(null, {
    id: 'external', name: 'Codex', integrationMode: 'external-handoff', externalUrlScheme: 'codex', enabled: true,
  });
  assert.equal(saved.ok, true);
  assert.deepEqual((await handlers.get('agent-runtime/save-defaults')(null, { globalProfileId: 'external', projectProfileIds: {} })).value.globalProfileId, 'external');
  const handoff = await handlers.get('agent-runtime/open-external')(null, {
    workspacePath: '/tmp/workspace', taskId: 'task-1', contextReference: 'omvra://task/task-1', prompt: 'Continue task',
  });
  assert.equal(handoff.ok, true);
  assert.equal(new URL(opened).protocol, 'codex:');
  assert.equal(handlers.has('agent-runtime/test-connection'), true);
  assert.deepEqual((await handlers.get('agent-runtime/resolve-managed-workspace')(null, 'task-1')).value, { workspacePath: '/tmp/agent-workspaces/task-1', source: 'scratch-workspace' });
  assert.deepEqual(await handlers.get('agent-runtime/sessions/evaluate-governance')(null, { bindingId: 'binding-1' }), { ok: true, bindingId: 'binding-1', action: 'warn' });
  assert.deepEqual(await handlers.get('agent-runtime/sessions/work-history')(), { ok: true, sessions: [], attempts: [] });
  assert.deepEqual(await handlers.get('agent-runtime/sessions/continue-task')(null, 'binding-1'), { ok: true, bindingId: 'binding-1' });
});

test('task context registrar keeps reads targeted and checkpoints human-authored', () => {
  const { handlers, ipcMain } = createIpcHarness();
  let appendOptions;
  registerTaskContextIpcHandlers({
    ipcMain,
    store: {},
    listTaskContextEntries: (_store, options) => ({ ok: true, entries: [], taskId: options.taskId, hasMore: false }),
    getTaskContextEntry: (_store, options) => ({ ok: true, entry: { id: options.entryId }, sources: [] }),
    appendTaskContextEntry: (_store, options) => { appendOptions = options; return { ok: true, entry: options }; },
  });

  assert.equal(handlers.get('task-context/list')(null, { taskId: 'task-1' }).taskId, 'task-1');
  assert.equal(handlers.get('task-context/get')(null, { taskId: 'task-1', entryId: 'entry-1' }).entry.id, 'entry-1');
  const appended = handlers.get('task-context/append-checkpoint')(null, {
    taskId: 'task-1', expectedRevision: 4, summary: 'Keep the compact history.', idempotencyKey: 'manual-1',
  });
  assert.equal(appended.ok, true);
  assert.equal(appendOptions.kind, 'context-checkpoint');
  assert.equal(appendOptions.provenance, 'human-authored');
  assert.deepEqual(appendOptions.sourceRefs, [{ type: 'task-change', id: 'task-1@4' }]);
  assert.equal(handlers.get('task-context/append-checkpoint')(null, { taskId: '', summary: '' }).error, 'TASK_ID_REQUIRED');
});

test('notification visibility validates input and takes ownership from the IPC sender',async()=>{
 const {handlers,ipcMain}=createIpcHarness(),calls=[];
 registerAgentRuntimeIpcHandlers({ipcMain,store:{},setNotificationVisibility:(sender,taskId)=>{calls.push([sender.id,taskId]);return {ok:true};}});
 const invoke=payload=>handlers.get('agent-runtime/sessions/notification-visibility')({sender:{id:7}},payload);
 assert.equal((await invoke({visible:'true',taskId:'task'})).ok,false);
 assert.equal((await invoke({visible:true,taskId:'bad/id'})).ok,false);
 assert.equal((await invoke({visible:true,taskId:'task',senderId:999})).ok,true);
 assert.equal((await invoke({visible:false})).ok,true);
 assert.deepEqual(calls,[[7,'task'],[7,null]]);
});

test('delivery commands are sender-scoped and fail closed without a delivery owner',async()=>{
 const unavailable=createIpcHarness();
 registerAgentRuntimeIpcHandlers({ipcMain:unavailable.ipcMain,store:{}});
 assert.equal((await unavailable.handlers.get('agent-runtime/sessions/delivery/subscribe')({sender:{id:7}},{bindingId:'b'})).error,'DELIVERY_UNAVAILABLE');
 const {handlers,ipcMain}=createIpcHarness(),calls=[];
 const delivery=Object.fromEntries(['subscribe','setVisibility','snapshot','acknowledge','unsubscribe','diagnostics'].map(method=>[method,(sender,payload)=>{calls.push([method,sender.id,payload]);return {ok:true};}]));
 registerAgentRuntimeIpcHandlers({ipcMain,store:{},delivery});
 assert.equal((await handlers.get('agent-runtime/sessions/delivery/ack')({sender:{id:7}},null)).error,'INVALID_DELIVERY_REQUEST');
 await handlers.get('agent-runtime/sessions/delivery/subscribe')({sender:{id:7}},{bindingId:'b',visible:true,requestId:1});
 await handlers.get('agent-runtime/sessions/delivery/diagnostics')({sender:{id:7}});
 assert.deepEqual(calls.map(([method,sender])=>[method,sender]),[['subscribe',7],['diagnostics',7]]);
});

test('runtime request IPC preserves permission arrays and numeric zero through response submission', async () => {
  const {handlers,ipcMain}=createIpcHarness();
  const pending=[{bindingId:'b',requestId:0,responseKind:'elicitation',message:'Approve?',fields:[]}];
  let submitted;
  registerAgentRuntimeIpcHandlers({ipcMain,store:{},listAgentRuntimeSessionRequests:()=>pending,respondAgentRuntimeSession:(bindingId,requestId,result)=>{submitted={bindingId,requestId,result};return {ok:true};}});
  const requests=await handlers.get('agent-runtime/sessions/requests')(null,'b');
  assert.ok(Array.isArray(requests));
  assert.deepEqual(requests,pending);
  const response={action:'accept',content:{approved:true}};
  assert.equal((await handlers.get('agent-runtime/sessions/respond')(null,{bindingId:'b',requestId:requests[0].requestId,result:response})).ok,true);
  assert.deepEqual(submitted,{bindingId:'b',requestId:0,result:response});
});

test('skill registrar lists known skills and the names an agent already uses', () => {
  const { handlers, ipcMain } = createIpcHarness();
  registerSkillIpcHandlers({ ipcMain, getOptions: () => ({ skillsRoot: require('node:path').join(__dirname, '../../src/skills') }) });
  const result = handlers.get('skills/describe')(null, 'Run `npm`, then use `house-style`.');
  assert.ok(result.known.length > 0);
  assert.deepEqual(result.named, ['house-style']);
  const known = handlers.get('skills/describe')(null, `Use \`${result.known[0]}\`.`);
  assert.deepEqual(known.named, [result.known[0]]);
});

test('skill registrar answers each requirement in order and passes on only known text fields', () => {
  const { handlers, ipcMain } = createIpcHarness();
  const asked = [];
  registerSkillIpcHandlers({ ipcMain, getOptions: () => ({}), resolveGoalSkills: (goalId, requirements) => {
    asked.push([goalId, ...requirements]);
    return requirements[0].skillId === 'gone'
      ? { skills: [], blockingResults: [{ code: 'MISSING_SKILL' }] }
      : { skills: [{ skillId: 'review', version: '0.0.0', source: 'omvra-configured', root: '/skills' }], blockingResults: [] };
  } });
  const result = handlers.get('skills/resolve-for-goal')(null, { goalId: 'g', requirements: [{ skillId: ' review ', version: 2, root: '/other' }, { skillId: 'gone' }, null, {}] });
  assert.deepEqual(asked, [['g', { skillId: 'review' }], ['g', { skillId: 'gone' }]]);
  assert.deepEqual(result, [
    { ok: true, skillId: 'review', version: null, source: 'omvra-configured', root: '/skills', fallback: null },
    { ok: false, skillId: 'gone', code: 'MISSING_SKILL' },
  ]);
  assert.deepEqual(handlers.get('skills/resolve-for-goal')(null, undefined), []);
  assert.deepEqual(handlers.get('skills/inspect-roots')(null, 'nonsense'), []);
});

test('skill registrar lists skills for picking and passes only plain values to the importer', async () => {
  const { handlers, ipcMain } = createIpcHarness();
  const path = require('node:path');
  registerSkillIpcHandlers({
    ipcMain,
    getOptions: () => ({ skillsRoot: path.join(__dirname, '../../src/skills'), documentsPath: path.join(__dirname, 'nowhere'), homePath: __dirname }),
    dialog: { showOpenDialog: async () => ({ canceled: true, filePaths: ['/ignored'] }) },
  });
  const { skills, folder } = handlers.get('skills/catalog')();
  assert.ok(skills.length > 0);
  assert.ok(skills.every(skill => skill.summary && skill.problem === null));
  assert.deepEqual([folder.label, folder.isNew], ['nowhere/skills', true]);
  assert.deepEqual(await handlers.get('skills/pick-files')(null, 'files'), []);
  assert.deepEqual(handlers.get('skills/inspect-files')(null, [null, 5, 'relative.md']), []);
  assert.deepEqual((await handlers.get('skills/import-files')(null, 'nonsense')).saved, []);
});
