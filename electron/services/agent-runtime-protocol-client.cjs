const { spawn } = require('node:child_process');
const { randomUUID } = require('node:crypto');
const { createClaudeReader, readAcp, readCodex } = require('../domain/agent-terminal.cjs');
const path = require('node:path');
const fs = require('node:fs');
const { buildRuntimeEnvironment } = require('./agent-runtime-environment.cjs');

const ACP_PROTOCOL_VERSION = 1;
const DEFAULT_TIMEOUT_MS = 8_000;
const MAX_PENDING_REQUESTS = 32;
const MAX_LINE_BYTES = 1024 * 1024;
const MAX_INPUT_TEXT_BYTES = 256 * 1024;

function runtimeError(code, message) {
  const error = new Error(message);
  error.code = code;
  return error;
}

function validateWorkspacePath(value) {
  if (typeof value !== 'string' || !path.isAbsolute(value) || value.includes('\0')) {
    throw runtimeError('ACP_RUNTIME_UNAVAILABLE', 'workspacePath must be an absolute path.');
  }
  return value;
}

function validateSessionRef(value) {
  if (typeof value !== 'string' || !value.trim() || value.length > 512 || value.includes('\0')) {
    throw runtimeError('ACP_SESSION_NOT_FOUND', 'A valid runtime session reference is required.');
  }
  return value.trim();
}

function validateInputText(value) {
  if (typeof value !== 'string' || !value.trim() || Buffer.byteLength(value) > MAX_INPUT_TEXT_BYTES || value.includes('\0')) {
    throw runtimeError('ACP_PROTOCOL_INCOMPATIBLE', 'Runtime input text is invalid or too large.');
  }
  return value;
}

function validateMcpServers(value) {
  const servers = value;
  if (!Array.isArray(servers) || servers.length > 16 || Buffer.byteLength(JSON.stringify(servers)) > 64 * 1024) {
    throw runtimeError('ACP_MCP_GRANT_FAILED', 'Scoped MCP configuration is invalid or too large.');
  }
  return servers;
}

function validateProfileLaunch(profile) {
  if (typeof profile.executablePath !== 'string' || !path.isAbsolute(profile.executablePath) || profile.executablePath.includes('\0')) {
    throw runtimeError('ACP_RUNTIME_MISSING', 'Runtime executablePath must be absolute.');
  }
  try {
    if (fs.statSync(profile.executablePath).isDirectory()) {
      throw runtimeError('ACP_RUNTIME_UNAVAILABLE', 'Runtime executablePath must point to an executable file, not a directory. For the ChatGPT app, select /Applications/ChatGPT.app/Contents/Resources/codex.');
    }
  } catch (error) {
    if (error?.code === 'ACP_RUNTIME_UNAVAILABLE') throw error;
    if (error?.code !== 'ENOENT') throw runtimeError('ACP_RUNTIME_UNAVAILABLE', `Runtime executablePath could not be inspected: ${error.message}`);
  }
  if (profile.fixedArgs !== undefined && (!Array.isArray(profile.fixedArgs) || profile.fixedArgs.length > 64
    || profile.fixedArgs.some(argument => typeof argument !== 'string' || argument.length > 1024 || argument.includes('\0')))) {
    throw runtimeError('ACP_RUNTIME_UNAVAILABLE', 'Runtime fixedArgs are invalid.');
  }
}

class JsonLineTransport {
  constructor(command, args, options = {}) {
    this.timeoutMs = options.timeoutMs || DEFAULT_TIMEOUT_MS;
    this.pending = new Map();
    this.listeners = new Set();
    this.nextId = 0;
    this.buffer = '';
    this.stderr = '';
    this.closed = false;
    this.jsonRpc = options.jsonRpc === true;
    this.messageMapper = typeof options.messageMapper === 'function' ? options.messageMapper : null;
    this.logger = options.logger || null;
    this.lifecycleListeners = new Set();
    const spawnProcess = options.spawnProcess || spawn;
    this.logger?.info?.('[agent-runtime:transport] process.starting', { executable: path.basename(command), workspacePath: options.workspacePath });
    this.child = spawnProcess(command, args, {
      cwd: validateWorkspacePath(options.workspacePath),
      env: buildRuntimeEnvironment(options.env),
      shell: false,
      stdio: ['pipe', 'pipe', 'pipe'],
      windowsHide: true,
    });
    this.handleStdoutData = chunk => this.#receive(chunk);
    this.handleStderrData = chunk => { this.stderr = `${this.stderr}${chunk}`.slice(-2048); };
    this.handleChildError = error => {
      this.logger?.error?.('[agent-runtime:transport] process.error', { failed: true });
      this.#fail(runtimeError(error.code === 'ENOENT' ? 'ACP_RUNTIME_MISSING' : 'ACP_RUNTIME_UNAVAILABLE', error.message), { kind: 'error', processCode: error.code || null });
    };
    this.handleChildExit = code => {
      if (!this.closed) {
        const detail = this.stderr.trim();
        this.logger?.error?.('[agent-runtime:transport] process.exited', { code: code ?? null, hasStderr: Boolean(detail) });
        this.#fail(runtimeError('ACP_SESSION_INTERRUPTED', `Runtime exited unexpectedly (${code ?? 'unknown'}).${detail ? ` ${detail}` : ''}`), { kind: 'exit', processCode: code ?? null });
      }
    };
    this.child.stdout?.on('data', this.handleStdoutData);
    this.child.stderr?.on('data', this.handleStderrData);
    this.child.once('error', this.handleChildError);
    this.child.once('exit', this.handleChildExit);
  }

  onNotification(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  onLifecycle(listener) {
    this.lifecycleListeners.add(listener);
    return () => this.lifecycleListeners.delete(listener);
  }

  request(method, params = {}, timeoutMs = this.timeoutMs) {
    if (this.closed) return Promise.reject(runtimeError('ACP_SESSION_INTERRUPTED', 'Runtime connection is closed.'));
    if (this.pending.size >= MAX_PENDING_REQUESTS) {
      return Promise.reject(runtimeError('ACP_QUEUE_FULL', 'Runtime request queue is full.'));
    }
    const id = this.nextId++;
    this.logger?.debug?.('[agent-runtime:transport] request.started', { id, method, timeoutMs });
    return new Promise((resolve, reject) => {
      const timer = Number.isFinite(timeoutMs) && timeoutMs > 0
        ? setTimeout(() => {
          this.logger?.error?.('[agent-runtime:transport] request.timed-out', { id, method, timeoutMs });
          this.#fail(runtimeError('ACP_RUNTIME_UNAVAILABLE', `${method} timed out after ${timeoutMs} ms.`), { kind: 'timeout' });
        }, timeoutMs)
        : null;
      this.pending.set(id, { method, resolve, reject, timer });
      try {
        this.#write({ id, method, params });
      } catch (error) {
        if (timer) clearTimeout(timer);
        this.pending.delete(id);
        reject(runtimeError('ACP_SESSION_INTERRUPTED', error.message));
      }
    });
  }

  notify(method, params = {}) {
    if (this.closed) throw runtimeError('ACP_SESSION_INTERRUPTED', 'Runtime connection is closed.');
    this.#write({ method, params });
  }

  respond(id, result, error) {
    if ((!Number.isInteger(id) && typeof id !== 'string') || (typeof id === 'string' && !id)) {
      throw runtimeError('ACP_PROTOCOL_INCOMPATIBLE', 'Runtime request ID is invalid.');
    }
    this.send(error ? { id, error } : { id, result });
  }

  send(message) {
    if (this.closed) throw runtimeError('ACP_SESSION_INTERRUPTED', 'Runtime connection is closed.');
    this.#write(message);
  }

  close() {
    if (this.closed) return;
    this.closed = true;
    this.#detachListeners();
    if (this.child && !this.child.killed) this.child.kill();
    this.#rejectPending(runtimeError('ACP_SESSION_INTERRUPTED', 'Runtime connection closed.'));
    this.listeners.clear();
    this.lifecycleListeners.clear();
  }

  #write(message) {
    this.child.stdin.write(`${JSON.stringify(this.jsonRpc ? { jsonrpc: '2.0', ...message } : message)}\n`);
  }

  #receive(chunk) {
    this.buffer += chunk.toString();
    if (Buffer.byteLength(this.buffer) > MAX_LINE_BYTES) {
      this.#fail(runtimeError('ACP_PROTOCOL_INCOMPATIBLE', 'Runtime message exceeded the maximum size.'));
      return;
    }
    const lines = this.buffer.split(/\r?\n/);
    this.buffer = lines.pop() || '';
    for (const line of lines) {
      if (!line.trim()) continue;
      let message;
      try {
        message = JSON.parse(line);
      } catch {
        this.#fail(runtimeError('ACP_PROTOCOL_INCOMPATIBLE', 'Runtime emitted malformed JSON.'));
        return;
      }
      const mapped = this.messageMapper ? this.messageMapper(message) : message;
      const notifications = (Array.isArray(mapped) ? mapped : [mapped]).filter(item => typeof item?.method === 'string');
      if (notifications.length) {
        for (const notification of notifications) for (const listener of this.listeners) listener(notification);
      } else if (Object.prototype.hasOwnProperty.call(message, 'id') && this.pending.has(message.id)) {
        const pending = this.pending.get(message.id);
        this.pending.delete(message.id);
        clearTimeout(pending.timer);
        if (message.error) {
          this.logger?.error?.('[agent-runtime:transport] request.failed', { id: message.id, method: pending.method, failed: true });
          pending.reject(runtimeError('ACP_PROTOCOL_INCOMPATIBLE', message.error.message || 'Runtime request failed.'));
        } else {
          this.logger?.debug?.('[agent-runtime:transport] request.completed', { id: message.id, method: pending.method });
          pending.resolve(message.result);
        }
      }
    }
  }

  #rejectPending(error) {
    for (const pending of this.pending.values()) {
      clearTimeout(pending.timer);
      pending.reject(error);
    }
    this.pending.clear();
  }

  #fail(error, details = {}) {
    if (this.closed) return;
    this.closed = true;
    for (const listener of this.lifecycleListeners) listener({ state: 'lost', code: error.code || 'ACP_RUNTIME_UNAVAILABLE', ...details });
    this.#detachListeners();
    if (this.child && !this.child.killed) this.child.kill();
    this.#rejectPending(error);
    this.listeners.clear();
    this.lifecycleListeners.clear();
  }

  #detachListeners() {
    this.child?.stdout?.removeListener('data', this.handleStdoutData);
    this.child?.stderr?.removeListener('data', this.handleStderrData);
    this.child?.removeListener('error', this.handleChildError);
    this.child?.removeListener('exit', this.handleChildExit);
  }
}

function normalizeAcpCapabilities(value = {}) {
  const sessions = value.sessionCapabilities || {};
  return {
    prompt: true,
    cancel: true,
    load: value.loadSession === true,
    resume: sessions.resume != null,
    close: sessions.close != null,
    mcpHttp: value.mcpCapabilities?.http === true,
    mcpSse: value.mcpCapabilities?.sse === true,
    modelSelection: Array.isArray(value.models) || Array.isArray(value.modelCapabilities?.models),
    raw: value,
  };
}

function normalizeModels(value) {
  const models = Array.isArray(value) ? value : [];
  return models.map(model => ({
    id: model?.id || model?.model || model?.name,
    isDefault: model?.isDefault === true,
  })).filter(model => typeof model.id === 'string' && model.id.trim()).slice(0, 100);
}

function requestedModel(profile, requested) {
  const model = requested || profile.modelPreference;
  return typeof model === 'string' && model.trim() ? model.trim() : undefined;
}

function assertAdvertisedModel(model, models) {
  if (!model) return;
  if (!models.some(candidate => candidate.id === model)) {
    throw runtimeError('ACP_MODEL_UNAVAILABLE', `Preferred model "${model}" is not advertised by the selected runtime.`);
  }
}

// Lines for the live terminal. They take their own path, so nothing that stores events ever sees them.
class TerminalFeed {
  constructor() { this.listeners = new Set(); }
  listen(listener) { this.listeners.add(listener); return () => this.listeners.delete(listener); }
  send(operations, message) { if (operations.length) for (const listener of this.listeners) listener(operations, message); }
}

class AcpStdioClient {
  constructor(profile, options) {
    this.profile = profile;
    this.transport = new JsonLineTransport(profile.executablePath, profile.fixedArgs || [], { ...options, jsonRpc: true });
    this.workspacePath = validateWorkspacePath(options.workspacePath);
    this.capabilities = null;
    this.sessionId = null;
    this.prompting = false;
    this.turnCount = 0;
    this.notificationListeners = new Set();
    this.terminal = new TerminalFeed();
    this.transport.onNotification(message => {
      if (message.method !== 'session/update') { this.emitNotification(message); return; }
      // Session loads may replay history. Only current-turn updates are live output.
      if (!this.prompting || message.params?.sessionId !== this.sessionId) return;
      const update = message.params?.update;
      if (!update || typeof update !== 'object') return;
      this.terminal.send(readAcp(update, this.workspacePath), message);
      if (update.sessionUpdate === 'agent_message_chunk' && update.content?.type === 'text' && typeof update.content.text === 'string') {
        this.emitNotification({method:'item/agentMessage/delta',params:{delta:update.content.text}});
      } else if (['tool_call','tool_call_update'].includes(update.sessionUpdate)) {
        this.emitNotification({method:'item/toolCall/updated',params:{
          ...(typeof update.toolCallId === 'string' ? {requestId:update.toolCallId} : {}),
          ...(['pending','in_progress','completed','failed'].includes(update.status) ? {state:update.status} : {}),
          ...(['read','edit','delete','move','search','execute','think','fetch','switch_mode','other'].includes(update.kind) ? {toolName:update.kind} : {}),
        }});
      }
      if (update.sessionUpdate === 'plan') this.emitNotification({method:'item/plan/updated',params:{state:'active'}});
      // User echoes, hidden reasoning, tool bodies and unknown updates are not output.
    });
  }

  onNotification(listener) { this.notificationListeners.add(listener); return () => this.notificationListeners.delete(listener); }
  emitNotification(message) { for (const listener of this.notificationListeners) listener(message); }
  onLifecycle(listener) { return this.transport.onLifecycle(listener); }
  onTerminal(listener) { return this.terminal.listen(listener); }
  isAlive() { return !this.transport.closed; }
  respond(id, result, error) { return this.transport.respond(id, result, error); }

  async initialize() {
    const result = await this.transport.request('initialize', {
      protocolVersion: ACP_PROTOCOL_VERSION,
      clientCapabilities: { fs: { readTextFile: false, writeTextFile: false }, terminal: false },
      clientInfo: { name: 'omvra', title: 'Omvra', version: '1' },
    });
    if (!result || result.protocolVersion !== ACP_PROTOCOL_VERSION) {
      throw runtimeError('ACP_PROTOCOL_INCOMPATIBLE', `Unsupported ACP protocol version: ${result?.protocolVersion ?? 'missing'}.`);
    }
    this.capabilities = normalizeAcpCapabilities(result.agentCapabilities);
    this.models = normalizeModels(result.agentCapabilities?.models || result.agentCapabilities?.modelCapabilities?.models);
    return {
      implementationName: result.agentInfo?.title || result.agentInfo?.name || null,
      adapterVersion: result.agentInfo?.version || null,
      authentication: Array.isArray(result.authMethods) && result.authMethods.length ? 'required' : 'unknown',
      authMethods: Array.isArray(result.authMethods) ? result.authMethods : [],
      capabilities: this.capabilities,
      models: this.models,
    };
  }

  async startSession({ mcpServers, model } = {}) {
    const selectedModel = requestedModel(this.profile, model);
    assertAdvertisedModel(selectedModel, this.models || []);
    const result = await this.transport.request('session/new', { cwd: this.workspacePath, ...(mcpServers === undefined ? {} : { mcpServers: validateMcpServers(mcpServers) }), ...(selectedModel ? { model: selectedModel } : {}) });
    this.sessionId = validateSessionRef(result?.sessionId);
    return { sessionId: this.sessionId, configuration: result };
  }

  async resumeSession(sessionId, { mcpServers } = {}) {
    const id = validateSessionRef(sessionId);
    const mcpConfiguration = mcpServers === undefined ? {} : { mcpServers: validateMcpServers(mcpServers) };
    if (this.capabilities?.resume) {
      await this.transport.request('session/resume', { sessionId: id, cwd: this.workspacePath, ...mcpConfiguration });
      this.sessionId = id;
      return { sessionId: id, mode: 'resume' };
    }
    if (this.capabilities?.load) {
      await this.transport.request('session/load', { sessionId: id, cwd: this.workspacePath, ...mcpConfiguration });
      this.sessionId = id;
      return { sessionId: id, mode: 'load' };
    }
    throw runtimeError('ACP_SESSION_RESUME_UNSUPPORTED', 'The ACP runtime does not advertise session resume or load.');
  }

  async prompt(sessionId, text) {
    const id = validateSessionRef(sessionId);
    const prompt = [{ type: 'text', text: validateInputText(text) }];
    if (this.prompting) throw runtimeError('ACP_SESSION_BUSY', 'An ACP turn is already running.');
    if (id !== this.sessionId) throw runtimeError('ACP_SESSION_NOT_FOUND', 'The ACP session is not loaded.');
    this.prompting = true;
    // ACP turns have no id of their own. This one tells a late report from a current one.
    const turnId = `acp-turn-${++this.turnCount}`;
    this.emitNotification({method:'turn/started',params:{state:'active',turnId}});
    try {
      const result = await this.transport.request('session/prompt', {sessionId:id,prompt}, 0);
      const status = result?.stopReason === 'end_turn' ? 'completed' : 'interrupted';
      this.emitNotification({method:'turn/completed',params:{status,turnId}});
      return result;
    } catch (error) {
      this.emitNotification({method:'turn/completed',params:{status:'failed',turnId}});
      throw error;
    } finally { this.prompting = false; }
  }

  steer() {
    throw runtimeError('ACP_CAPABILITY_UNSUPPORTED', 'Generic ACP does not advertise a separate steering method.');
  }

  cancel(sessionId) {
    this.transport.notify('session/cancel', { sessionId: validateSessionRef(sessionId) });
    return { acknowledged: false };
  }

  async closeSession(sessionId) {
    if (!this.capabilities?.close) throw runtimeError('ACP_CAPABILITY_UNSUPPORTED', 'The ACP runtime does not advertise session close.');
    await this.transport.request('session/close', { sessionId: validateSessionRef(sessionId) });
    return { acknowledged: true };
  }

  close() { this.notificationListeners.clear(); this.transport.close(); }
}

/**
 * Turns a running total into what was added since the last report, so a resumed
 * session never counts earlier work again. Cached input is part of the input.
 */
class UsageCounter {
  constructor() { this.previous = { input: 0, output: 0 }; }

  skipTo(total) { this.previous = total; }

  advance(total) {
    const previous = this.previous;
    if (total.input + total.output <= 0) return null;
    this.previous = total;
    // A smaller total means the provider started counting again.
    const restarted = total.input < previous.input || total.output < previous.output;
    const inputTokens = total.input - (restarted ? 0 : previous.input);
    const outputTokens = total.output - (restarted ? 0 : previous.output);
    if (inputTokens + outputTokens === 0) return null;
    return { aggregation: 'delta', inputTokens, outputTokens, totalTokens: inputTokens + outputTokens };
  }
}

const tokenCount = value => Number.isSafeInteger(value) && value > 0 ? value : 0;
const codexTotal = usage => ({ input: tokenCount(usage?.inputTokens), output: tokenCount(usage?.outputTokens) });
function claudeTotal(modelUsage) {
  return Object.values(modelUsage || {}).reduce((total, model) => ({
    input: total.input + tokenCount(model?.inputTokens) + tokenCount(model?.cacheReadInputTokens) + tokenCount(model?.cacheCreationInputTokens),
    output: total.output + tokenCount(model?.outputTokens),
  }), { input: 0, output: 0 });
}

class CodexAppServerClient {
  constructor(profile, options) {
    this.profile = profile;
    this.transport = new JsonLineTransport(profile.executablePath, [
      ...(profile.fixedArgs || []),
      'app-server', '--stdio',
    ], { ...options, messageMapper: message => this.#mapMessage(message) });
    this.usageByThread = new Map();
    this.workspacePath = validateWorkspacePath(options.workspacePath);
    this.approvalPolicy = profile.approvalPolicy;
    this.activeTurns = new Map();
    this.terminal = new TerminalFeed();
    this.transport.onNotification(message => {
      this.terminal.send(readCodex(message, this.workspacePath), message);
      if (message.method === 'turn/started') {
        const threadId = message.params?.threadId;
        const turnId = message.params?.turn?.id || message.params?.turnId;
        if (threadId && turnId) this.activeTurns.set(threadId, turnId);
      }
      if (message.method === 'turn/completed' && message.params?.threadId) {
        // The end of a stopped turn can arrive after the next one has begun.
        const endedId = message.params.turn?.id || message.params.turnId;
        if (!endedId || endedId === this.activeTurns.get(message.params.threadId)) this.activeTurns.delete(message.params.threadId);
      }
    });
  }

  #mapMessage(message) {
    if (message.method !== 'thread/tokenUsage/updated') return message;
    const { threadId, turnId, tokenUsage } = message.params || {};
    if (!threadId || !tokenUsage?.total) return null;
    const total = codexTotal(tokenUsage.total);
    let counter = this.usageByThread.get(threadId);
    if (!counter) {
      counter = new UsageCounter();
      this.usageByThread.set(threadId, counter);
      // The first report of a resumed thread includes what earlier sessions used.
      const last = codexTotal(tokenUsage.last);
      counter.skipTo({ input: Math.max(0, total.input - last.input), output: Math.max(0, total.output - last.output) });
    }
    // Outside a turn this only repeats the past, for example right after resuming.
    if (!this.activeTurns.has(threadId)) { counter.skipTo(total); return null; }
    const usage = counter.advance(total);
    return usage && { method: message.method, params: { threadId, turnId, usage } };
  }

  onNotification(listener) { return this.transport.onNotification(listener); }
  onLifecycle(listener) { return this.transport.onLifecycle(listener); }
  onTerminal(listener) { return this.terminal.listen(listener); }
  isAlive() { return !this.transport.closed; }
  respond(id, result, error) { return this.transport.respond(id, result, error); }

  async initialize() {
    const result = await this.transport.request('initialize', {
      clientInfo: { name: 'omvra', title: 'Omvra', version: '1' },
      capabilities: { experimentalApi: true, mcpServerOpenaiFormElicitation: true, requiredHumanApproval: true },
    });
    this.transport.notify('initialized', {});
    const account = await this.transport.request('account/read', { refreshToken: false });
    const modelResult = await this.transport.request('model/list', { limit: 100, includeHidden: false });
    this.models = normalizeModels(modelResult?.data);
    const signedOut = account?.requiresOpenaiAuth === true && !account.account;
    return {
      implementationName: 'Codex app-server',
      adapterVersion: result?.userAgent || null,
      authentication: signedOut ? 'required' : account?.account ? 'authenticated' : 'not-required',
      accountType: account?.account?.type || null,
      models: this.models,
      capabilities: { threadStart: true, threadResume: true, prompt: true, steer: true, cancel: true, close: false, models: true, modelSelection: true },
    };
  }

  async startSession({ model, ephemeral } = {}) {
    const selectedModel = requestedModel(this.profile, model);
    assertAdvertisedModel(selectedModel, this.models || []);
    const result = await this.transport.request('thread/start', { ...(selectedModel ? { model: selectedModel } : {}), ...(typeof ephemeral === 'boolean' ? { ephemeral } : {}), ...(this.approvalPolicy ? { approvalPolicy: this.approvalPolicy } : {}), cwd: this.workspacePath });
    const sessionId = validateSessionRef(result?.thread?.id);
    return { sessionId, configuration: result };
  }

  async resumeSession(sessionId, { model } = {}) {
    const id = validateSessionRef(sessionId);
    assertAdvertisedModel(model, this.models || []);
    const result = await this.transport.request('thread/resume', { ...(model ? { model } : {}), ...(this.approvalPolicy ? { approvalPolicy: this.approvalPolicy } : {}), threadId: id });
    const resumedSessionId = validateSessionRef(result?.thread?.id || id);
    return { sessionId: resumedSessionId, configuration: result };
  }

  async prompt(sessionId, text) {
    const threadId = validateSessionRef(sessionId);
    const result = await this.transport.request('turn/start', { threadId, input: [{ type: 'text', text: validateInputText(text) }], ...(this.approvalPolicy ? { approvalPolicy: this.approvalPolicy } : {}) }, 0);
    const turnId = validateSessionRef(result?.turn?.id);
    this.activeTurns.set(threadId, turnId);
    return { turnId, result };
  }

  steer(sessionId, text) {
    const threadId = validateSessionRef(sessionId);
    const turnId = this.activeTurns.get(threadId);
    if (!turnId) throw runtimeError('ACP_CAPABILITY_UNSUPPORTED', 'Codex has no active turn to steer.');
    return this.transport.request('turn/steer', { threadId, expectedTurnId: turnId, input: [{ type: 'text', text: validateInputText(text) }] }, 0);
  }

  async cancel(sessionId) {
    const threadId = validateSessionRef(sessionId);
    const turnId = this.activeTurns.get(threadId);
    if (!turnId) throw runtimeError('ACP_CAPABILITY_UNSUPPORTED', 'Codex has no active turn to interrupt.');
    await this.transport.request('turn/interrupt', { threadId, turnId });
    return { acknowledged: true };
  }

  closeSession() {
    throw runtimeError('ACP_CAPABILITY_UNSUPPORTED', 'Codex app-server does not expose an active-thread close operation.');
  }

  close() { this.transport.close(); }
}

class ClaudeStreamJsonClient {
  constructor(profile, options) {
    this.profile = profile;
    this.options = options;
    this.workspacePath = validateWorkspacePath(options.workspacePath);
    this.sessionId = null;
    this.transport = null;
    this.permissionInputs = new Map();
    this.notificationListeners = new Set();
    this.lifecycleListeners = new Set();
    this.terminal = new TerminalFeed();
    this.readTerminal = createClaudeReader(this.workspacePath);
  }

  #attachTransport(transport) {
    this.usage = new UsageCounter();
    this.transport = transport;
    for (const listener of this.notificationListeners) transport.onNotification(listener);
    for (const listener of this.lifecycleListeners) transport.onLifecycle(listener);
  }

  #mapStreamMessage(message) {
    if (!message || typeof message.type !== 'string') return null;
    this.terminal.send(this.readTerminal(message), message);
    if (message.type === 'control_request' && message.request?.subtype === 'can_use_tool' && typeof message.request_id === 'string') {
      this.permissionInputs.set(message.request_id, message.request.input || {});
      return {method:'item/commandExecution/requestApproval',id:message.request_id,params:{reason:`Use ${String(message.request.tool_name || 'a tool').slice(0,160)}`}};
    }
    if (message.type === 'system') return {
      method: 'turn/started',
      params: {
        state: 'active',
        subtype: message.subtype || null,
        ...(Array.isArray(message.mcp_servers) ? { mcpServers: message.mcp_servers } : {}),
        ...(message.error ? { error: message.error } : {}),
      },
    };
    if (message.type === 'assistant') {
      const blocks = Array.isArray(message.message?.content) ? message.message.content : [];
      const text = blocks.filter(block => block?.type === 'text').map(block => block.text).filter(Boolean).join('');
      return { method: 'item/agentMessage/delta', params: { state: 'active', ...(text ? { delta: text } : {}) } };
    }
    if (message.type === 'result') {
      const failed = message.is_error === true || message.subtype === 'error';
      const completed = { method: 'turn/completed', params: { status: failed ? 'failed' : 'completed', ...(failed && message.result ? { error: message.result } : {}) } };
      // `modelUsage` is a running total for this process and includes Claude's own subagents.
      const usage = this.usage.advance(claudeTotal(message.modelUsage));
      return usage ? [{ method: 'turn/usage', params: { usage } }, completed] : completed;
    }
    return { method: `claude/${message.type}`, params: { state: 'active' } };
  }

  initialize() {
    return Promise.resolve({
      implementationName: 'Claude Code', adapterVersion: null, authentication: 'unknown',
      capabilities: { prompt: true, resume: true, steer: true, cancel: true, close: true, modelSelection: true },
    });
  }

  startSession({ sessionId = randomUUID(), model } = {}) {
    this.sessionId = validateSessionRef(sessionId);
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(this.sessionId)) {
      throw runtimeError('ACP_SESSION_NOT_FOUND', 'Claude session ID must be a UUID.');
    }
    const selectedModel = requestedModel(this.profile, model);
    const mcpConfig = this.options.mcpEndpoint
      ? JSON.stringify({ mcpServers: { omvra: { type: 'http', url: this.options.mcpEndpoint, ...(this.options.mcpHeaders ? { headers: this.options.mcpHeaders } : {}) } } })
      : null;
    const args = [...(this.profile.fixedArgs || []), '-p', '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose', '--session-id', this.sessionId, ...(this.profile.permissionMode ? ['--permission-mode', this.profile.permissionMode] : []), ...(selectedModel ? ['--model', selectedModel] : []), ...(mcpConfig ? ['--mcp-config', mcpConfig] : [])];
    this.#attachTransport(new JsonLineTransport(this.profile.executablePath, args, { ...this.options, workspacePath: this.workspacePath, messageMapper: message => this.#mapStreamMessage(message) }));
    return Promise.resolve({ sessionId: this.sessionId });
  }

  resumeSession(sessionId, { model } = {}) {
    validateSessionRef(sessionId);
    // Claude snapshots MCP tools into the provider conversation. Reusing the
    // persisted ID can therefore resurrect stale tool history, so recovery
    // starts a fresh provider session and receives the current task context.
    return this.startSession({ sessionId: randomUUID(), model });
  }

  onNotification(listener) {
    this.notificationListeners.add(listener);
    if (this.transport) this.transport.onNotification(listener);
    return () => this.notificationListeners.delete(listener);
  }

  onLifecycle(listener) {
    this.lifecycleListeners.add(listener);
    if (this.transport) this.transport.onLifecycle(listener);
    return () => this.lifecycleListeners.delete(listener);
  }

  onTerminal(listener) { return this.terminal.listen(listener); }
  isAlive() { return Boolean(this.transport && !this.transport.closed); }

  prompt(_sessionId, text) {
    if (!this.transport) throw runtimeError('ACP_SESSION_NOT_FOUND', 'Claude session has not started.');
    this.transport.send({ type: 'user', message: { role: 'user', content: [{ type: 'text', text: validateInputText(text) }] } });
    return Promise.resolve({ accepted: true });
  }

  respond(id, result, error) {
    if (!this.permissionInputs.has(id)) throw runtimeError('ACP_REQUEST_NOT_FOUND', 'Claude permission request is no longer pending.');
    const response = error ? {subtype:'error',request_id:id,error:'Permission response failed.'}
      : {subtype:'success',request_id:id,response:result?.decision === 'accept'
        ? {behavior:'allow',updatedInput:this.permissionInputs.get(id)}
        : {behavior:'deny',message:'The user denied this action.'}};
    this.transport.send({type:'control_response',response});
    this.permissionInputs.delete(id);
  }

  steer(sessionId, text) { return this.prompt(sessionId, text); }
  cancel() { this.close(); return Promise.resolve({ acknowledged: false }); }
  closeSession() { this.close(); return Promise.resolve({ acknowledged: true }); }
  close() { this.permissionInputs.clear(); this.transport?.close(); }
}

function createNativeRuntimeClient(profile, options = {}) {
  if (!profile || typeof profile !== 'object') throw runtimeError('ACP_RUNTIME_NOT_CONFIGURED', 'Runtime profile is required.');
  validateProfileLaunch(profile);
  if (profile.integrationMode === 'acp-local-stdio') return new AcpStdioClient(profile, options);
  if (profile.integrationMode === 'codex-app-server-stdio') return new CodexAppServerClient(profile, options);
  if (profile.integrationMode === 'claude-stream-json-stdio') return new ClaudeStreamJsonClient(profile, options);
  throw runtimeError('ACP_CAPABILITY_UNSUPPORTED', 'The selected runtime profile is not a managed local stdio integration.');
}

module.exports = {
  ACP_PROTOCOL_VERSION,
  MAX_LINE_BYTES,
  MAX_PENDING_REQUESTS,
  AcpStdioClient,
  ClaudeStreamJsonClient,
  CodexAppServerClient,
  JsonLineTransport,
  createNativeRuntimeClient,
};
