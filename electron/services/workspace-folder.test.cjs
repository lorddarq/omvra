const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createWorkspaceFolderService } = require('./workspace-folder.cjs');
const { withLocalAttachmentPaths } = require('./workspace-attachments.cjs');
const { registerAttachmentIpcHandlers } = require('../ipc/attachments.cjs');

const quiet = { warn() {}, error() {}, log() {} };

/** One computer: its own app data and its own live workspace. */
function computer(root, name, { tasks = [], ...options } = {}) {
  const dataFolder = path.join(root, name);
  const live = path.join(dataFolder, 'omvra-store');
  fs.mkdirSync(live, { recursive: true });
  fs.writeFileSync(path.join(live, 'workspace-v1.sqlite'), `live data of ${name}`);
  const values = {
    'omvra.tasks.v1': tasks,
    'omvra.swimlanes.v1': [{ id: 'p', name: 'Project', repositoryFolder: '/Users/someone/secret-project' }],
    'omvra.preferences.v1': { mcpAccessToken: 'secret-token' },
    'omvra.agentRuntimeProfiles.v1': [{ id: 'claude', executablePath: '/Applications/secret-app' }],
  };
  const store = {
    get: key => structuredClone(values[key]),
    set: (key, value) => { values[key] = value; },
    path: path.join(dataFolder, 'omvra-store.json'),
    getUsage: () => ({ workspaceBytes: 1000 }),
  };
  const folder = createWorkspaceFolderService({ store, dataFolder, logger: quiet, ...options });
  const attach = reference => store.set('omvra.tasks.v1', [...store.get('omvra.tasks.v1'), { id: `t${Math.random()}`, attachments: [{ id: 'a', name: 'Brief.PDF', path: reference }] }]);
  return { attach, dataFolder, folder, live, store };
}

function setUp(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'omvra-folder-'));
  t.after(() => {
    fs.chmodSync(root, 0o700);
    for (const entry of fs.readdirSync(root)) fs.chmodSync(path.join(root, entry), 0o700);
    fs.rmSync(root, { recursive: true, force: true });
  });
  const shared = path.join(root, 'Shared');
  fs.mkdirSync(shared);
  const file = path.join(root, 'Brief.PDF');
  fs.writeFileSync(file, 'the brief');
  return { root, shared, file };
}

function listFiles(folder) {
  return fs.readdirSync(folder, { recursive: true, withFileTypes: true }).filter(entry => entry.isFile()).map(entry => path.join(entry.parentPath, entry.name)).sort();
}

const snapshotOf = folder => listFiles(folder).map(file => [file, fs.readFileSync(file, 'utf8')]);

test('linking an empty folder sets up a workspace in it and remembers it on this computer', async t => {
  const { root, shared } = setUp(t);
  fs.writeFileSync(path.join(shared, '.DS_Store'), 'x');
  const mac = computer(root, 'mac');
  assert.equal((await mac.folder.check(shared)).state, 'empty');
  assert.deepEqual(fs.readdirSync(shared), ['.DS_Store'], 'checking changes nothing');

  const linked = await mac.folder.link({ path: shared });
  assert.equal(linked.ok, true);
  assert.equal(linked.status.state, 'linked');
  assert.equal(linked.backupPath, null);
  const description = JSON.parse(fs.readFileSync(path.join(shared, 'workspace.json'), 'utf8'));
  assert.equal(description.kind, 'omvra-workspace');
  assert.equal(description.formatVersion, 1);
  assert.equal(description.encryption, null);

  const restarted = createWorkspaceFolderService({ store: mac.store, dataFolder: mac.dataFolder, enabled: false, logger: quiet });
  assert.equal((await restarted.status()).state, 'linked', 'a linked folder keeps working without the switch');

  const moved = `${shared}-moved`;
  fs.renameSync(shared, moved);
  assert.equal((await mac.folder.status()).state, 'not-found');
  const found = await mac.folder.link({ path: moved });
  assert.equal(found.moved, true, 'the same workspace in a new place is found again');
  assert.equal(found.status.path, moved);
  assert.equal(found.status.state, 'linked');

  const other = path.join(path.dirname(shared), 'other');
  fs.mkdirSync(other);
  assert.equal((await mac.folder.link({ path: other })).code, 'ALREADY_LINKED', 'another workspace needs an unlink first');
});

test('linking an existing workspace asks first, and backs up this computer before it links', async t => {
  const { root, shared } = setUp(t);
  await computer(root, 'first').folder.link({ path: shared });
  const before = snapshotOf(shared);
  const second = computer(root, 'second', { tasks: [{ id: 'mine', title: 'Only here' }] });

  const asked = await second.folder.link({ path: shared });
  assert.equal(asked.code, 'CONFIRM_REPLACE');
  assert.equal((await second.folder.status()).state, 'not-linked');
  assert.deepEqual(listFiles(second.live).map(file => path.basename(file)), ['workspace-v1.sqlite'], 'asking changes nothing');
  assert.equal((await second.folder.link({ path: shared, replaceWorkspaceId: 'another-workspace' })).code, 'CONFIRM_REPLACE');

  const linked = await second.folder.link({ path: shared, replaceWorkspaceId: asked.workspaceId });
  assert.equal(linked.ok, true);
  assert.equal(linked.status.loadPending, true);
  const backup = JSON.parse(fs.readFileSync(linked.backupPath, 'utf8'));
  assert.equal(path.dirname(linked.backupPath), second.live);
  assert.deepEqual(backup.tasks, [{ id: 'mine', title: 'Only here' }]);
  assert.equal(fs.statSync(linked.backupPath).mode & 0o777, 0o600);
  assert.deepEqual(second.store.get('omvra.tasks.v1'), [{ id: 'mine', title: 'Only here' }]);
  assert.deepEqual(snapshotOf(shared), before, 'the folder is unchanged');
});

test('a failed backup links nothing', async t => {
  const { root, shared } = setUp(t);
  await computer(root, 'first').folder.link({ path: shared });
  const second = computer(root, 'second', { now: () => new Date('2026-01-01T00:00:00Z') });
  fs.writeFileSync(path.join(second.live, 'before-link-2026-01-01T00-00-00-000Z.json'), 'in the way');
  const { workspaceId } = await second.folder.check(shared);
  const result = await second.folder.link({ path: shared, replaceWorkspaceId: workspaceId });
  assert.equal(result.ok, false);
  assert.equal((await second.folder.status()).state, 'not-linked');
});

test('a wrong folder is refused with its reason and left as it was', async t => {
  const { root, shared, file } = setUp(t);
  const mac = computer(root, 'mac');
  await mac.folder.link({ path: shared });
  await mac.folder.unlink();
  const other = path.join(root, 'Photos');
  fs.mkdirSync(other);
  fs.writeFileSync(path.join(other, 'cat.jpg'), 'cat');
  const nested = path.join(shared, 'copies', 'nested');
  fs.mkdirSync(nested);
  const broken = path.join(root, 'Broken');
  fs.mkdirSync(broken);
  fs.writeFileSync(path.join(broken, 'workspace.json'), '{"kind":');
  const downloading = path.join(root, 'Downloading');
  fs.mkdirSync(downloading);
  fs.writeFileSync(path.join(downloading, '.workspace.json.icloud'), 'placeholder');
  const insideData = path.join(mac.live, 'chosen');
  fs.mkdirSync(insideData);
  const alias = path.join(root, 'Alias');
  fs.symlinkSync(insideData, alias);

  const cases = { [other]: 'not-empty', [file]: 'not-a-folder', [path.join(root, 'gone')]: 'not-found', [nested]: 'inside-workspace', [broken]: 'damaged', [downloading]: 'downloading', [insideData]: 'app-data', [alias]: 'app-data', [mac.dataFolder]: 'app-data', [root]: 'app-data', relative: 'not-found' };
  for (const [folder, expected] of Object.entries(cases)) {
    const result = await mac.folder.link({ path: folder });
    assert.equal(result.code, expected, folder);
    assert.ok(result.message, `${expected} has a message`);
  }
  assert.deepEqual(fs.readdirSync(other), ['cat.jpg']);
  assert.deepEqual(fs.readdirSync(insideData), []);
});

test('a read-only folder and a full disk are refused', { skip: process.platform === 'win32' || process.getuid?.() === 0 }, async t => {
  const { root, shared } = setUp(t);
  const mac = computer(root, 'mac');
  fs.chmodSync(shared, 0o500);
  assert.equal((await mac.folder.link({ path: shared })).code, 'read-only');
  fs.chmodSync(shared, 0o700);
  mac.store.getUsage = () => ({ workspaceBytes: Number.MAX_SAFE_INTEGER });
  assert.equal((await mac.folder.link({ path: shared })).code, 'not-enough-space');
  assert.deepEqual(fs.readdirSync(shared), []);
});

test('a newer format can be read but is never written to', async t => {
  const { root, shared, file } = setUp(t);
  const mac = computer(root, 'mac');
  fs.writeFileSync(path.join(shared, 'workspace.json'), JSON.stringify({ kind: 'omvra-workspace', formatVersion: 9, id: 'future', later: true }));
  const before = snapshotOf(shared);
  const { workspaceId } = await mac.folder.check(shared);
  assert.equal((await mac.folder.link({ path: shared, replaceWorkspaceId: workspaceId })).status.state, 'newer');
  mac.attach((await mac.folder.addAttachment(file)).reference);
  assert.equal((await mac.folder.status()).state, 'newer');
  assert.deepEqual(snapshotOf(shared), before);
});

test('an attachment opens on a second computer after linking', async t => {
  const { root, shared, file } = setUp(t);
  const first = computer(root, 'first');
  const { reference, size } = await first.folder.addAttachment(file);
  assert.match(reference, /^attachments\/[0-9a-f]{64}\.pdf$/);
  assert.equal(size, 9);
  assert.equal((await first.folder.addAttachment(file)).reference, reference, 'the same content is stored once');
  first.attach(reference);
  await first.folder.link({ path: shared });
  fs.rmSync(file);

  const second = computer(root, 'second');
  second.attach(reference);
  assert.equal((await second.folder.findAttachment(reference)).exists, false);
  const { workspaceId } = await second.folder.check(shared);
  await second.folder.link({ path: shared, replaceWorkspaceId: workspaceId });
  assert.equal((await second.folder.findAttachment(reference)).exists, true);

  const { handlers, shown } = attachmentHandlers(second);
  assert.deepEqual(await handlers['attachments/reveal'](null, reference), { success: true });
  assert.equal(fs.readFileSync(shown[0], 'utf8'), 'the brief');
  assert.ok(shown[0].startsWith(second.live), 'it opens the copy on this computer');
  const [seen] = withLocalAttachmentPaths(second.store.get('omvra.tasks.v1')[0], second.store).attachments;
  assert.equal(seen.localPath, shown[0], 'an agent gets a path it can open');
});

test('a changed file and a planted link in the folder are never used', async t => {
  const { root, shared, file } = setUp(t);
  const first = computer(root, 'first');
  const { reference } = await first.folder.addAttachment(file);
  first.attach(reference);
  await first.folder.link({ path: shared });
  fs.rmSync(path.join(first.live, reference));
  fs.writeFileSync(path.join(shared, reference), 'something else');
  await assert.rejects(first.folder.openableAttachment(reference), { code: 'ATTACHMENT_DAMAGED' });
  fs.rmSync(path.join(shared, reference));
  fs.symlinkSync(file, path.join(shared, reference));
  await assert.rejects(first.folder.openableAttachment(reference), { code: 'ATTACHMENT_MISSING' });
  assert.deepEqual(fs.readdirSync(path.join(first.live, 'attachments')), [], 'no partial copy is left');
});

test('when the folder disappears, work continues here and catches up when it returns', async t => {
  const { root, shared, file } = setUp(t);
  const mac = computer(root, 'mac');
  await mac.folder.link({ path: shared });
  const away = path.join(root, 'Away');
  fs.renameSync(shared, away);

  const status = await mac.folder.status();
  assert.equal(status.state, 'not-found');
  assert.match(status.message, /still saved on this computer/);
  const { reference } = await mac.folder.addAttachment(file);
  mac.attach(reference);
  assert.equal(fs.readFileSync(await mac.folder.openableAttachment(reference), 'utf8'), 'the brief');
  await mac.folder.status();
  assert.equal(fs.existsSync(shared), false, 'the missing folder is not made again');

  fs.renameSync(away, shared);
  assert.equal((await mac.folder.status()).state, 'linked');
  assert.equal(fs.readFileSync(path.join(shared, reference), 'utf8'), 'the brief');

  fs.writeFileSync(path.join(shared, 'workspace.json'), JSON.stringify({ kind: 'omvra-workspace', formatVersion: 1, id: 'other' }));
  assert.equal((await mac.folder.status()).state, 'different-workspace');
});

test('unlinking keeps the workspace and the folder, and first copies files that are only there', async t => {
  const { root, shared, file } = setUp(t);
  const mac = computer(root, 'mac');
  const { reference } = await mac.folder.addAttachment(file);
  mac.attach(reference);
  await mac.folder.link({ path: shared });
  const folderBefore = snapshotOf(shared);
  const tasksBefore = mac.store.get('omvra.tasks.v1');
  fs.rmSync(path.join(mac.live, reference));

  const parked = path.join(root, 'Parked');
  fs.renameSync(shared, parked);
  const refused = await mac.folder.unlink();
  assert.equal(refused.code, 'ATTACHMENTS_LEFT');
  assert.equal(refused.count, 1);
  assert.equal((await mac.folder.status()).state, 'not-found', 'it is still linked');
  fs.renameSync(parked, shared);

  assert.equal((await mac.folder.unlink()).status.state, 'not-linked');
  assert.deepEqual(snapshotOf(shared), folderBefore);
  assert.deepEqual(mac.store.get('omvra.tasks.v1'), tasksBefore);
  assert.equal(fs.readFileSync(path.join(mac.live, 'workspace-v1.sqlite'), 'utf8'), 'live data of mac');
  assert.equal(fs.readFileSync(path.join(mac.live, reference), 'utf8'), 'the brief');
});

test('the folder holds no live database, token, sign-in, app path or project path', async t => {
  const { root, shared, file } = setUp(t);
  const mac = computer(root, 'mac');
  mac.attach((await mac.folder.addAttachment(file)).reference);
  mac.attach('/Users/someone/private.txt');
  await mac.folder.link({ path: shared });
  await mac.folder.status();
  const files = listFiles(shared);
  assert.deepEqual(files.map(name => path.relative(shared, name).replace(/[0-9a-f]{64}/, 'HASH')), ['attachments/HASH.pdf', 'workspace.json']);
  const text = files.map(name => fs.readFileSync(name, 'utf8')).join('\n');
  for (const secret of ['secret', 'someone', mac.dataFolder, 'live data']) assert.equal(text.includes(secret), false, secret);
});

test('linking is off until it is switched on', async t => {
  const { root, shared } = setUp(t);
  assert.equal((await computer(root, 'mac', { enabled: false }).folder.link({ path: shared })).code, 'NOT_AVAILABLE');
  assert.deepEqual(fs.readdirSync(shared), []);
});

function attachmentHandlers(mac, response = 0) {
  const handlers = {};
  const shown = [];
  const asked = [];
  registerAttachmentIpcHandlers({
    ipcMain: { handle: (name, handler) => { handlers[name] = handler; } }, fs, attachments: mac.folder,
    dialog: { showMessageBox: async options => { asked.push(options); return { response }; } },
    shell: { showItemInFolder: file => shown.push(file) },
  });
  return { asked, handlers, shown };
}

test('files above 25 MB ask before they are copied', async t => {
  const { root, file } = setUp(t);
  const mac = computer(root, 'mac');
  const small = attachmentHandlers(mac);
  assert.equal((await small.handlers['attachments/embed'](null, file)).success, true);
  assert.equal(small.asked.length, 0);
  const large = path.join(root, 'large.mov');
  fs.writeFileSync(large, '');
  fs.truncateSync(large, 26 * 1024 * 1024);
  assert.deepEqual(await attachmentHandlers(mac, 0).handlers['attachments/embed'](null, large), { success: false, linked: true });
  assert.deepEqual(await attachmentHandlers(mac, 2).handlers['attachments/embed'](null, large), { success: false, canceled: true });
  assert.equal((await attachmentHandlers(mac, 1).handlers['attachments/embed'](null, large)).success, true);
  assert.deepEqual(await small.handlers['attachments/embed'](null, root), { success: false, linked: true });
});
