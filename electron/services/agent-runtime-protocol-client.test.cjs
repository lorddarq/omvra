const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { PassThrough } = require('node:stream');
const {
  MAX_PENDING_REQUESTS,
  JsonLineTransport,
  createNativeRuntimeClient,
} = require('./agent-runtime-protocol-client.cjs');

function createChild(onMessage) {
  const child = new EventEmitter();
  child.stdout = new PassThrough();
  child.stderr = new PassThrough();
  child.stdin = {
    write(value) {
      onMessage(JSON.parse(value), child);
      return true;
    },
  };
  child.killed = false;
  child.kill = () => { child.killed = true; };
  return child;
}

function respond(child, id, result) {
  queueMicrotask(() => child.stdout.write(`${JSON.stringify({ id, result })}\n`));
}

test('generic ACP client negotiates exact capabilities and completes a bounded session lifecycle', async () => {
  const messages = [];
  const child = createChild((message, currentChild) => {
    messages.push(message);
    if (message.method === 'initialize') respond(currentChild, message.id, {
      protocolVersion: 1,
      agentInfo: { name: 'fixture-acp', version: '1.2.3' },
      authMethods: [],
      agentCapabilities: {
        loadSession: false,
        mcpCapabilities: { http: true },
        models: [{ id: 'acp-model', isDefault: true }],
        sessionCapabilities: { resume: {}, close: {} },
      },
    });
    if (message.method === 'session/new') respond(currentChild, message.id, { sessionId: 'session-1' });
    if (message.method === 'session/prompt') respond(currentChild, message.id, { stopReason: 'end_turn' });
    if (message.method === 'session/close') respond(currentChild, message.id, {});
  });
  const client = createNativeRuntimeClient({
    integrationMode: 'acp-local-stdio', executablePath: '/usr/bin/fixture', fixedArgs: ['acp'],
  }, { workspacePath: '/tmp/workspace', spawnProcess: (command, args, options) => {
    assert.equal(command, '/usr/bin/fixture');
    assert.deepEqual(args, ['acp']);
    assert.equal(options.shell, false);
    assert.equal(typeof options.env.PATH, 'string');
    return child;
  }, timeoutMs: 100 });

  const observation = await client.initialize();
  assert.equal(messages[0].jsonrpc, '2.0');
  assert.equal(observation.capabilities.resume, true);
  assert.equal(observation.capabilities.load, false);
  assert.equal(observation.capabilities.mcpHttp, true);
  const session = await client.startSession({ model: 'acp-model' });
  assert.equal(session.sessionId, 'session-1');
  const newSession = messages.find(message => message.method === 'session/new');
  assert.equal(newSession.params.model, 'acp-model');
  assert.equal('mcpServers' in newSession.params, false);
  assert.deepEqual(await client.prompt(session.sessionId, 'Do bounded work'), { stopReason: 'end_turn' });
  assert.deepEqual(client.cancel(session.sessionId), { acknowledged: false });
  await client.closeSession(session.sessionId);
  assert.deepEqual(messages.map(message => message.method), ['initialize', 'session/new', 'session/prompt', 'session/cancel', 'session/close']);
  client.close();
});

test('native ACP blocks a saved preference that is no longer advertised', async () => {
  const child = createChild((message, currentChild) => {
    if (message.method === 'initialize') respond(currentChild, message.id, { protocolVersion: 1, agentCapabilities: { models: [{ id: 'available' }] } });
  });
  const client = createNativeRuntimeClient({ integrationMode: 'acp-local-stdio', executablePath: '/usr/bin/fixture', modelPreference: 'missing' }, {
    workspacePath: '/tmp/workspace', spawnProcess: () => child, timeoutMs: 100,
  });
  await client.initialize();
  await assert.rejects(() => client.startSession(), error => error.code === 'ACP_MODEL_UNAVAILABLE');
  client.close();
});

test('generic ACP refuses unadvertised resume and close rather than emulating them', async () => {
  const child = createChild((message, currentChild) => {
    if (message.method === 'initialize') respond(currentChild, message.id, { protocolVersion: 1, authMethods: [], agentCapabilities: {} });
  });
  const client = createNativeRuntimeClient({ integrationMode: 'acp-local-stdio', executablePath: '/usr/bin/fixture' }, {
    workspacePath: '/tmp/workspace', spawnProcess: () => child, timeoutMs: 100,
  });
  await client.initialize();
  await assert.rejects(() => client.resumeSession('session-1'), error => error.code === 'ACP_SESSION_RESUME_UNSUPPORTED');
  await assert.rejects(() => client.closeSession('session-1'), error => error.code === 'ACP_CAPABILITY_UNSUPPORTED');
  client.close();
});

test('runtime profiles reject directory paths before spawning', () => {
  assert.throws(() => createNativeRuntimeClient({
    integrationMode: 'codex-app-server-stdio', executablePath: '/tmp',
  }, { workspacePath: '/tmp/workspace', spawnProcess: () => { throw new Error('must not spawn'); } }), error => {
    assert.equal(error.code, 'ACP_RUNTIME_UNAVAILABLE');
    assert.match(error.message, /Choose the app’s command, not a folder/);
    return true;
  });
});

test('Codex client uses native thread and turn methods for start, resume, steer, and cancellation', async () => {
  const methods = [];
  const requests = [];
  const child = createChild((message, currentChild) => {
    methods.push(message.method);
    requests.push(message);
    if (message.method === 'initialize') respond(currentChild, message.id, { userAgent: 'codex-cli/1.0' });
    if (message.method === 'account/read') respond(currentChild, message.id, { account: { type: 'chatgpt' }, requiresOpenaiAuth: true });
    if (message.method === 'model/list') respond(currentChild, message.id, { data: [{ id: 'gpt', isDefault: true }] });
    if (message.method === 'thread/start' || message.method === 'thread/resume') {
      currentChild.stdout.write(`${JSON.stringify({ method: 'mcpServer/startupStatus/updated', params: { threadId: 'thread-1', name: 'omvra', status: 'starting' } })}\n`);
      currentChild.stdout.write(`${JSON.stringify({ method: 'mcpServer/startupStatus/updated', params: { threadId: 'thread-1', name: 'omvra', status: 'ready' } })}\n`);
      respond(currentChild, message.id, { thread: { id: 'thread-1' } });
    }
    if (message.method === 'turn/start') setTimeout(() => {
      currentChild.stdout.write(`${JSON.stringify({ method: 'turn/started', params: { threadId: 'thread-1', turn: { id: 'turn-1', status: 'inProgress' } } })}\n`);
      respond(currentChild, message.id, { turn: { id: 'turn-1', status: 'inProgress' } });
    }, 150);
    if (message.method === 'turn/steer') respond(currentChild, message.id, { turnId: 'turn-1' });
    if (message.method === 'turn/interrupt') respond(currentChild, message.id, {});
  });
  const client = createNativeRuntimeClient({
    integrationMode: 'codex-app-server-stdio', executablePath: '/usr/bin/codex', fixedArgs: ['-c', 'model="gpt"'], approvalPolicy: 'never',
  }, { workspacePath: '/tmp/workspace', spawnProcess: (_command, args) => {
    assert.deepEqual(args, [
      '-c', 'model="gpt"',
      'app-server', '--stdio',
    ]);
    return child;
  }, timeoutMs: 100 });

  const observation = await client.initialize();
  assert.equal('jsonrpc' in requests[0], false);
  assert.deepEqual(requests[0].params.capabilities, {
    experimentalApi: true,
    mcpServerOpenaiFormElicitation: true,
    requiredHumanApproval: true,
  });
  assert.equal(observation.authentication, 'authenticated');
  assert.equal(observation.models[0].id, 'gpt');
  assert.equal(observation.capabilities.close, false);
  const scopedMcpConfig = { config: { mcp_servers: { omvra: { url: 'http://127.0.0.1:3456/mcp', enabled: true } } } };
  const session = await client.startSession({ model: 'gpt', cwd: '/tmp/untrusted', ...scopedMcpConfig });
  await client.resumeSession(session.sessionId, { threadId: 'untrusted', ...scopedMcpConfig });
  await client.prompt(session.sessionId, 'Start');
  await client.steer(session.sessionId, 'Focus on tests');
  await client.cancel(session.sessionId);
  assert.throws(() => client.closeSession(session.sessionId), error => error.code === 'ACP_CAPABILITY_UNSUPPORTED');
  assert.equal(requests.find(message => message.method === 'thread/start').params.cwd, '/tmp/workspace');
  assert.equal(requests.find(message => message.method === 'thread/start').params.approvalPolicy, 'never');
  assert.equal(requests.find(message => message.method === 'thread/start').params.model, 'gpt');
  assert.equal('config' in requests.find(message => message.method === 'thread/start').params, false);
  assert.equal('mcpServers' in requests.find(message => message.method === 'thread/start').params, false);
  assert.equal(requests.find(message => message.method === 'thread/resume').params.threadId, 'thread-1');
  assert.equal(requests.find(message => message.method === 'thread/resume').params.approvalPolicy, 'never');
  assert.equal(requests.find(message => message.method === 'turn/start').params.approvalPolicy, 'never');
  assert.deepEqual(methods, ['initialize', 'initialized', 'account/read', 'model/list', 'thread/start', 'thread/resume', 'turn/start', 'turn/steer', 'turn/interrupt']);
  client.close();
});

test('Codex client inherits provider MCP configuration without gating thread creation', async () => {
  const requests = [];
  const child = createChild((message, currentChild) => {
    requests.push(message);
    if (message.method === 'initialize') respond(currentChild, message.id, { userAgent: 'codex-cli/1.0' });
    if (message.method === 'account/read') respond(currentChild, message.id, { account: { type: 'chatgpt' }, requiresOpenaiAuth: true });
    if (message.method === 'model/list') respond(currentChild, message.id, { data: [] });
    if (message.method === 'thread/start') {
      currentChild.stdout.write(`${JSON.stringify({ method: 'mcpServer/startupStatus/updated', params: { threadId: 'thread-failed', name: 'omvra', status: 'failed', error: 'connection refused' } })}\n`);
      respond(currentChild, message.id, { thread: { id: 'thread-failed' } });
    }
  });
  const client = createNativeRuntimeClient({
    integrationMode: 'codex-app-server-stdio', executablePath: '/usr/bin/codex', fixedArgs: [], approvalPolicy: 'never',
  }, { workspacePath: '/tmp/workspace', spawnProcess: () => child, timeoutMs: 100 });

  await client.initialize();
  const session = await client.startSession({ config: { mcp_servers: { omvra: { url: 'http://127.0.0.1:3456/mcp', enabled: true } } } });
  assert.equal(session.sessionId, 'thread-failed');
  const start = requests.find(message => message.method === 'thread/start');
  assert.equal('config' in start.params, false);
  assert.equal('mcpServers' in start.params, false);
  client.close();
});

test('Claude client launches the exact native stream-json contract and writes raw user messages', async () => {
  const launches = [];
  const messages = [];
  const profile = { integrationMode: 'claude-stream-json-stdio', executablePath: '/usr/bin/claude', fixedArgs: ['--setting-sources', 'user'] };
  const client = createNativeRuntimeClient(profile, {
    workspacePath: '/tmp/workspace',
    spawnProcess: (command, args, options) => {
      launches.push({ command, args, options });
      return createChild(message => messages.push(message));
    },
  });
  const observation = await client.initialize();
  assert.equal(observation.authentication, 'unknown');
  await client.startSession({ sessionId: '00000000-0000-4000-8000-000000000001', mcpConfigPath: '/tmp/omvra-mcp.json' });
  await client.prompt('00000000-0000-4000-8000-000000000001', 'Continue');
  assert.equal(launches[0].command, '/usr/bin/claude');
  assert.equal(launches[0].options.shell, false);
  assert.deepEqual(launches[0].args, [
    '--setting-sources', 'user', '-p', '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose',
    '--session-id', '00000000-0000-4000-8000-000000000001',
  ]);
  assert.deepEqual(messages[0], { type: 'user', message: { role: 'user', content: [{ type: 'text', text: 'Continue' }] } });
  await client.closeSession();
});

test('Claude accepts lifecycle subscriptions before the stdio session is started', async () => {
  const client = createNativeRuntimeClient({ integrationMode: 'claude-stream-json-stdio', executablePath: '/usr/bin/claude' }, {
    workspacePath: '/tmp/workspace', spawnProcess: () => createChild(() => {}),
  });
  const lifecycle = [];
  client.onLifecycle(event => lifecycle.push(event));
  client.onNotification(() => {});
  const session = await client.startSession({ sessionId: '00000000-0000-4000-8000-000000000001' });
  assert.equal(session.sessionId, '00000000-0000-4000-8000-000000000001');
  client.close();
});

test('Claude passes a per-profile model preference through native stream-json startup', async () => {
  const launches = [];
  const client = createNativeRuntimeClient({ integrationMode: 'claude-stream-json-stdio', executablePath: '/usr/bin/claude', modelPreference: 'claude-sonnet' }, {
    workspacePath: '/tmp/workspace', spawnProcess: (command, args, options) => {
      launches.push({ command, args, options });
      return createChild(() => {});
    },
  });
  await client.initialize();
  await client.startSession({ sessionId: '00000000-0000-4000-8000-000000000001' });
  assert.equal(launches[0].args.at(-2), '--model');
  assert.equal(launches[0].args.at(-1), 'claude-sonnet');
  client.close();
});

test('Claude passes its configured permission mode through native stream-json startup', async () => {
  const launches = [];
  const client = createNativeRuntimeClient({ integrationMode: 'claude-stream-json-stdio', executablePath: '/usr/bin/claude', permissionMode: 'dontAsk' }, {
    workspacePath: '/tmp/workspace', spawnProcess: (command, args, options) => {
      launches.push({ command, args, options });
      return createChild(() => {});
    },
  });
  await client.startSession({ sessionId: '00000000-0000-4000-8000-000000000001' });
  const modeIndex = launches[0].args.indexOf('--permission-mode');
  assert.equal(launches[0].args[modeIndex + 1], 'dontAsk');
  client.close();
});

test('Claude stream-json events become runner-compatible turn notifications', async () => {
  const notifications = [];
  const child = createChild((message, currentChild) => {
    if (message.type === 'user') {
      currentChild.stdout.write(`${JSON.stringify({ type: 'system', subtype: 'init' })}\n`);
      currentChild.stdout.write(`${JSON.stringify({ type: 'assistant', message: { content: [{ type: 'text', text: 'Working' }] } })}\n`);
      currentChild.stdout.write(`${JSON.stringify({ type: 'result', subtype: 'success', is_error: false, result: 'Done' })}\n`);
    }
  });
  const client = createNativeRuntimeClient({ integrationMode: 'claude-stream-json-stdio', executablePath: '/usr/bin/claude' }, {
    workspacePath: '/tmp/workspace', spawnProcess: () => child,
  });
  client.onNotification(message => notifications.push(message));
  const session = await client.startSession({ sessionId: '00000000-0000-4000-8000-000000000001' });
  await client.prompt(session.sessionId, 'Start');
  assert.deepEqual(notifications.map(message => message.method), ['turn/started', 'item/agentMessage/delta', 'turn/completed']);
  assert.equal(notifications[1].params.delta, 'Working');
  assert.equal(notifications[2].params.status, 'completed');
  client.close();
});

test('Claude running totals become what each turn added, reported before the turn ends', async () => {
  const totals = [
    { sonnet: { inputTokens: 10, cacheReadInputTokens: 80, cacheCreationInputTokens: 10, outputTokens: 20 } },
    { sonnet: { inputTokens: 20, cacheReadInputTokens: 160, cacheCreationInputTokens: 20, outputTokens: 40 }, haiku: { inputTokens: 5, outputTokens: 5 } },
    undefined,
  ];
  const child = createChild((message, currentChild) => {
    if (message.type === 'user') currentChild.stdout.write(`${JSON.stringify({ type: 'result', subtype: 'success', modelUsage: totals.shift() })}\n`);
  });
  const client = createNativeRuntimeClient({ integrationMode: 'claude-stream-json-stdio', executablePath: '/usr/bin/claude' }, { workspacePath: '/tmp/workspace', spawnProcess: () => child });
  const notifications = [];
  client.onNotification(message => notifications.push(message));
  const { sessionId } = await client.startSession();
  for (let turn = 0; turn < 3; turn += 1) await client.prompt(sessionId, 'Go');
  assert.deepEqual(notifications.map(message => message.method), ['turn/usage', 'turn/completed', 'turn/usage', 'turn/completed', 'turn/completed']);
  assert.deepEqual(notifications.filter(message => message.method === 'turn/usage').map(message => message.params.usage), [
    { aggregation: 'delta', inputTokens: 100, outputTokens: 20, totalTokens: 120 },
    { aggregation: 'delta', inputTokens: 105, outputTokens: 25, totalTokens: 130 },
  ]);
  client.close();
});

test('Codex thread totals count only this session, also after resuming an older thread', async () => {
  const child = createChild((message, currentChild) => { if (message.id !== undefined) respond(currentChild, message.id, message.method === 'turn/start' ? { turn: { id: 'turn-9' } } : { thread: { id: 'old' } }); });
  const client = createNativeRuntimeClient({ integrationMode: 'codex-app-server-stdio', executablePath: '/usr/bin/codex' }, { workspacePath: '/tmp/workspace', spawnProcess: () => child });
  const usage = [];
  client.onNotification(message => { if (message.method === 'thread/tokenUsage/updated') usage.push(message.params.usage); });
  const report = (threadId, total, last) => child.stdout.write(`${JSON.stringify({ method: 'thread/tokenUsage/updated', params: { threadId, turnId: 'turn-9', tokenUsage: { total: { inputTokens: total, outputTokens: 10, totalTokens: total + 10 }, last: { inputTokens: last, outputTokens: 0, totalTokens: last } } } })}\n`);
  await client.resumeSession('old');
  report('old', 5000, 200);
  await client.prompt('old', 'Go');
  report('old', 5300, 300);
  report('old', 5300, 300);
  report('old', 5400, 100);
  assert.deepEqual(usage.map(item => item.totalTokens), [300, 100]);
  assert.ok(usage.every(item => item.aggregation === 'delta'));
  client.close();
});

test('Claude receives the Omvra MCP endpoint through native mcp-config', async () => {
  const launches = [];
  const client = createNativeRuntimeClient({ integrationMode: 'claude-stream-json-stdio', executablePath: '/usr/bin/claude' }, {
    workspacePath: '/tmp/workspace', mcpEndpoint: 'http://127.0.0.1:3456/mcp',
    spawnProcess: (command, args, options) => { launches.push({ command, args, options }); return createChild(() => {}); },
  });
  await client.startSession({ sessionId: '00000000-0000-4000-8000-000000000001' });
  const configIndex = launches[0].args.indexOf('--mcp-config');
  assert.ok(configIndex >= 0);
  assert.deepEqual(JSON.parse(launches[0].args[configIndex + 1]), { mcpServers: { omvra: { type: 'http', url: 'http://127.0.0.1:3456/mcp' } } });
  client.close();
});

test('Claude receives scoped MCP authorization headers when provided', async () => {
  const launches = [];
  const client = createNativeRuntimeClient({ integrationMode: 'claude-stream-json-stdio', executablePath: '/usr/bin/claude' }, {
    workspacePath: '/tmp/workspace', mcpEndpoint: 'http://127.0.0.1:3456/mcp',
    mcpHeaders: { Authorization: 'Bearer scoped-token' },
    spawnProcess: (command, args, options) => { launches.push({ command, args, options }); return createChild(() => {}); },
  });
  await client.startSession({ sessionId: '00000000-0000-4000-8000-000000000001' });
  const configIndex = launches[0].args.indexOf('--mcp-config');
  assert.deepEqual(JSON.parse(launches[0].args[configIndex + 1]), {
    mcpServers: { omvra: { type: 'http', url: 'http://127.0.0.1:3456/mcp', headers: { Authorization: 'Bearer scoped-token' } } },
  });
  client.close();
});

test('Claude recovery replaces the persisted provider session instead of resuming stale history', async () => {
  const launches = [];
  const client = createNativeRuntimeClient({ integrationMode: 'claude-stream-json-stdio', executablePath: '/usr/bin/claude' }, {
    workspacePath: '/tmp/workspace', spawnProcess: (command, args, options) => {
      launches.push({ command, args, options });
      return createChild(() => {});
    },
  });
  const recovered = await client.resumeSession('00000000-0000-4000-8000-000000000001');
  assert.match(recovered.sessionId, /^[0-9a-f-]{36}$/i);
  assert.equal(launches[0].args.includes('--resume'), false);
  assert.equal(launches[0].args.includes('--session-id'), true);
  client.close();
});

test('transport rejects malformed runtime messages and bounds pending requests', async () => {
  const child = createChild(() => {});
  const transport = new JsonLineTransport('/usr/bin/fixture', [], {
    workspacePath: '/tmp/workspace', spawnProcess: () => child, timeoutMs: 1_000,
  });
  const malformed = transport.request('initialize').catch(error => error);
  child.stdout.write('{not-json}\n');
  assert.equal((await malformed).code, 'ACP_PROTOCOL_INCOMPATIBLE');

  const queueChild = createChild(() => {});
  const queue = new JsonLineTransport('/usr/bin/fixture', [], {
    workspacePath: '/tmp/workspace', spawnProcess: () => queueChild, timeoutMs: 1_000,
  });
  const pending = Array.from({ length: MAX_PENDING_REQUESTS }, () => queue.request('pending').catch(error => error));
  await assert.rejects(() => queue.request('overflow'), error => error.code === 'ACP_QUEUE_FULL');
  queue.close();
  await Promise.all(pending);
});

test('transport close kills the child and detaches stream and lifecycle listeners exactly once', () => {
  const child = createChild(() => {});
  const transport = new JsonLineTransport('/usr/bin/fixture', [], {
    workspacePath: '/tmp/workspace', spawnProcess: () => child, timeoutMs: 100,
  });
  let lifecycleCalls = 0;
  transport.onLifecycle(() => { lifecycleCalls += 1; });
  transport.onNotification(() => {});

  assert.equal(child.stdout.listenerCount('data'), 1);
  assert.equal(child.stderr.listenerCount('data'), 1);
  assert.equal(child.listenerCount('error'), 1);
  assert.equal(child.listenerCount('exit'), 1);
  transport.close();
  transport.close();

  assert.equal(child.killed, true);
  assert.equal(child.stdout.listenerCount('data'), 0);
  assert.equal(child.stderr.listenerCount('data'), 0);
  assert.equal(child.listenerCount('error'), 0);
  assert.equal(child.listenerCount('exit'), 0);
  assert.equal(transport.listeners.size, 0);
  assert.equal(transport.lifecycleListeners.size, 0);
  assert.equal(lifecycleCalls, 0, 'explicit close is not reported as an unexpected connection loss');
});

test('transport reports an idle provider exit even with no pending request', async () => {
  const child = createChild(() => {});
  const lifecycle = [];
  const transport = new JsonLineTransport('/usr/bin/fixture', [], {
    workspacePath: '/tmp/workspace', spawnProcess: () => child, timeoutMs: 100,
  });
  transport.onLifecycle(event => lifecycle.push(event));
  child.emit('exit', 23);
  assert.equal(transport.closed, true);
  assert.deepEqual(lifecycle, [{ state: 'lost', code: 'ACP_SESSION_INTERRUPTED', kind: 'exit', processCode: 23 }]);
});

test('runtime process exit rejects active requests instead of leaving a falsely active client', async () => {
  const child = createChild(() => {});
  const logs = [];
  const transport = new JsonLineTransport('/usr/bin/fixture', [], {
    workspacePath: '/tmp/workspace', spawnProcess: () => child, timeoutMs: 1_000,
    logger: { info: (message, details) => logs.push({ message, details }), debug: () => {}, error: (message, details) => logs.push({ message, details }) },
  });
  const pending = transport.request('session/prompt').catch(error => error);
  child.emit('exit', 9);
  assert.equal((await pending).code, 'ACP_SESSION_INTERRUPTED');
  assert.equal(logs.some(entry => entry.message === '[agent-runtime:transport] process.exited' && entry.details.code === 9), true);
});

test('request timeout marks the provider connection lost instead of leaving it apparently alive', async () => {
  const child = createChild(() => {});
  const lifecycle = [];
  const transport = new JsonLineTransport('/usr/bin/fixture', [], {
    workspacePath: '/tmp/workspace', spawnProcess: () => child, timeoutMs: 5,
  });
  transport.onLifecycle(event => lifecycle.push(event));
  const result = await transport.request('session/prompt').catch(error => error);
  assert.equal(result.code, 'ACP_RUNTIME_UNAVAILABLE');
  assert.equal(transport.closed, true);
  assert.deepEqual(lifecycle, [{ state: 'lost', code: 'ACP_RUNTIME_UNAVAILABLE', kind: 'timeout' }]);
});

test('bidirectional request IDs cannot resolve an unrelated client request', async () => {
  const outgoing = [];
  const child = createChild(message => outgoing.push(message));
  const transport = new JsonLineTransport('/usr/bin/fixture', [], {
    workspacePath: '/tmp/workspace', spawnProcess: () => child, timeoutMs: 100, jsonRpc: true,
  });
  const serverRequests = [];
  transport.onNotification(message => {
    serverRequests.push(message);
    transport.respond(message.id, { outcome: 'cancelled' });
  });
  const pending = transport.request('initialize');
  child.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', id: 0, method: 'session/request_permission', params: {} })}\n`);
  respond(child, 0, { protocolVersion: 1 });
  assert.deepEqual(await pending, { protocolVersion: 1 });
  assert.equal(serverRequests[0].method, 'session/request_permission');
  assert.deepEqual(outgoing[1], { jsonrpc: '2.0', id: 0, result: { outcome: 'cancelled' } });
  transport.close();
});

test('transport diagnostics exclude provider RPC errors, stderr and spawn error bodies', async () => {
  const marker = 'PRIVATE_PROVIDER_ERROR_DO_NOT_LOG';
  const logs = [];
  const logger = Object.fromEntries(['debug','info','warn','error'].map(level => [level, (...args) => logs.push(args)]));
  const child = createChild((message, current) => queueMicrotask(() => current.stdout.write(`${JSON.stringify({ id: message.id, error: { message: marker } })}\n`)));
  const transport = new JsonLineTransport('/usr/bin/fixture', [], { workspacePath: '/tmp', spawnProcess: () => child, logger });
  await assert.rejects(transport.request('initialize', {}));
  child.stderr.write(marker);
  child.emit('exit', 1);
  const second = createChild(() => {});
  const other = new JsonLineTransport('/usr/bin/fixture', [], { workspacePath: '/tmp', spawnProcess: () => second, logger });
  second.emit('error', new Error(marker));
  assert.equal(JSON.stringify(logs).includes(marker), false);
  assert.ok(logs.some(([name]) => name.endsWith('request.failed')));
  assert.ok(logs.some(([name]) => name.endsWith('process.exited')));
  assert.ok(logs.some(([name]) => name.endsWith('process.error')));
  transport.close(); other.close();
});

test('ACP progress is scoped to an active prompt and cancellation/unknown stop reasons never report success',async()=>{
  for(const stopReason of ['cancelled','max_tokens','future_stop_reason']) {
    let promptId;const observed=[];
    const child=createChild((m,c)=>{
      if(m.method==='initialize')respond(c,m.id,{protocolVersion:1,agentCapabilities:{}});
      if(m.method==='session/new')respond(c,m.id,{sessionId:'session-1'});
      if(m.method==='session/prompt')promptId=m.id;
    });
    const client=createNativeRuntimeClient({integrationMode:'acp-local-stdio',executablePath:'/usr/bin/fixture'},{workspacePath:'/tmp',spawnProcess:()=>child});
    try {
      client.onNotification(m=>observed.push(m));await client.initialize();await client.startSession();
      const update=()=>child.stdout.write(JSON.stringify({method:'session/update',params:{sessionId:'session-1',update:{sessionUpdate:'agent_message_chunk',content:{type:'text',text:'live'}}}})+'\n');
      update();assert.equal(observed.length,0,'history outside a prompt is not live output');
      const prompt=client.prompt('session-1','Work');update();respond(child,promptId,{stopReason});await prompt;update();
      assert.deepEqual(observed.map(m=>m.method),['turn/started','item/agentMessage/delta','turn/completed']);
      assert.equal(observed.at(-1).params.status,'interrupted');
    } finally {client.close();}
  }
});

test('Claude permission controls preserve input privately and send allow or deny replies', async () => {
  const sent = [], notifications = [];
  const child = createChild(message => sent.push(message));
  const client = createNativeRuntimeClient({integrationMode:'claude-stream-json-stdio',executablePath:'/usr/bin/claude'}, {workspacePath:'/tmp/workspace',spawnProcess:()=>child});
  client.onNotification(message => notifications.push(message));
  await client.startSession({sessionId:'00000000-0000-4000-8000-000000000001'});
  child.stdout.write(JSON.stringify({type:'control_request',request_id:'permission-1',request:{subtype:'can_use_tool',tool_name:'Read',input:{file_path:'/private/example'}}})+'\n');
  assert.equal(notifications[0].id,'permission-1');
  assert.equal(JSON.stringify(notifications).includes('/private/example'),false);
  client.respond('permission-1',{decision:'accept'});
  assert.deepEqual(sent.at(-1),{type:'control_response',response:{subtype:'success',request_id:'permission-1',response:{behavior:'allow',updatedInput:{file_path:'/private/example'}}}});
  assert.throws(()=>client.respond('permission-1',{decision:'accept'}));
  client.close();
});

test('a continued Claude session keeps the chosen model', async () => {
  const launches = [];
  const client = createNativeRuntimeClient({ integrationMode: 'claude-stream-json-stdio', executablePath: '/usr/bin/claude', modelPreference: 'sonnet' }, {
    workspacePath: '/tmp/workspace', spawnProcess: (_command, args) => { launches.push(args); return createChild(() => {}); },
  });
  await client.resumeSession('00000000-0000-4000-8000-000000000001', { model: 'opus' });
  assert.deepEqual(launches[0].slice(-2), ['--model', 'opus']);
  client.close();
});
