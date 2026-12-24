const test = require('node:test');
const assert = require('node:assert/strict');
const { fromPortable, toPortable } = require('./workspace-portable.cjs');
const { WORKSPACE_KEYS } = require('../services/workspace-keys.cjs');

const local = {
  'omvra.tasks.v1': [{ id: 't', title: 'Task', repositoryFolder: '/Users/a/task', later: 1 }, { id: 'u', title: 'Plain' }],
  'omvra.swimlanes.v1': [{ id: 'p', name: 'Project', repositoryFolder: '/Users/a/project' }],
  'omvra.people.v1': [{ id: 'x' }],
  'omvra.preferences.v1': { mcpAccessToken: 'token' },
  'omvra.agentRuntimeProfiles.v1': [{ executablePath: '/bin/agent' }],
  'omvra.mcp.audit.v1': [{ taskId: 't' }],
};

test('a copy leaves out settings, logs and folder paths, and keeps unknown fields', () => {
  const copy = toPortable(local, WORKSPACE_KEYS);
  assert.deepEqual(copy, {
    'omvra.tasks.v1': [{ id: 't', title: 'Task', later: 1, needsFolder: true }, { id: 'u', title: 'Plain' }],
    'omvra.swimlanes.v1': [{ id: 'p', name: 'Project', needsFolder: true }],
    'omvra.people.v1': [{ id: 'x' }],
  });
  assert.equal(local['omvra.swimlanes.v1'][0].repositoryFolder, '/Users/a/project');
});

test('a copy gets the folders of this computer back, and asks for the ones it does not know', () => {
  const copy = toPortable(local, WORKSPACE_KEYS);
  const loaded = fromPortable(copy, { 'omvra.swimlanes.v1': [{ id: 'p', repositoryFolder: '/Users/b/project' }] });
  assert.deepEqual(loaded['omvra.swimlanes.v1'], [{ id: 'p', name: 'Project', repositoryFolder: '/Users/b/project' }]);
  assert.equal(loaded['omvra.tasks.v1'][0].needsFolder, true);
  assert.deepEqual(fromPortable(copy, local)['omvra.tasks.v1'], local['omvra.tasks.v1']);
});
