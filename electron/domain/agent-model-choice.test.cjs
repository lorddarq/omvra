const test = require('node:test');
const assert = require('node:assert/strict');
const { chooseModel, isSameModel, readAgentPreferences, reportedModel } = require('./agent-model-choice.cjs');

const claude = { integrationMode: 'claude-stream-json-stdio', modelPreference: 'sonnet' };
const codex = { integrationMode: 'codex-app-server-stdio' };
const acp = { integrationMode: 'acp-local-stdio' };
const codexSeen = { modelOrMode: 'gpt-5', models: [{ id: 'gpt-5' }, { id: 'gpt-5-mini' }] };
const edgar = { name: 'Edgar', kind: 'agentic', modelPreference: 'claude-opus-5-6', providerPreference: 'claude' };
const codes = choice => choice.warnings.map(warning => warning.code);

test('the task choice comes before the agent, and the agent before the connection', () => {
  const assignee = { ...edgar, modelPreference: 'gpt-5-mini', providerPreference: 'codex' };
  const task = chooseModel({ requestedModel: 'gpt-5', assignee, profile: codex, observation: codexSeen });
  assert.deepEqual([task.effective, task.source, task.selected], ['gpt-5', 'task', 'gpt-5']);
  const agent = chooseModel({ assignee, profile: codex, observation: codexSeen });
  assert.deepEqual([agent.effective, agent.source, agent.selected], ['gpt-5-mini', 'agent', 'gpt-5-mini']);
  const connection = chooseModel({ assignee: { name: 'Edgar', kind: 'agentic' }, profile: claude, observation: { models: [] } });
  assert.deepEqual([connection.effective, connection.source, connection.selected, codes(connection)], ['sonnet', 'connection', null, []]);
});

test('an agent on another provider falls back to the default and says so', () => {
  const choice = chooseModel({ assignee: edgar, profile: codex, observation: codexSeen });
  assert.deepEqual([choice.effective, choice.selected, codes(choice)], ['gpt-5', null, ['ACP_AGENT_PROVIDER_MISMATCH']]);
  assert.match(choice.warnings[0].message, /Edgar prefers claude-opus-5-6 on Claude, but this connection uses Codex\. gpt-5 will be used/);
  const providerOnly = chooseModel({ assignee: { ...edgar, modelPreference: undefined }, profile: codex, observation: codexSeen });
  assert.deepEqual(codes(providerOnly), ['ACP_AGENT_PROVIDER_MISMATCH']);
});

test('without a list from Claude Code, only a stated Claude preference is passed on', () => {
  const stated = chooseModel({ assignee: edgar, profile: claude, observation: { models: [] } });
  assert.deepEqual([stated.selected, codes(stated)], ['claude-opus-5-6', []]);
  const unstated = chooseModel({ assignee: { ...edgar, providerPreference: undefined }, profile: claude, observation: { models: [] } });
  assert.deepEqual([unstated.selected, unstated.effective, codes(unstated)], [null, 'sonnet', ['ACP_PERSONA_MODEL_UNAVAILABLE']]);
});

test('a Claude model name that looks wrong is passed on with a warning', () => {
  const agent = chooseModel({ assignee: { ...edgar, modelPreference: 'Opus5.6-high' }, profile: claude, observation: { models: [] } });
  assert.deepEqual([agent.selected, codes(agent), agent.blockers], ['Opus5.6-high', ['ACP_MODEL_NAME_UNRECOGNIZED'], []]);
  assert.match(agent.warnings[0].message, /Did you mean claude-opus-5-6\?/);
  const connection = chooseModel({ profile: { ...claude, modelPreference: 'Sonnet 5.6' }, observation: { models: [] } });
  assert.deepEqual([connection.source, codes(connection)], ['connection', ['ACP_MODEL_NAME_UNRECOGNIZED']]);
  const other = chooseModel({ profile: { ...codex, modelPreference: 'house-model' }, observation: { models: [] } });
  assert.deepEqual(codes(other), []);
});

test('a model Claude Code does not list is sent with a warning, never swapped or blocked', () => {
  const observation = { models: [{ id: 'opus[1m]', label: 'Opus 5.5', resolved: 'claude-opus-5-5[1m]' }, { id: 'haiku', resolved: 'claude-haiku-4-5-20251001' }] };
  const unlisted = chooseModel({ assignee: edgar, profile: claude, observation });
  assert.deepEqual([unlisted.selected, codes(unlisted), unlisted.blockers], ['claude-opus-5-6', ['ACP_MODEL_NAME_UNRECOGNIZED'], []]);
  assert.match(unlisted.warnings[0].message, /doesn’t list the model “claude-opus-5-6”\. It offers opus\[1m\]\./);
  const requested = chooseModel({ requestedModel: 'house-model', profile: claude, observation });
  assert.deepEqual([requested.selected, codes(requested), requested.blockers], ['house-model', ['ACP_MODEL_NAME_UNRECOGNIZED'], []]);
  for (const modelPreference of ['claude-opus-5-5', 'opus', 'claude-haiku-4-5']) {
    const listed = chooseModel({ assignee: { ...edgar, modelPreference, providerPreference: undefined }, profile: claude, observation });
    assert.deepEqual([listed.selected, codes(listed)], [modelPreference, []]);
  }
});

test('another ACP agent may use any provider model it lists', () => {
  const listed = chooseModel({ assignee: edgar, profile: acp, observation: { models: [{ id: 'claude-opus-5-6' }] } });
  assert.deepEqual([listed.selected, codes(listed)], ['claude-opus-5-6', []]);
  const unlisted = chooseModel({ assignee: edgar, profile: acp, observation: { models: [] } });
  assert.deepEqual([unlisted.selected, codes(unlisted)], [null, ['ACP_AGENT_PROVIDER_MISMATCH']]);
});

test('people and malformed values carry no preferences', () => {
  assert.deepEqual(readAgentPreferences({ ...edgar, kind: 'human' }), { model: null, provider: null, skills: [] });
  assert.deepEqual(readAgentPreferences({ kind: 'agentic', modelPreference: 4, providerPreference: 'toString', preferredSkills: ['', ' tdd ', 3] }), { model: null, provider: null, skills: ['tdd'] });
});

test('the model a runtime reports is compared with the one shown', () => {
  assert.equal(reportedModel({ model: 'gpt-5' }), 'gpt-5');
  assert.equal(reportedModel({ models: { currentModelId: 'x' } }), 'x');
  assert.equal(reportedModel(undefined), null);
  assert.equal(isSameModel('opus', 'claude-opus-5-6'), true);
  assert.equal(isSameModel('gpt-5-mini', 'gpt-5'), false);
  assert.equal(isSameModel('gpt-5', null), true);
});
