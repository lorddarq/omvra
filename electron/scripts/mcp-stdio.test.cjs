const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const Store = require('electron-store');
const { claimWorkspace } = require('../services/workspace-owner.cjs');
const { moveWorkspace, openMovedWorkspace, workspacePaths } = require('../services/workspace-move.cjs');

const script = path.join(__dirname, 'mcp-stdio.cjs');

function ask(appData, requests) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [script], { env: { ...process.env, NODE_ENV: 'development', OMVRA_APP_DATA_PATH: appData, OMVRA_STORE_NAME: 'made-up' } });
    let output = '';
    let errors = '';
    child.stdout.on('data', chunk => { output += chunk; });
    child.stderr.on('data', chunk => { errors += chunk; });
    child.once('error', reject);
    child.once('exit', code => (code === 0 ? resolve(output.trim().split('\n').filter(Boolean).map(line => JSON.parse(line))) : reject(new Error(errors))));
    child.stdin.end(requests.map(request => `${JSON.stringify(request)}\n`).join(''));
  });
}

async function withWorkspace(port, run) {
  const appData = fs.mkdtempSync(path.join(os.tmpdir(), 'omvra-stdio-'));
  const directory = path.join(appData, 'Omvra');
  fs.mkdirSync(directory);
  const paths = workspacePaths({ directory, name: 'made-up' });
  fs.writeFileSync(paths.legacy, JSON.stringify({ omvra: {
    tasks: { v1: [{ id: 'task-1', title: 'Made up', status: 'open', __mcpRevision: 0 }] },
    statusColumns: { v1: [{ id: 'open', title: 'Open' }] },
    preferences: { v1: { mcpAgentAccessEnabled: true, mcpCapabilityProfile: 'task_write', mcpBindHost: '127.0.0.1', mcpPort: port, mcpAccessToken: 'made-up-token', mcpAccessTokenIssuedAt: new Date().toISOString() } },
  } }));
  moveWorkspace(paths);
  try { await run({ appData, paths }); } finally { fs.rmSync(appData, { recursive: true, force: true }); }
}

const comment = { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'tasks.add_comment', arguments: { taskId: 'task-1', comment: 'From the script', expectedRevision: 0 } } };

test('runs as the installed app runs it, without Electron modules', { timeout: 60_000 }, () => withWorkspace(1, async ({ appData, paths }) => {
  const child = spawn(require('electron'), [script], { env: { ...process.env, ELECTRON_RUN_AS_NODE: '1', OMVRA_DATA_FOLDER: path.join(appData, 'Omvra'), OMVRA_STORE_NAME: 'made-up' } });
  let output = '';
  child.stdout.on('data', chunk => { output += chunk; });
  child.stdin.end(`${JSON.stringify(comment)}\n`);
  await new Promise(resolve => child.once('exit', resolve));
  assert.equal(JSON.parse(output).error, undefined, output);
  const store = openMovedWorkspace(paths, { Store });
  assert.equal(store.get('omvra.tasks.v1')[0].__mcpRevision, 1);
  store.close();
}));

test('writes to the database itself while Omvra is closed', () => withWorkspace(1, async ({ appData, paths }) => {
  const [reply] = await ask(appData, [comment]);
  assert.equal(reply.error, undefined, JSON.stringify(reply));
  const store = openMovedWorkspace(paths, { Store });
  const [task] = store.get('omvra.tasks.v1');
  store.close();
  assert.equal(task.__mcpRevision, 1, JSON.stringify(reply));
  assert.match(JSON.stringify(task), /From the script/);
}));

test('hands requests to Omvra while it is open and writes nothing itself', async () => {
  const received = [];
  const server = http.createServer((request, response) => {
    let body = '';
    request.on('data', chunk => { body += chunk; });
    request.on('end', () => {
      received.push({ body: JSON.parse(body), authorization: request.headers.authorization, session: request.headers['mcp-session-id'] });
      response.setHeader('mcp-session-id', 'session-1');
      response.end(JSON.stringify({ jsonrpc: '2.0', id: JSON.parse(body).id, result: { from: 'app' } }));
    });
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  try {
    await withWorkspace(server.address().port, async ({ appData, paths }) => {
      const claim = claimWorkspace(paths.folder);
      const replies = await ask(appData, [comment, { ...comment, id: 2 }]);
      claim.release();
      assert.deepEqual(replies.map(reply => reply.result), [{ from: 'app' }, { from: 'app' }]);
      assert.deepEqual(received.map(item => item.session), [undefined, 'session-1']);
      assert.equal(received[0].authorization, 'Bearer made-up-token');
      const store = openMovedWorkspace(paths, { Store });
      assert.equal(store.get('omvra.tasks.v1')[0].__mcpRevision, 0);
      store.close();
    });
  } finally {
    server.close();
  }
});

test('says so when Omvra holds the workspace but does not answer', () => withWorkspace(1, async ({ appData, paths }) => {
  const claim = claimWorkspace(paths.folder);
  const [reply] = await ask(appData, [comment]);
  claim.release();
  assert.equal(reply.id, 1);
  assert.match(reply.error.message, /could not answer/);
}));
