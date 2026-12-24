// The runner, the real clients and the real history database, with an agent process that follows a script.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createAgentWorkRepository } = require('./agent-work-repository.cjs');
const { createAgentWorkSessionService } = require('./agent-work-session-service.cjs');
const { createAgentRuntimeDelivery } = require('./agent-runtime-delivery.cjs');
const { createAgentRuntimeSessionRunner } = require('./agent-runtime-session-runner.cjs');

const IN_FLIGHT = ['queued', 'starting', 'active', 'waiting-input', 'cancelling'];
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
async function until(check, ms = 3_000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    const value = await check();
    if (value) return value;
    await wait(10);
  }
  throw new Error('The expected state was not reached.');
}

async function rig(t, protocol, turns, lateMs = 0) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'omvra-turn-lifecycle-'));
  const planPath = path.join(folder, 'plan.json');
  const plan = next => fs.writeFileSync(planPath, JSON.stringify({ protocol, turns: next, lateMs }));
  plan(turns);
  const values = new Map();
  const store = { path: path.join(folder, 'workspace.json'), get: key => structuredClone(values.get(key)), set: (key, value) => values.set(key, structuredClone(value)) };
  const tasks = ['a', 'b'].map(id => ({ id, title: id, status: 'open', __mcpRevision: 1 }));
  const findTask = id => tasks.find(task => task.id === id);
  const repository = await createAgentWorkRepository({ storePath: store.path, maintenanceSuspended: true });
  const service = createAgentWorkSessionService({ repository, store, readTasks: () => tasks, attachBindingToAttempt: () => ({ ok: true }), appendTaskContext: () => ({ ok: true }) });
  const emitted = [];
  const delivery = createAgentRuntimeDelivery();
  const runner = createAgentRuntimeSessionRunner({
    store,
    readFinalText: delivery.finalText,
    resolveProfile: () => ({ ok: true, profile: {
      id: 'runtime-1',
      integrationMode: protocol === 'acp' ? 'acp-local-stdio' : 'codex-app-server-stdio',
      executablePath: process.execPath,
      fixedArgs: [path.join(__dirname, 'scripted-agent.fixture.cjs'), planPath],
    } }),
    confirmStart: (_store, { taskId }) => ({ canStart: true, task: findTask(taskId), contractSnapshot: { taskId, taskRevision: 1, contributionId: null }, contractDigest: 'digest' }),
    transitionContribution: () => ({ ok: true }),
    moveTaskToStatus: (_store, { taskId, statusId }) => { findTask(taskId).status = statusId; return { ok: true, task: findTask(taskId) }; },
    createBinding: service.createBinding,
    updateBinding: service.updateBinding,
    appendEvent: service.appendEvent,
    listSessions: service.list,
    getTaskById: (_store, id) => findTask(id),
    emitRuntimeEvent: event => { emitted.push(event); delivery.accept(event); },
  });
  t.after(async () => {
    await runner.dispose();
    delivery.dispose();
    await repository.close();
    fs.rmSync(folder, { recursive: true, force: true });
  });
  let key = 0;
  const sessions = async () => (await service.list(store, { limit: 20 })).bindings;
  const h = {
    runner, tasks, emitted, plan, sessions,
    start: taskId => runner.start({ confirmed: true, taskId, workspacePath: folder, idempotencyKey: `start-${key += 1}` }),
    resume: id => runner.resume(id, { workspacePath: folder }),
    session: async id => (await service.list(store, { bindingId: id })).bindings[0],
    turn: async id => (await h.session(id)).turn.state,
    log: () => fs.readFileSync(`${planPath}.log`, 'utf8').trim().split('\n'),
    spawned: () => h.log().filter(line => line === 'spawn').length,
    storageFailures: () => emitted.filter(event => event.kind === 'storage-failure').length,
  };
  h.reaches = (id, state) => until(async () => (await h.turn(id)) === state);
  return h;
}

test('two tasks started at the same moment: one agent runs, the other task is untouched and names the blocker', async t => {
  const h = await rig(t, 'codex', ['hang']);
  const results = await Promise.all([h.start('a'), h.start('b')]);
  assert.deepEqual(results.map(result => result.ok), [true, false]);
  assert.equal(results[1].error, 'ACP_EXECUTION_ALREADY_ACTIVE');
  assert.equal(results[1].binding.scope.taskId, 'a');
  assert.equal(results[1].turnId, results[0].binding.turn.id);
  assert.equal(h.tasks[1].status, 'open');
  assert.equal(h.spawned(), 1);
});

test('resuming while another task works is refused before a process starts, and works later', async t => {
  const h = await rig(t, 'codex', ['exit']);
  const { binding: first } = await h.start('a');
  await until(async () => (await h.session(first.id)).state === 'interrupted');
  h.plan(['hang']);
  const { binding: second } = await h.start('b');
  const spawned = h.spawned();

  const refused = await h.resume(first.id);
  assert.equal(refused.error, 'ACP_EXECUTION_ALREADY_ACTIVE');
  assert.equal(refused.bindingId, second.id);
  assert.equal(h.spawned(), spawned);
  assert.equal((await h.session(first.id)).state, 'interrupted');
  await h.reaches(second.id, 'active');

  await h.runner.close(second.id);
  assert.equal((await h.resume(first.id)).ok, true);
});

test('resuming the same session twice at once starts one agent', async t => {
  const h = await rig(t, 'codex', ['exit']);
  const { binding } = await h.start('a');
  await until(async () => (await h.session(binding.id)).state === 'interrupted');
  h.plan(['hang']);
  const results = await Promise.all([h.resume(binding.id), h.resume(binding.id)]);
  assert.deepEqual(results.map(result => result.ok).sort(), [false, true]);
  assert.equal(h.spawned(), 2);
});

for (const protocol of ['codex', 'acp']) {
  test(`${protocol}: a turn after a stopped one keeps its own outcome`, async t => {
    const h = await rig(t, protocol, ['hang', 'complete']);
    const { binding } = await h.start('a');
    await h.reaches(binding.id, 'active');
    assert.equal((await h.runner.invoke(binding.id, 'cancel')).ok, true);
    await h.reaches(binding.id, 'interrupted');
    assert.equal((await h.runner.continueTask(binding.id)).ok, true);
    await h.reaches(binding.id, 'completed');
  });

  test(`${protocol}: a refused follow-up turn ends as failed and frees capacity`, async t => {
    const h = await rig(t, protocol, ['complete', 'refuse']);
    const { binding } = await h.start('a');
    await h.reaches(binding.id, 'completed');
    const refused = await h.runner.continueTask(binding.id);
    assert.equal(refused.ok, false);
    assert.match(refused.message, /usage limit/);
    assert.equal(await h.turn(binding.id), 'failed');
    assert.equal((await h.session(binding.id)).state, 'ready');
    assert.equal((await h.start('b')).ok, true);
  });

  for (const step of ['exit', 'exit-late']) test(`${protocol}: an agent that dies (${step}) is a lost connection, not a storage failure`, async t => {
    const h = await rig(t, protocol, [step]);
    await h.start('a');
    const lost = await until(async () => (await h.sessions()).find(session => session.state === 'interrupted'));
    assert.equal(lost.turn.state, 'interrupted');
    const lastUpdate = await until(() => h.emitted.filter(event => event.kind === 'binding').at(-1)?.binding.state === 'interrupted');
    assert.ok(lastUpdate, 'windows are told that the session was lost');
    h.plan(['hang']);
    assert.equal(h.storageFailures(), 0);
    assert.equal((await h.resume(lost.id)).ok, true);
  });
}

test('the timer of a stopped ACP turn does not end the turn that follows it', async t => {
  const h = await rig(t, 'acp', ['hang', 'hang']);
  const { binding } = await h.start('a');
  await h.runner.invoke(binding.id, 'cancel');
  await h.reaches(binding.id, 'interrupted');
  await h.runner.continueTask(binding.id);
  await wait(3_300);
  assert.equal(await h.turn(binding.id), 'active');
  assert.equal((await h.start('b')).error, 'ACP_EXECUTION_ALREADY_ACTIVE');
});

test('a late end of a stopped Codex turn does not end the next turn, which can still be stopped', async t => {
  const h = await rig(t, 'codex', ['hang', 'hang'], 200);
  const { binding } = await h.start('a');
  await h.reaches(binding.id, 'active');
  await h.runner.invoke(binding.id, 'cancel');
  assert.equal((await h.runner.continueTask(binding.id)).ok, true);
  await wait(400);
  assert.equal(await h.turn(binding.id), 'active');
  assert.equal((await h.runner.invoke(binding.id, 'cancel')).ok, true);
  assert.deepEqual(h.log().filter(line => line.startsWith('stop')), ['stop t1', 'stop t2']);
});

for (const [step, outcome] of [['say-complete', 'completed'], ['say-fail', 'failed'], ['say-exit', 'interrupted'], ['say', 'interrupted']]) {
  test(`the last message is kept after a run that is ${outcome} (${step}), and after closing`, async t => {
    const h = await rig(t, 'codex', [step]);
    const { binding } = await h.start('a');
    if (step === 'say') {
      await until(() => h.emitted.some(event => event.kind === 'event' && event.event.messagePreview?.endsWith('1234')));
      await h.runner.invoke(binding.id, 'cancel');
    }
    await h.reaches(binding.id, outcome);
    const kept = async () => { const { latestSummary, latestSummaryIsMessage } = await h.session(binding.id); return [latestSummary, latestSummaryIsMessage]; };
    assert.deepEqual(await kept(), ['Fixed it. Key [removed]', true]);
    await h.runner.close(binding.id);
    assert.deepEqual(await kept(), ['Fixed it. Key [removed]', true]);
  });
}

test('a new run does not show the message of the run before it', async t => {
  const h = await rig(t, 'codex', ['say-complete', 'complete']);
  const { binding } = await h.start('a');
  await h.reaches(binding.id, 'completed');
  await h.runner.continueTask(binding.id);
  await h.reaches(binding.id, 'completed');
  const session = await h.session(binding.id);
  assert.equal(session.latestSummaryIsMessage, false);
  assert.match(session.latestSummary, /left no message/);
});

test('a Codex command counts as one tool, and the command itself is not kept', async t => {
  const h = await rig(t, 'codex', ['command']);
  const { binding } = await h.start('a');
  await h.reaches(binding.id, 'completed');
  const tools = h.emitted.filter(event => event.kind === 'event' && event.event.type === 'tool-state');
  assert.deepEqual(tools.map(event => event.event.toolName), ['command']);
  assert.match((await h.session(binding.id)).latestSummary, /1 tool observations/);
  // The live terminal shows it; nothing that is stored or announced may carry it.
  assert.doesNotMatch(JSON.stringify(h.emitted.filter(event => event.kind !== 'terminal')), /secret command/);
});

for (const [step, outcome] of [['ask-complete', 'completed'], ['ask-fail', 'failed']]) {
  test(`a turn that ends with a request open is ${outcome}, and the request is gone`, async t => {
    const h = await rig(t, 'codex', [step]);
    const { binding } = await h.start('a');
    await until(() => h.runner.listRequests(binding.id).length);
    await h.reaches(binding.id, outcome);
    assert.equal(h.runner.listRequests(binding.id).length, 0);
    assert.equal((await h.runner.respond(binding.id, 77, { decision: 'accept' })).error, 'ACP_REQUEST_NOT_FOUND');
    assert.equal((await h.start('b')).ok, true);
  });
}

test('starting an ACP agent returns while its turn is still running', async t => {
  const h = await rig(t, 'acp', ['hang']);
  const started = await h.start('a');
  assert.equal(started.ok, true);
  assert.equal(started.binding.turn.state, 'active');
});

test('an ACP turn refused after it was accepted ends as failed', async t => {
  const h = await rig(t, 'acp', ['refuse-late']);
  const { binding } = await h.start('a');
  await h.reaches(binding.id, 'failed');
  assert.equal(h.storageFailures(), 0);
  assert.equal((await h.start('b')).ok, true);
});

test('a second prompt during a running turn is not sent', async t => {
  const h = await rig(t, 'codex', ['hang']);
  const { binding } = await h.start('a');
  assert.equal((await h.runner.invoke(binding.id, 'prompt', 'again')).error, 'ACP_SESSION_BUSY');
  assert.equal(h.log().filter(line => line.startsWith('prompt')).length, 1);
  assert.ok(IN_FLIGHT.includes(await h.turn(binding.id)));
});
