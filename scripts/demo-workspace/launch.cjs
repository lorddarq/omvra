// Opens Omvra on a made-up workspace for recording the tutorials. It never opens your real
// workspace: the demo has its own folder and its own port, and the two can run together.
//
//   npm run build && npx electron scripts/demo-workspace/launch.cjs --clip=getting-started-with-omvra
//
//   --clip=<script name>  start where that clip starts        --shot=1  for its opening shot
//   --scene=<name>        choose a scene yourself             --list    show clips and scenes
//   --keep                carry on with the last demo instead of making it again
//   --dark                dark mode                           --size=1440x900
//   --folder=<path>       where the demo lives                --port=47931
//   --pictures=<path>     save a picture of each view, then quit
const { app, BrowserWindow, dialog } = require('electron');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { CLIPS, SCENES, buildFiles, buildWorkspace } = require('./data.cjs');

const option = name => process.argv.find(item => item.startsWith(`--${name}=`))?.slice(name.length + 3);
const has = name => process.argv.includes(`--${name}`);
const stop = message => { console.error(message); process.exit(1); };
const root = path.resolve(__dirname, '../..');

if (has('list')) {
  console.log(['Scenes', ...Object.entries(SCENES).map(([name, text]) => `  ${name.padEnd(12)}${text}`), '', 'Clips', ...Object.entries(CLIPS).map(([name, clip]) => `  ${name}  →  ${clip.scene}${clip.first ? ` (shot 1: ${clip.first})` : ''}`)].join('\n'));
  process.exit(0);
}
const clip = option('clip');
if (clip && !CLIPS[clip]) stop(`There is no clip “${clip}”. Use --list to see them.`);
const scene = option('scene') || (clip ? (option('shot') === '1' && CLIPS[clip].first) || CLIPS[clip].scene : 'full');
if (!SCENES[scene]) stop(`There is no scene “${scene}”. Use --list to see them.`);
// Each script says whether its screens are finished.
const script = clip && path.join(root, 'videoscripts', `${clip}.md`);
const status = script && fs.existsSync(script) && fs.readFileSync(script, 'utf8').match(/^\*\*Recording status:\*\* (.+)$/m)?.[1];
if (!fs.existsSync(path.join(root, 'dist/index.html'))) stop('Run npm run build first.');
const port = Number(option('port') || 47931);
if (!Number.isInteger(port) || port < 1024 || port > 65535) stop('--port must be between 1024 and 65535.');

// A shared folder keeps your user name out of the paths on screen.
const folder = path.resolve(option('folder') || (process.platform === 'darwin' ? '/Users/Shared/Omvra Demo' : path.join(app.getPath('temp'), 'Omvra Demo')));
const marker = path.join(folder, '.omvra-demo');
const appData = path.join(folder, 'App data');
const userData = path.join(appData, 'Omvra');
const exists = fs.existsSync(folder);
if (exists && !fs.existsSync(marker) && fs.readdirSync(folder).length > 0) stop(`“${folder}” has files that are not from the demo. Nothing was changed. Choose another --folder.`);
if (exists && isOpen()) stop('A demo is already open. Close it first.');
if (has('keep') && !fs.existsSync(path.join(userData, 'omvra-store-dev.json'))) stop('There is no demo to carry on with. Leave out --keep.');
if (!has('keep')) makeDemo();
fs.writeFileSync(marker, String(process.pid));

/** The marker holds the process that opened the demo last. */
function isOpen() {
  const pid = Number(fs.existsSync(marker) && fs.readFileSync(marker, 'utf8'));
  if (!pid || pid === process.pid) return false;
  try { return /electron/i.test(execFileSync('/bin/ps', ['-p', String(pid), '-o', 'command='], { encoding: 'utf8' })); } catch { return false; }
}
function makeDemo() {
  fs.mkdirSync(folder, { recursive: true });
  fs.writeFileSync(marker, '');
  for (const name of ['App data', 'Website refresh', 'Sample files', 'Skills', 'Tools']) fs.rmSync(path.join(folder, name), { recursive: true, force: true });
  for (const [name, text] of Object.entries(buildFiles(folder, port))) { const file = path.join(folder, name); fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, text); }
  fs.writeFileSync(path.join(folder, 'Website refresh/.omvra-demo-project'), '');
  const agentPath = path.join(folder, 'Tools/demo-agent');
  fs.mkdirSync(path.dirname(agentPath), { recursive: true });
  // Electron runs the agent as plain Node, so it does not matter which Node is installed.
  const quote = value => `'${value.replaceAll("'", "'\\''")}'`;
  fs.writeFileSync(agentPath, `#!/bin/sh\nELECTRON_RUN_AS_NODE=1 exec ${quote(process.execPath)} ${quote(path.join(__dirname, 'demo-agent.cjs'))}\n`, { mode: 0o755 });
  fs.mkdirSync(userData, { recursive: true });
  fs.writeFileSync(path.join(userData, 'omvra-store-dev.json'), JSON.stringify({ omvra: buildWorkspace(scene, { folder, port, dark: has('dark'), agentPath }) }));
}

app.setPath('appData', appData);
// Shows the files from `npm run build`, even when the development server is running.
app.on('browser-window-created', (_event, window) => { window.loadURL = () => Promise.reject(new Error('Showing the build.')); });
// Started from this script, Electron takes scripts/ for the app and cannot find Omvra's own files.
app.getAppPath = () => root;
const pictures = option('pictures');
if (pictures) { app.commandLine.appendSwitch('disable-backgrounding-occluded-windows'); dialog.showMessageBoxSync = () => 1; }
require('../../electron/main.cjs');

const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
app.whenReady().then(async () => {
  while (!BrowserWindow.getAllWindows()[0]) await pause(50);
  const window = BrowserWindow.getAllWindows()[0];
  const [width, height] = (option('size') || '1440x900').split('x').map(Number);
  window.unmaximize();
  window.setContentSize(width || 1440, height || 900);
  window.center();
  console.log(`Demo ready. Scene: ${scene}${has('keep') ? ' (carried on)' : ''}. Folder: ${folder}`);
  if (status) console.log(`Recording status: ${status}`);
  if (!pictures) return;
  fs.mkdirSync(pictures, { recursive: true });
  const page = window.webContents;
  page.setBackgroundThrottling(false);
  const js = code => page.executeJavaScript(code, true);
  const save = async name => fs.writeFileSync(path.join(pictures, `${name}.png`), (await page.capturePage()).toPNG());
  await pause(3500);
  await save('00-start');
  const views = await js(`[...document.querySelectorAll('.app-sidebar-group button:not([aria-haspopup])')].map(item => item.getAttribute('aria-label'))`);
  for (const [index, view] of views.entries()) {
    await js(`document.querySelector('.app-sidebar [aria-label=${JSON.stringify(view)}]')?.click()`);
    await pause(1500);
    await save(`${String(index + 1).padStart(2, '0')}-${view.toLowerCase()}`);
  }
  app.quit();
});
