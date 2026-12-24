const test = require('node:test');
const assert = require('node:assert/strict');
const { TERMINAL_LIMITS, createClaudeReader, createTerminalBuffer, readCodex } = require('./agent-terminal.cjs');

test('Codex commands, edits and plans become terminal lines', () => {
  const buffer = createTerminalBuffer();
  const send = (method, params) => buffer.apply(readCodex({ method, params }, '/repo'));
  const command = { type: 'commandExecution', id: 'c', command: "/bin/zsh -lc 'npm test'" };
  send('item/started', { item: { ...command, status: 'inProgress' } });
  assert.deepEqual([buffer.rows[0].verb, buffer.rows[0].target, buffer.rows[0].state], ['Run', 'npm test', 'running']);
  send('item/completed', { item: { ...command, status: 'failed', aggregatedOutput: '1 failed\n', exitCode: 1 } });
  send('item/completed', { item: { type: 'fileChange', id: 'e', status: 'completed', changes: [{ path: '/repo/a.js', kind: { type: 'update' }, diff: '@@ -3,1 +3,2 @@\n-old\n+new\n+more\n' }] } });
  send('turn/plan/updated', { plan: [{ step: 'One', status: 'completed' }, { step: 'Two', status: 'inProgress' }] });
  const [run, edit] = buffer.rows;
  assert.equal(run.state, 'failed');
  assert.deepEqual(run.note, ['1 failed']);
  assert.deepEqual([edit.target, edit.added, edit.removed], ['a.js', 2, 1]);
  assert.deepEqual(buffer.steps.map(step => step.state), ['done', 'active']);
});

test('Claude tool calls show, hidden reasoning never does', () => {
  const buffer = createTerminalBuffer();
  const read = createClaudeReader('/repo');
  const send = message => buffer.apply(read(message));
  send({ type: 'assistant', message: { id: 'm', content: [{ type: 'thinking', thinking: 'private thought' }, { type: 'tool_use', id: 't', name: 'Bash', input: { command: 'ls' } }] } });
  send({ type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 't', content: 'a.js' }] } });
  assert.deepEqual([buffer.rows[0].verb, buffer.rows[0].target, buffer.rows[0].state], ['Run', 'ls', 'done']);
  assert.doesNotMatch(JSON.stringify(buffer.rows), /private thought/);
});

test('the terminal stays within its limits', () => {
  const buffer = createTerminalBuffer();
  for (let index = 0; index < 1000; index++) buffer.apply([{ op: 'text', id: `t${index}`, delta: 'x'.repeat(500) }]);
  assert.ok(buffer.rows.length <= TERMINAL_LIMITS.rows);
  assert.ok(JSON.stringify(buffer.rows).length <= TERMINAL_LIMITS.bytes * 1.2);
  assert.equal(buffer.rows.at(-1).id.includes('t999'), true);
});
