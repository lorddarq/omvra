import test from 'node:test';
import assert from 'node:assert/strict';
import { CLAUDE_SHORT_NAMES, getModelProblem } from './modelNames.ts';
import { checkClaudeModel } from '../../../electron/domain/claude-model-names.mjs';

test('without a list, every form Claude Code takes is accepted', () => {
  const names = [
    ...CLAUDE_SHORT_NAMES.map(model => model.id),
    '', ' opus ', 'opus[1m]', 'opusplan', 'best', 'claude-opus-5', 'claude-opus-5-6[1m]', 'claude-opus-9-1',
    'claude-opus-4-5-20251101', 'claude-opus-4-5@20251101', 'claude-3-5-sonnet-20241022', 'claude-3-7-sonnet-latest',
    'us.anthropic.claude-opus-5-6', 'anthropic.claude-sonnet-4-5-20250929-v1:0',
    'arn:aws:bedrock:us-east-1:123456789012:application-inference-profile/abc',
  ];
  for (const name of names) assert.equal(checkClaudeModel(name), null, name);
});

test('a near miss gets the right name, without the effort level', () => {
  const cases: Array<[string, string | null, string | null]> = [
    ['Opus5.6-high', 'claude-opus-5-6', 'high'],
    ['Opus', 'opus', null],
    ['Claude Opus 5.6', 'claude-opus-5-6', null],
    ['claude-opus-5.6', 'claude-opus-5-6', null],
    ['claude-opus-5-6-xhigh', 'claude-opus-5-6', 'xhigh'],
    ['sonnet high', 'sonnet', 'high'],
    ['5.6 opus', 'claude-opus-5-6', null],
    ['gpt-5', null, null],
    ['opuss', null, null],
    ['my-company-model', null, null],
  ];
  for (const [name, suggestion, effort] of cases) assert.deepEqual(checkClaudeModel(name), { reason: 'unknown', suggestion, effort }, name);
});

test('each suggestion is itself a valid name', () => {
  for (const name of ['Opus5.6-high', 'HAIKU', 'fable 5.2', 'Claude Sonnet 4']) {
    assert.equal(checkClaudeModel(checkClaudeModel(name)?.suggestion), null, name);
  }
});

test('the message depends on the agent app', () => {
  assert.deepEqual(getModelProblem('Opus5.6-high', 'claude', []), {
    message: 'Claude Code may not know this name. The effort level isn’t part of the model name.', suggestion: 'claude-opus-5-6',
  });
  assert.equal(getModelProblem('claude-opus-5-6', 'claude', []), null);
  assert.match(getModelProblem('claude-opus-5-6', undefined, [])?.message ?? '', /Choose Claude as the agent app/);
  assert.equal(getModelProblem('gpt-5', undefined, []), null);
  assert.equal(getModelProblem('GPT-5', 'codex', [{ id: 'gpt-5' }])?.suggestion, 'gpt-5');
  assert.equal(getModelProblem('gpt-5', 'codex', []), null);
  assert.equal(getModelProblem('anything', 'acp', [{ id: 'anything' }]), null);
});

test('the list from Claude Code decides, and suggestions come from it', () => {
  // What Claude Code 2.1.281 answers.
  const listed = [
    { id: 'opus[1m]', label: 'Opus 5.5 with 1M context', resolved: 'claude-opus-5-5[1m]' },
    { id: 'claude-fable-5-1', label: 'Fable 5.1' },
    { id: 'sonnet', label: 'Sonnet 5', resolved: 'claude-sonnet-5' },
    { id: 'haiku', label: 'Haiku 4.5', resolved: 'claude-haiku-4-5-20251001' },
  ];
  for (const name of ['opus', 'opus[1m]', 'claude-opus-5-5', 'fable', 'claude-sonnet-5', 'claude-haiku-4-5']) {
    assert.equal(checkClaudeModel(name, listed), null, name);
  }
  assert.deepEqual(checkClaudeModel('claude-opus-5-6', listed), { reason: 'unlisted', suggestion: 'opus[1m]', effort: null });
  assert.deepEqual(checkClaudeModel('Opus5.6-high', listed), { reason: 'unknown', suggestion: 'opus[1m]', effort: 'high' });
  assert.deepEqual(checkClaudeModel('Haiku 4.5', listed), { reason: 'unknown', suggestion: 'haiku', effort: null });
  assert.deepEqual(checkClaudeModel('house-model', listed), { reason: 'unknown', suggestion: null, effort: null });
  assert.match(getModelProblem('claude-opus-5-6', 'claude', listed)?.message ?? '', /doesn’t list this model, so it may not work/);
  assert.equal(getModelProblem('sonnet', undefined, listed), null);
});
