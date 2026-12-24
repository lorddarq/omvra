// The live terminal: turns what an agent reports into short lines a person can follow.
// These lines stay in memory only. They never reach history, audit, tasks or backups.
const TERMINAL_LIMITS = Object.freeze({ rows: 300, bytes: 48 * 1024, textLength: 6_000, targetLength: 300, lineLength: 240, noteLines: 4, diffLines: 14, steps: 50, stepLength: 160 });
const DONE = new Set(['completed', 'success']);
const FAILED = new Set(['failed', 'declined']);
const VERBS = { Read: 'Read', NotebookRead: 'Read', Write: 'Write', Edit: 'Edit', MultiEdit: 'Edit', NotebookEdit: 'Edit', Bash: 'Run', Grep: 'Search', Glob: 'Find files', WebFetch: 'Open', WebSearch: 'Search the web', Task: 'Helper', Agent: 'Helper', Skill: 'Skill' };
const STEP_TOOLS = new Set(['TodoWrite', 'TaskCreate', 'TaskUpdate', 'TaskList', 'TaskGet']);
const ACP_VERBS = { read: 'Read', edit: 'Edit', delete: 'Delete', move: 'Move', search: 'Search', execute: 'Run', fetch: 'Open' };

const clean = value => String(value ?? '').replace(/\u001b\[[0-9;?]*[ -/]*[@-~]/g, '').replace(/\u001b\][^\u0007]*\u0007/g, '').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '');
const cut = (value, length) => value.length > length ? `${value.slice(0, length - 1)}…` : value;
const oneLine = (value, length = TERMINAL_LIMITS.targetLength) => cut(clean(value).replace(/\s+/g, ' ').trim(), length);
const linesOf = value => clean(value).replace(/\n$/, '').split('\n');
const shortPath = (path, folder) => {
  const text = oneLine(path);
  return folder && text.startsWith(`${folder}/`) ? text.slice(folder.length + 1) : text;
};
const textOf = content => typeof content === 'string' ? content
  : Array.isArray(content) ? content.map(part => part?.type === 'text' ? part.text : part?.type === 'content' ? textOf([part.content]) : '').filter(Boolean).join('\n') : '';

// Command results end with what matters, so the last lines are kept.
function resultLines(output) {
  const lines = linesOf(output).filter(line => line.trim());
  const note = lines.slice(-TERMINAL_LIMITS.noteLines).map(line => cut(line, TERMINAL_LIMITS.lineLength));
  return { note, more: lines.length - note.length };
}

function diffOf(changes) {
  const lines = changes.filter(change => change.sign !== ' ');
  return {
    added: lines.filter(line => line.sign === '+').length,
    removed: lines.filter(line => line.sign === '-').length,
    diff: lines.slice(0, TERMINAL_LIMITS.diffLines).map(line => ({ ...line, text: cut(line.text, TERMINAL_LIMITS.lineLength) })),
    diffMore: Math.max(0, lines.length - TERMINAL_LIMITS.diffLines),
  };
}
function hunkLines(oldStart, newStart, lines) {
  let before = oldStart;
  let after = newStart;
  return lines.filter(line => !line.startsWith('\\')).map(line => {
    const sign = line[0] === '+' || line[0] === '-' ? line[0] : ' ';
    const number = sign === '-' ? before : after;
    if (sign !== '+') before++;
    if (sign !== '-') after++;
    return { sign, number, text: line.slice(1) };
  });
}
function unifiedDiff(diff) {
  const hunks = [];
  for (const line of linesOf(diff)) {
    const start = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(line);
    if (start) hunks.push({ before: Number(start[1]), after: Number(start[2]), lines: [] });
    else hunks.at(-1)?.lines.push(line);
  }
  return diffOf(hunks.flatMap(hunk => hunkLines(hunk.before, hunk.after, hunk.lines)));
}
const wholeText = (sign, text) => text ? linesOf(text).map((line, index) => ({ sign, number: index + 1, text: line })) : [];
const replacedText = (before, after) => diffOf([...wholeText('-', before), ...wholeText('+', after)].map(({ sign, text }) => ({ sign, text })));

const row = (id, fields) => ({ op: 'row', id: String(id), fields });
const stepList = (items, text, state) => ({ op: 'steps', steps: items.slice(0, TERMINAL_LIMITS.steps).map(item => ({ text: oneLine(text(item), TERMINAL_LIMITS.stepLength), state: state(item) })).filter(step => step.text) });
const stepState = value => value === 'completed' ? 'done' : ['in_progress', 'inProgress'].includes(value) ? 'active' : 'waiting';

/** Codex app-server messages. */
function readCodex(message, folder) {
  const params = message?.params || {};
  if (message?.method === 'item/agentMessage/delta') return [{ op: 'text', id: params.itemId, delta: params.delta }];
  if (message?.method === 'turn/plan/updated' && Array.isArray(params.plan)) return [stepList(params.plan, item => item?.step, item => stepState(item?.status))];
  if (!['item/started', 'item/completed'].includes(message?.method)) return [];
  const item = params.item || {};
  const ended = message.method === 'item/completed';
  const failed = FAILED.has(item.status) || (Number.isInteger(item.exitCode) && item.exitCode !== 0);
  const state = !ended ? 'running' : failed ? 'failed' : 'done';
  if (item.type === 'agentMessage') return ended && item.text ? [{ op: 'text', id: item.id, whole: item.text }] : [];
  if (item.type === 'commandExecution') {
    const actions = Array.isArray(item.commandActions) ? item.commandActions : [];
    const reads = actions.length > 0 && actions.every(action => action?.type === 'read');
    const command = actions.map(action => action?.command).filter(Boolean).join(' && ') || String(item.command || '').replace(/^\S*sh -l?c (['"])([\s\S]*)\1$/, '$2');
    const output = item.aggregatedOutput || '';
    return [row(item.id, {
      verb: reads ? 'Read' : 'Run',
      target: reads ? actions.map(action => shortPath(action.path || action.name, folder)).join(', ') : oneLine(command),
      state,
      ...(!ended ? {} : reads && !failed ? { note: [`${linesOf(output).length} lines`], more: 0 } : output ? resultLines(output) : failed ? { note: [item.status === 'declined' ? 'Not allowed' : `Stopped with code ${item.exitCode ?? 'unknown'}`], more: 0 } : {}),
    })];
  }
  if (item.type === 'fileChange') return (Array.isArray(item.changes) ? item.changes : []).slice(0, 20).map((change, index) => {
    const kind = change?.kind?.type || change?.kind;
    const diff = String(change?.diff || '');
    return row(`${item.id}:${index}`, {
      verb: kind === 'add' ? 'Write' : kind === 'delete' ? 'Delete' : 'Edit', target: shortPath(change?.path, folder), state,
      ...(diff.includes('@@ -') ? unifiedDiff(diff) : kind === 'delete' ? { ...diffOf(wholeText('-', diff)), diff: [], diffMore: 0 } : diffOf(wholeText('+', diff))),
    });
  });
  if (item.type === 'mcpToolCall' || item.type === 'dynamicToolCall') return [row(item.id, { verb: 'Tool', target: oneLine([item.server, item.tool].filter(Boolean).join(' · ')), state })];
  if (item.type === 'webSearch') return [row(item.id, { verb: 'Search the web', target: oneLine(item.query), state })];
  if (item.type === 'imageView') return [row(item.id, { verb: 'View', target: shortPath(item.path, folder), state })];
  return [];
}

/** Claude's stream. It reports a tool's use and its result in separate messages. */
function createClaudeReader(folder) {
  const tools = new Map();
  let steps = new Map();
  const currentSteps = () => stepList([...steps.values()], step => step.text, step => stepState(step.status));
  function use(block) {
    const input = block.input || {};
    tools.set(block.id, { name: block.name, input });
    if (tools.size > 200) tools.delete(tools.keys().next().value);
    if (block.name === 'TodoWrite' && Array.isArray(input.todos)) return [stepList(input.todos, todo => todo?.content, todo => stepState(todo?.status))];
    if (block.name === 'TaskUpdate') {
      const step = steps.get(String(input.taskId));
      if (!step) return [];
      if (input.status === 'deleted') steps.delete(String(input.taskId));
      else steps.set(String(input.taskId), { text: input.subject || step.text, status: input.status || step.status });
      return [currentSteps()];
    }
    if (STEP_TOOLS.has(block.name)) return [];
    const connected = /^mcp__(.+?)__(.+)$/.exec(block.name);
    const path = input.file_path || input.notebook_path;
    const target = connected ? `${connected[1]} · ${connected[2]}` : path ? shortPath(path, folder) : oneLine(input.command || input.pattern || input.query || input.url || input.skill || input.description || (VERBS[block.name] ? '' : block.name));
    const edits = Array.isArray(input.edits) ? input.edits : typeof input.new_string === 'string' ? [input] : [];
    return [row(block.id, {
      verb: VERBS[block.name] || 'Tool', target, state: 'running',
      ...(edits.length ? replacedText(edits.map(edit => edit.old_string || '').filter(Boolean).join('\n'), edits.map(edit => edit.new_string || '').filter(Boolean).join('\n')) : {}),
      ...(block.name === 'Write' ? diffOf(wholeText('+', String(input.content || ''))) : {}),
    })];
  }
  function result(block, detail) {
    const tool = tools.get(block.tool_use_id);
    if (!tool) return [];
    tools.delete(block.tool_use_id);
    const output = textOf(block.content);
    if (tool.name === 'TaskCreate') {
      const id = detail?.task?.id ?? /#(\d+)/.exec(output)?.[1];
      if (block.is_error || id === undefined) return [];
      if ([...steps.values()].every(step => step.status === 'completed')) steps = new Map();
      steps.set(String(id), { text: tool.input.subject, status: 'pending' });
      return [currentSteps()];
    }
    if (STEP_TOOLS.has(tool.name)) return [];
    const patch = Array.isArray(detail?.structuredPatch) ? detail.structuredPatch : [];
    const verb = VERBS[tool.name];
    return [row(block.tool_use_id, {
      state: block.is_error ? 'failed' : 'done',
      ...(block.is_error || verb === 'Run' ? resultLines(output) : verb === 'Read' && output ? { note: [`${detail?.file?.numLines ?? linesOf(output).length} lines`], more: 0 } : {}),
      ...(patch.length ? diffOf(patch.flatMap(hunk => hunkLines(hunk.oldStart, hunk.newStart, hunk.lines || []))) : {}),
    })];
  }
  return message => {
    // A helper agent's own work is summed up by the line that started it.
    if (message?.parent_tool_use_id) return [];
    const blocks = Array.isArray(message?.message?.content) ? message.message.content : [];
    if (message?.type === 'assistant') return blocks.flatMap((block, index) => block?.type === 'text' && block.text ? [{ op: 'text', id: `${message.uuid || message.message.id || ''}:${index}`, whole: block.text }] : block?.type === 'tool_use' ? use(block) : []);
    if (message?.type === 'user') return blocks.flatMap(block => block?.type === 'tool_result' ? result(block, message.tool_use_result) : []);
    return [];
  };
}

/** Updates from any other agent that speaks ACP. */
function readAcp(update, folder) {
  if (update?.sessionUpdate === 'agent_message_chunk' && update.content?.type === 'text') return [{ op: 'text', delta: update.content.text }];
  if (update?.sessionUpdate === 'plan' && Array.isArray(update.entries)) return [stepList(update.entries, entry => entry?.content, entry => stepState(entry?.status))];
  if (!['tool_call', 'tool_call_update'].includes(update?.sessionUpdate) || !update.toolCallId) return [];
  const content = Array.isArray(update.content) ? update.content : [];
  const diff = content.find(part => part?.type === 'diff');
  const output = textOf(content);
  const target = update.kind === 'execute' ? update.rawInput?.command || update.title : diff?.path || update.locations?.[0]?.path || update.title;
  return [row(update.toolCallId, {
    ...(update.sessionUpdate === 'tool_call' || update.kind ? { verb: ACP_VERBS[update.kind] || 'Tool' } : {}),
    ...(target ? { target: shortPath(Array.isArray(target) ? target.join(' ') : target, folder) } : {}),
    ...(update.status || update.sessionUpdate === 'tool_call' ? { state: DONE.has(update.status) ? 'done' : FAILED.has(update.status) ? 'failed' : 'running' } : {}),
    ...(diff ? replacedText(diff.oldText || '', diff.newText || '') : {}),
    ...(output && ['execute', undefined].includes(update.kind) ? resultLines(output) : {}),
  })];
}

/** One session's visible lines, newest kept, within a fixed size. */
function createTerminalBuffer() {
  let rows = [];
  let steps = [];
  let batch = 0;
  let sequence = 0;
  let changed = false;
  const keep = (id, build) => {
    const index = id === null ? -1 : rows.findLastIndex(candidate => candidate.id === id);
    const next = build(index < 0 ? null : rows[index]);
    if (!next) return;
    next.version = ++sequence;
    // New arrays and rows each time: a projection already handed out must not change.
    rows = index < 0 ? [...rows, next] : rows.with(index, next);
    changed = true;
  };
  const trim = () => {
    let bytes = 0;
    let start = rows.length;
    while (start > 0 && rows.length - start < TERMINAL_LIMITS.rows) {
      bytes += Buffer.byteLength(JSON.stringify(rows[start - 1]));
      if (bytes > TERMINAL_LIMITS.bytes && start < rows.length) break;
      start--;
    }
    if (start > 0) rows = rows.slice(start);
  };
  return {
    startBatch(number, at) {
      batch = Math.max(batch + 1, number || 0);
      if (steps.every(step => step.state === 'done')) steps = [];
      keep(null, () => ({ id: `${batch}:start`, kind: 'divider', batch, at }));
    },
    apply(operations) {
      for (const operation of operations) {
        if (operation.op === 'steps') { steps = operation.steps; changed = true; continue; }
        if (operation.op === 'prompt') { keep(null, () => ({ id: `${batch}:prompt:${sequence}`, kind: 'prompt', text: cut(clean(operation.text).trim(), TERMINAL_LIMITS.textLength) })); continue; }
        if (operation.op === 'row') {
          keep(`${batch}:${operation.id}`, current => ({ verb: 'Tool', target: '', state: 'running', ...current, ...operation.fields, id: `${batch}:${operation.id}`, kind: 'action' }));
          continue;
        }
        if (operation.op !== 'text') continue;
        const last = rows.at(-1);
        // Pieces without a name belong to the message being written.
        const id = operation.id ? `${batch}:${operation.id}` : last?.kind === 'text' ? last.id : `${batch}:text:${sequence}`;
        keep(id, current => {
          const text = operation.whole !== undefined ? clean(operation.whole) : `${current?.text || ''}${clean(operation.delta)}`;
          if (!text.trim() && !current) return text ? { id, kind: 'text', text } : null;
          return { id, kind: 'text', text: text.length > TERMINAL_LIMITS.textLength ? `…${text.slice(1 - TERMINAL_LIMITS.textLength)}` : text };
        });
      }
      trim();
    },
    takeChange() { const result = changed; changed = false; return result; },
    clear() { rows = []; changed = false; },
    get rows() { return rows; },
    get steps() { return steps; },
  };
}

module.exports = { TERMINAL_LIMITS, createClaudeReader, createTerminalBuffer, readAcp, readCodex };
