// Streams made-up agent output through the real runner, SQLite history and delivery layer.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { createAgentWorkRepository } = require('./agent-work-repository.cjs');
const { createAgentWorkSessionService } = require('./agent-work-session-service.cjs');
const { createAgentRuntimeSessionRunner } = require('./agent-runtime-session-runner.cjs');
const { createAgentRuntimeDelivery } = require('./agent-runtime-delivery.cjs');

const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
const delta = text => ({ method: 'item/agentMessage/delta', params: { delta: text } });
const words = (count, from = 0, label = 'w') => Array.from({ length: count }, (_, index) => `${label}${index + from} `);

async function harness(t, { beforeAppend = async () => {} } = {}) {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'omvra-output-burst-'));
  const values = new Map();
  const store = { path: path.join(directory, 'workspace.json'), get: key => structuredClone(values.get(key)), set: (key, value) => values.set(key, structuredClone(value)) };
  const repository = await createAgentWorkRepository({ storePath: store.path, maintenanceSuspended: true });
  const tasks = [{ id: 'task-0', status: 'in-progress', __mcpRevision: 1 }];
  const service = createAgentWorkSessionService({ repository, store, readTasks: () => tasks, attachBindingToAttempt: () => ({ ok: true }), appendTaskContext: () => ({ ok: true }) });
  const emitted = [];
  const envelopes = [];
  let appends = 0;
  let runner;
  const delivery = createAgentRuntimeDelivery({
    listRequests: id => runner.listRequests(id),
    loadBinding: async id => (await service.list(store, { bindingId: id })).bindings[0],
  });
  const notifiers = new Map();
  let creating;
  runner = createAgentRuntimeSessionRunner({
    store,
    resolveProfile: () => ({ ok: true, profile: { id: 'runtime-1' } }),
    listSessions: service.list,
    updateBinding: service.updateBinding,
    appendEvent: async (...args) => { appends += 1; await beforeAppend(); return service.appendEvent(...args); },
    emitRuntimeEvent: payload => { emitted.push(payload); delivery.accept(payload); },
    createClient: () => {
      const id = creating;
      return {
        onNotification: callback => { notifiers.set(id, callback); return () => {}; },
        initialize: async () => ({ capabilities: { resume: true, prompt: true, cancel: true } }),
        resumeSession: async () => ({ sessionId: `thread-${id}` }),
        prompt: async () => {},
        cancel: async () => ({ acknowledged: true }),
        closeSession: async () => {},
        close: () => {},
      };
    },
  });
  t.after(async () => {
    await runner.dispose();
    delivery.dispose();
    await repository.close().catch(() => {});
    await fs.rm(directory, { recursive: true, force: true });
  });
  const sessions = [];
  for (const [index, task] of tasks.entries()) {
    let binding = (await service.createBinding(store, { runtimeProfileId: 'runtime-1', scope: { kind: 'task', taskId: task.id, executionAttemptId: `attempt-${index}`, taskRevision: 1 }, idempotencyKey: `session-${index}` })).binding;
    binding = (await service.updateBinding(store, { bindingId: binding.id, expectedRevision: binding.revision, state: 'interrupted', opaqueSessionRef: `thread-${index}` })).binding;
    creating = binding.id;
    assert.equal((await runner.resume(binding.id, { workspacePath: directory })).ok, true);
    const notify = notifiers.get(binding.id);
    await notify({ method: 'turn/started', params: { state: 'active' } });
    const subscription = await delivery.subscribe({ ownerId: index + 1, bindingId: binding.id, visible: true, requestId: 1, send: envelope => {
      envelopes.push(envelope);
      setImmediate(() => delivery.acknowledge({ ownerId: index + 1, subscriptionId: subscription.subscriptionId, version: envelope.version }));
    } });
    let requestId = 1;
    sessions.push({ id: binding.id, notify, text: () => delivery.snapshot({ ownerId: index + 1, subscriptionId: subscription.subscriptionId, requestId: ++requestId }).snapshot.output.text });
  }
  const start = { appends, emitted: emitted.length };
  return { runner, repository, delivery, sessions, emitted, envelopes, appends: () => appends - start.appends, failures: () => emitted.filter(item => item.kind === 'storage-failure') };
}

test('1,000 messages in one burst arrive complete with few history writes and screen updates', async t => {
  const h = await harness(t);
  const [session] = h.sessions;
  const sent = words(1000);
  for (const text of sent) session.notify(delta(text));
  await h.runner.flush();
  assert.equal(session.text(), sent.join('').trim());
  assert.deepEqual(h.failures(), []);
  assert.ok(h.appends() <= 5, `history writes: ${h.appends()}`);
  await pause(150);
  const outputs = h.envelopes.filter(item => item.kind === 'output');
  assert.ok(outputs.length <= 5, `screen updates: ${outputs.length}`);
  const durable = JSON.stringify(await h.repository.snapshot({ bindingId: session.id, limit: 100 }));
  assert.equal(durable.includes('w999'), false, 'text is never stored');
});

test('a steady stream writes history at most about twenty times a second', async t => {
  const h = await harness(t);
  const [session] = h.sessions;
  const sent = [];
  const started = Date.now();
  while (Date.now() - started < 1000) { const text = `s${sent.length} `; sent.push(text); session.notify(delta(text)); await pause(2); }
  await h.runner.flush();
  assert.equal(session.text(), sent.join('').trim());
  assert.ok(sent.length > 100);
  assert.ok(h.appends() <= 24, `history writes: ${h.appends()} for ${sent.length} messages`);
});

test('a request or completion in a burst waits for no timer and never overtakes earlier text', async t => {
  const h = await harness(t);
  const [session] = h.sessions;
  for (const text of words(500)) session.notify(delta(text));
  const started = Date.now();
  await session.notify({ id: 'ask', method: 'session/request_permission', params: { toolCall: { title: 'Read' }, options: [{ optionId: 'yes', name: 'Allow', kind: 'allow_once' }] } });
  assert.ok(Date.now() - started < 1000);
  assert.equal(h.runner.listRequests(session.id).length, 1);
  assert.match(session.text(), /^w0 .* w499$/);
  const asked = h.emitted.findIndex(item => item.requestId === 'ask');
  assert.equal(h.emitted.slice(0, asked).filter(item => item.event?.messagePreview).length, 500);
});

test('completion shows all text first and late text is ignored', async t => {
  const h = await harness(t);
  const [session] = h.sessions;
  for (const text of words(300)) session.notify(delta(text));
  await session.notify({ method: 'turn/completed', params: { status: 'completed' } });
  session.notify(delta('late '));
  await h.runner.flush();
  const final = h.envelopes.find(item => item.kind === 'snapshot' && item.barrier.state === 'committed');
  assert.match(final.output.text, /^w0 .* w299$/);
  assert.equal(session.text().includes('late'), false);
  assert.deepEqual(h.failures(), []);
});

test('text before and after a tool step keeps its order, spaces and line breaks', async t => {
  const h = await harness(t);
  const [session] = h.sessions;
  for (const text of ['One', ' ', 'two', '\n\n', 'three ']) session.notify(delta(text));
  session.notify({ method: 'item/toolCall/updated', params: { requestId: 'tool-1', state: 'completed', toolName: 'read' } });
  session.notify(delta('four'));
  await h.runner.flush();
  assert.equal(session.text(), 'One two\n\nthree four');
  const order = h.emitted.filter(item => item.kind === 'event').map(item => item.event.messagePreview ?? item.event.type).slice(-7);
  assert.deepEqual(order, ['One', ' ', 'two', '\n\n', 'three ', 'tool-state', 'four']);
});

// Only one session may work at a time. This in-memory history hides that, to test the text handling with two.
test('two sessions streaming at once never mix text', async () => {
  const bindings = new Map(['a', 'b'].map(id => [id, { id, revision: 1, runtimeProfileId: 'runtime-1', state: 'interrupted', opaqueSessionRef: id, scope: { kind: 'goal-node' } }]));
  const seen = { a: '', b: '' };
  const notifiers = {};
  let creating;
  const runner = createAgentRuntimeSessionRunner({
    store: {},
    resolveProfile: () => ({ ok: true, profile: { id: 'runtime-1' } }),
    listSessions: (_store, { bindingId, activeOnly }) => ({ bindings: activeOnly ? [] : bindingId ? [bindings.get(bindingId)] : [...bindings.values()] }),
    updateBinding: (_store, input) => {
      const binding = { ...bindings.get(input.bindingId), ...input, revision: input.expectedRevision + 1 };
      bindings.set(input.bindingId, binding);
      return { ok: true, binding };
    },
    appendEvent: async (_store, input) => ({ ok: true, event: { bindingId: input.bindingId, type: 'message-observed', messagePreviews: input.messagePreviews } }),
    emitRuntimeEvent: ({ event, binding }) => { if (event?.messagePreview) { assert.equal(binding.id, event.bindingId); seen[event.bindingId] += event.messagePreview; } },
    createClient: () => { const id = creating; return {
      onNotification: callback => { notifiers[id] = callback; return () => {}; },
      initialize: async () => ({ capabilities: { resume: true } }),
      resumeSession: async () => ({ sessionId: id }),
      prompt: async () => {}, close: () => {},
    }; },
  });
  for (creating of ['a', 'b']) assert.equal((await runner.resume(creating, { workspacePath: '/tmp' })).ok, true);
  for (let index = 0; index < 400; index += 1) for (const id of ['a', 'b']) notifiers[id](delta(`${id}${index} `));
  await runner.flush();
  assert.equal(seen.a, words(400, 0, 'a').join(''));
  assert.equal(seen.b, words(400, 0, 'b').join(''));
  await runner.dispose();
});

test('cancel, close and shutdown keep the text already received and leave no timers', async t => {
  for (const end of ['cancel', 'close', 'shutdown']) {
    const h = await harness(t);
    const [session] = h.sessions;
    session.notify(delta('first '));
    for (const text of words(50)) session.notify(delta(text));
    if (end === 'cancel') assert.equal((await h.runner.invoke(session.id, 'cancel')).ok, true);
    if (end === 'close') assert.equal((await h.runner.close(session.id)).ok, true);
    if (end === 'shutdown') await h.runner.dispose();
    assert.equal(h.emitted.filter(item => item.event?.messagePreview).length, 51, end);
    const count = h.emitted.length;
    await pause(80);
    assert.equal(h.emitted.length, count, `${end}: nothing arrives afterwards`);
  }
});

test('while history is slow, waiting text stays bounded and only text too old to show is dropped', async t => {
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  let blocking = false;
  const h = await harness(t, { beforeAppend: () => blocking ? gate : undefined });
  const [session] = h.sessions;
  blocking = true;
  session.notify(delta('start '));
  await pause(10);
  const line = 'x'.repeat(1000);
  for (let index = 0; index < 3000; index += 1) session.notify(delta(`${line}${index} `));
  blocking = false;
  release();
  await h.runner.flush();
  assert.deepEqual(h.failures(), []);
  const kept = h.emitted.filter(item => item.event?.messagePreview).reduce((sum, item) => sum + item.event.messagePreview.length, 0);
  assert.ok(kept <= 256 * 1024 + 2000, `kept ${kept}`);
  assert.ok(kept >= 100 * 1024, 'more than supervision can show is always kept');
  assert.ok(session.text().endsWith('x2999'));
});

test('a full queue is reported once and still admits an approval request', async t => {
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  let blocking = false;
  const h = await harness(t, { beforeAppend: () => blocking ? gate : undefined });
  const [session] = h.sessions;
  blocking = true;
  for (let index = 0; index < 3000; index += 1) session.notify({ method: 'item/toolCall/updated', params: { requestId: `tool-${index}`, state: 'completed', toolName: 'read' } });
  assert.equal(h.failures().length, 1);
  const asked = session.notify({ id: 'ask', method: 'session/request_permission', params: { toolCall: { title: 'Read' }, options: [{ optionId: 'yes', name: 'Allow', kind: 'allow_once' }] } });
  blocking = false;
  release();
  await asked;
  assert.equal(h.runner.listRequests(session.id).length, 1);
});

test('Stop reaches the agent and stops waiting even when history is stuck', async t => {
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  let blocking = false;
  const h = await harness(t, { beforeAppend: () => blocking ? gate : undefined });
  const [session] = h.sessions;
  blocking = true;
  session.notify(delta('stuck '));
  await pause(10);
  const started = Date.now();
  assert.equal((await h.runner.invoke(session.id, 'cancel')).ok, true);
  assert.ok(Date.now() - started < 1500, 'Stop is not held up');
  blocking = false;
  release();
  await h.runner.flush();
  assert.deepEqual(h.failures(), [], 'late text is not a storage failure');
});
