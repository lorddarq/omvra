// Plants a marker in everything that must stay on one computer, shares the made-up
// workspace through the real services, and searches every file in the shared folder.
//
//   node scripts/workspace-storage/leak-search.cjs
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { gunzipSync } = require('node:zlib');
const Store = require('electron-store');
const { openWorkspace } = require('../../electron/services/workspace-open.cjs');
const { createWorkspaceFolderService } = require('../../electron/services/workspace-folder.cjs');
const { createWorkspaceSyncService } = require('../../electron/services/workspace-sync.cjs');
const { LOCAL_LOG_KEYS, SETTINGS_KEYS, WORKSPACE_KEYS } = require('../../electron/services/workspace-keys.cjs');

const quiet = { log() {}, warn() {}, error() {} };

(async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'omvra-leak-search-'));
  try {
    const directory = path.join(root, 'app');
    const shared = path.join(root, 'shared');
    [directory, shared].forEach(folder => fs.mkdirSync(folder));
    const { store, close } = openWorkspace({ Store, directory, name: 'omvra-store', allowMove: true, logger: quiet });
    const planted = {};
    const plant = name => (planted[name] = `LEAK-${Object.keys(planted).length}-${Math.random().toString(36).slice(2)}`);
    for (const key of [...SETTINGS_KEYS, ...LOCAL_LOG_KEYS]) {
      store.set(key, key === 'omvra.preferences.v1'
        ? { mcpAccessToken: plant(`${key} token`), mcpBindHost: plant(`${key} host`), codexPath: plant(`${key} path`), futureField: plant(`${key} unknown field`), autoArchivePolicy: { mode: 'days', days: 30 } }
        : LOCAL_LOG_KEYS.includes(key) ? [{ id: 'x', text: plant(key) }] : { value: plant(key) });
    }
    const home = os.homedir();
    store.setMany({
      'omvra.tasks.v1': [{ id: 't', title: 'CONTROL-shared-title', swimlaneId: 'p', repositoryFolder: `/work/${plant('task project folder')}`, attachments: [{ id: 'a', path: `${home}/notes.md` }] }],
      'omvra.swimlanes.v1': [{ id: 'p', name: 'Made up', repositoryFolder: `/work/${plant('project folder')}` }],
    });
    planted['home folder path'] = home;
    const folder = createWorkspaceFolderService({ store, dataFolder: directory, logger: quiet });
    const sync = createWorkspaceSyncService({ store, carrier: folder.carrier, computerName: 'Made-up Mac', logger: quiet });
    await folder.link({ path: shared });
    await sync.linkChanged({ created: true });
    store.set('omvra.tasks.v1', store.get('omvra.tasks.v1').map(task => ({ ...task, notes: 'second copy' })));
    await sync.publishNow();
    sync.stop();
    const files = fs.readdirSync(shared, { recursive: true, withFileTypes: true }).filter(item => item.isFile()).map(item => path.join(item.parentPath, item.name));
    const text = files.map(file => { const bytes = fs.readFileSync(file); return `${file.slice(shared.length)}\n${bytes.toString('latin1')}\n${file.endsWith('.omvra') ? gunzipSync(bytes) : ''}`; }).join('\n');
    const copies = files.filter(file => file.endsWith('.omvra')).map(file => JSON.parse(gunzipSync(fs.readFileSync(file))));
    const found = Object.entries(planted).filter(([, marker]) => text.includes(marker)).map(([name]) => name);
    const unexpectedKeys = [...new Set(copies.flatMap(copy => Object.keys(copy.values)))].filter(key => !WORKSPACE_KEYS.includes(key));
    const result = { files: files.length, copies: copies.length, planted: Object.keys(planted).length, controlFound: text.includes('CONTROL-shared-title'), found, unexpectedKeys, sharedPreferences: Object.keys(copies.at(-1).values['omvra.workspaceSettings.v1'] || {}) };
    console.log(JSON.stringify(result, null, 2));
    if (!result.controlFound || copies.length < 2 || found.length || unexpectedKeys.length) process.exitCode = 1;
    close();
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
})();
