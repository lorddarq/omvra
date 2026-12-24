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

test('Claude publishes no model list, so only a stated Claude preference is passed on', () => {
  const stated = chooseModel({ assignee: edgar, profile: claude, observation: { models: [] } });
  assert.deepEqual([stated.selected, codes(stated)], ['claude-opus-5-6', []]);
  const unstated = chooseModel({ assignee: { ...edgar, providerPreference: undefined }, profile: claude, observation: { models: [] } });
  assert.deepEqual([unstated.selected, unstated.effective, codes(unstated)], [null, 'sonnet', ['ACP_PERSONA_MODEL_UNAVAILABLE']]);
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
