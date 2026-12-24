// Opens every main screen, settings page and common dialog of the real built app on a
// temporary workspace of made-up data. For each one it saves a screenshot, the names of
// all visible controls, and text whose APCA contrast is low. It never opens a real workspace.
//
//   npm run build && npx electron scripts/design-language/capture-app.cjs <output folder> [--dark] [--built] [--only=kanban,updates]
//   --only limits the run to some views, plus `updates`, `settings` and `onboarding`, so parts can run side by side.
//   node scripts/design-language/compare-captures.cjs <before folder> <after folder>
const { app, BrowserWindow, dialog, nativeTheme } = require('electron');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const args = process.argv.slice(process.argv.findIndex(item => item.endsWith('capture-app.cjs')) + 1);
const dark = args.includes('--dark');
const only = args.find(item => item.startsWith('--only='))?.slice(7).split(',');
const wanted = part => !only || only.includes(part.toLowerCase());
const out = args.find(item => !item.startsWith('--'));
if (!out) { console.error('Give an output folder.'); process.exit(1); }
fs.mkdirSync(out, { recursive: true });

const appData = fs.mkdtempSync(path.join(os.tmpdir(), 'omvra-design-check-'));
const userData = path.join(appData, 'Omvra');
fs.mkdirSync(userData, { recursive: true });
const day = offset => new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10);
const element = (id, type, title, x, y, extra = {}) => ({ id, type, title, x, y, ...extra });
const task = (index, status, extra = {}) => ({
  id: `task-${index}`, title: `Made-up task ${index}`, status, size: 'm', complexity: 'medium',
  notes: `Plan the **made-up** work.\n\n- [x] First step\n- [ ] Second step`, priority: ['low', 'normal', 'moderate', 'urgent'][index % 4],
  blocked: index === 3, projectIds: [index % 2 ? '1' : '2'], swimlaneId: index % 2 ? '1' : '2', project: index % 2 ? 'Website' : 'Mobile app',
  startDate: day(index * 2 - 4), endDate: day(index * 2 + 3), assigneeId: index % 2 ? 'p1' : 'a1', milestoneId: index < 5 ? 'm1' : undefined,
  dependencyIds: index === 3 ? ['task-1'] : [], timeEntries: [], attachments: [], __mcpRevision: 1,
  comments: [{ id: `c-${index}`, author: 'You', content: 'A made-up comment.', createdAt: '2026-01-01T00:00:00.000Z' }], ...extra,
});
// Two made-up skill folders that share one skill, and one folder that is gone.
const skillFolder = (name, skills) => {
  for (const skill of skills) { fs.mkdirSync(path.join(appData, name, skill), { recursive: true }); fs.writeFileSync(path.join(appData, name, skill, 'SKILL.md'), `# ${skill} from ${name}`); }
  return { root: path.join(appData, name), source: 'omvra-configured' };
};
const skillRoots = [skillFolder('team-skills', ['house-style', 'release-notes', 'review']), skillFolder('my-skills', ['review', 'travel-plan']), { root: path.join(appData, 'moved-away'), source: 'omvra-configured' }];
fs.writeFileSync(path.join(userData, 'omvra-store-dev.json'), JSON.stringify({ omvra: {
  tasks: { v1: ['open', 'in-progress', 'under-review', 'done', 'open', 'in-progress', 'open', 'under-review'].map((status, index) => task(index, status)) },
  swimlanes: { v1: [{ id: '1', name: 'Website', color: '#3b82f6' }, { id: '2', name: 'Mobile app', color: '#1f8a3b' }] },
  people: { v1: [{ id: 'p1', name: 'Alex Example', role: 'Designer', kind: 'human' }, { id: 'a1', name: 'Helper', role: 'Agent', kind: 'agentic', agentInstructions: 'Be careful.' }] },
  milestones: { v1: [{ id: 'm1', title: 'Made-up milestone', projectIds: ['1', '2'], startDate: day(-5), endDate: day(20), notes: 'Notes', color: '#f59e0b', linkedTaskIds: ['task-1', 'task-2'] }] },
  goals: { v1: [{ id: 'g1', title: 'Made-up goal', color: '#2563eb', updatedAt: '2026-01-01T00:00:00.000Z', projectless: true, elements: [
    element('e1', 'goal', 'Made-up goal', 420, 60, { body: 'What good looks like.' }), element('e2', 'agent', 'Helper', 420, 240, { assigneeId: 'a1' }),
    element('e3', 'condition', 'Good enough?', 420, 420), element('e4', 'deliverable', 'Report', 700, 420),
  ] }] },
  preferences: { v1: { skillRoots, appearance: dark ? 'dark' : 'light' } },
  onboarding: { v1: { version: 2, status: 'dismissed' } },
} }));

// A covered window must keep drawing, or the pictures show an earlier moment.
app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');
app.setPath('appData', appData);
// --built shows the files from `npm run build` even when the development server is running.
if (args.includes('--built')) app.on('browser-window-created', (_event, window) => { window.loadURL = () => Promise.reject(new Error('Showing the build.')); });
// Started from this script, Electron takes scripts/ for the app and cannot find Omvra's own skills.
app.getAppPath = () => path.resolve(__dirname, '../..');
dialog.showErrorBox = (title, message) => console.log('[error box]', title, message);
dialog.showMessageBoxSync = () => 1;
process.on('exit', () => fs.rmSync(appData, { recursive: true, force: true }));
require('../../electron/main.cjs');

// Runs in the page. Lists visible controls and measures text against the colour behind it.
function inspect() {
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = 1;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  const cache = new Map();
  const rgba = color => {
    if (!cache.has(color)) { context.clearRect(0, 0, 1, 1); context.fillStyle = color; context.fillRect(0, 0, 1, 1); const d = context.getImageData(0, 0, 1, 1).data; cache.set(color, [d[0], d[1], d[2], d[3] / 255]); }
    return cache.get(color);
  };
  const over = (top, bottom) => top.slice(0, 3).map((value, index) => value * top[3] + bottom[index] * (1 - top[3]));
  const luminance = ([r, g, b]) => { const y = 0.2126729 * (r / 255) ** 2.4 + 0.7151522 * (g / 255) ** 2.4 + 0.072175 * (b / 255) ** 2.4; return y > 0.022 ? y : y + (0.022 - y) ** 1.414; };
  const apca = (text, back) => {
    const t = luminance(text); const b = luminance(back);
    if (Math.abs(b - t) < 0.0005) return 0;
    const contrast = b > t ? (b ** 0.56 - t ** 0.57) * 1.14 : (b ** 0.65 - t ** 0.62) * 1.14;
    return Math.abs(contrast) < 0.1 ? 0 : Math.round(Math.abs(contrast > 0 ? contrast - 0.027 : contrast + 0.027) * 100);
  };
  const visible = node => { const box = node.getBoundingClientRect(); return node.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && box.width > 1 && box.height > 1 && box.right > 0 && box.bottom > 0 && box.left < innerWidth; };
  const behind = node => {
    const layers = [];
    for (let item = node; item; item = item.parentElement) {
      const style = getComputedStyle(item);
      if (/url\(/.test(style.backgroundImage)) return null;
      const color = rgba(style.backgroundColor);
      if (color[3] > 0) layers.push(color);
      if (color[3] === 1) break;
    }
    return layers.reverse().reduce((base, layer) => over(layer, base), [255, 255, 255]);
  };
  const name = node => (node.getAttribute('aria-label') || node.textContent.trim() || node.getAttribute('placeholder') || node.labels?.[0]?.textContent.trim() || node.title || node.id || '?').replace(/\s+/g, ' ').slice(0, 60);
  const controls = [...document.querySelectorAll('button,input,select,textarea,a[href],[role=button],[role=checkbox],[role=switch],[role=tab],[role=menuitem],[role=combobox]')]
    .filter(visible).map(node => name(node)).sort();
  const low = [];
  for (const node of document.querySelectorAll('body *')) {
    if (!visible(node) || node.closest('svg,[aria-hidden=true]')) continue;
    const own = [...node.childNodes].filter(item => item.nodeType === 3).map(item => item.textContent.trim()).join(' ').trim();
    if (!own) continue;
    const back = behind(node); if (!back) continue;
    const style = getComputedStyle(node);
    let opacity = 1; for (let item = node; item; item = item.parentElement) opacity *= Number(getComputedStyle(item).opacity);
    const ink = rgba(style.color); const level = apca(over([ink[0], ink[1], ink[2], ink[3] * opacity], back), back);
    const disabled = Boolean(node.closest(':disabled,[aria-disabled=true],[data-disabled]'));
    if (level < (disabled ? 30 : 60)) low.push({ text: own.slice(0, 40), level, disabled, size: style.fontSize, color: style.color, className: String(node.className).slice(0, 90) });
  }
  const fonts = [...new Set([...document.querySelectorAll('button,input,textarea,p,h1,h2,h3,div')].filter(visible).map(node => getComputedStyle(node).fontFamily.split(',')[0]))];
  return { controls, low, fonts, overflow: document.documentElement.scrollWidth > innerWidth };
}

// Runs in the page.
function drawStates(second) {
  const cross = '<svg viewBox="0 0 16 16" stroke="currentColor" stroke-width="1.5"><path d="M4 4l8 8M12 4l-8 8"/></svg>';
  const button = (label, look) => [label, extra => `<button class="omvra-button ${look}" ${extra}>${label}</button>`];
  const field = (label, look, tag = 'input') => [label, extra => tag === 'input' ? `<input class="omvra-field ${look}" style="width:8.5rem" placeholder="${label}" ${extra}>` : `<${tag} class="omvra-field ${look}" style="width:8.5rem;min-height:0" ${extra}>${tag === 'select' ? `<option>${label}</option>` : label}</${tag}>`];
  const rows = second ? [
    ['Tab, open', extra => `<button class="omvra-tab" data-state="active" ${extra}>Tab</button>`], ['Tab', extra => `<button class="omvra-tab" ${extra}>Tab</button>`],
    ['Icon', extra => `<button class="omvra-button omvra-button--ghost omvra-button--icon" aria-label="Icon" ${extra}>${cross}</button>`], ['Clear search', extra => `<button class="omvra-button omvra-button--ghost omvra-button--icon-sm" aria-label="Clear" ${extra}>${cross}</button>`],
    ['Date step', extra => `<span class="omvra-date-nav"><button class="omvra-button omvra-button--icon" aria-label="Next" ${extra}>›</button></span>`], ['Date today', extra => `<span class="omvra-date-nav"><button class="omvra-button" ${extra}>Today</button></span>`],
    ['Radio off', extra => `<input type="radio" class="omvra-radio" ${extra}>`],
  ] : [
    button('Primary', 'omvra-button--solid omvra-button--primary'), button('Confirm', 'omvra-button--solid omvra-button--confirm'), button('Delete', 'omvra-button--solid omvra-button--destructive'),
    button('Soft delete', 'omvra-button--danger-subtle'), button('Tertiary', 'omvra-button--tertiary'), button('Secondary', 'omvra-button--secondary'), button('Ghost', 'omvra-button--ghost'), button('Link', 'omvra-button--link'), button('Add Task', 'omvra-button--create'),
    field('Input', ''), field('Search', 'omvra-field--search'), field('Textarea', 'omvra-field--textarea', 'textarea'), field('Select', 'omvra-field--select', 'select'), field('Filter', 'omvra-field--select omvra-field--filter', 'select'),
    ['Toggle on', extra => `<button class="omvra-toggle" data-state="checked" ${extra}><span class="omvra-toggle-thumb"></span></button>`], ['Toggle off', extra => `<button class="omvra-toggle" data-state="unchecked" ${extra}><span class="omvra-toggle-thumb"></span></button>`],
    ['Checkbox on', extra => `<input type="checkbox" checked class="omvra-checkbox" ${extra}>`], ['Checkbox off', extra => `<input type="checkbox" class="omvra-checkbox" ${extra}>`], ['Radio on', extra => `<input type="radio" checked class="omvra-radio" ${extra}>`],
    ['Menu item', extra => `<button class="omvra-menu-item" style="width:8rem" ${extra}>Menu item</button>`], ['Menu delete', extra => `<button class="omvra-menu-item" data-variant="destructive" style="width:8rem" ${extra}>Delete</button>`],
  ];
  const extras = `<div style="display:grid;grid-template-columns:22rem 11rem 17rem;gap:24px;align-items:start;margin:20px 14px">
    <table class="omvra-table"><thead><tr><th>Table header</th><th>Owner</th></tr></thead><tbody><tr><td>Row</td><td>Alex</td></tr><tr data-force="hover"><td>Row, hover</td><td>Helper</td></tr></tbody></table>
    <div class="omvra-menu" style="padding:4px"><button class="omvra-menu-item" style="width:100%">Edit</button><button class="omvra-menu-item" style="width:100%" data-force="hover">Copy</button><button class="omvra-menu-item" data-variant="destructive" style="width:100%">Delete</button></div>
    <div>${['success', 'error', 'warning', 'info'].map(type => `<div data-sonner-toast data-styled="true" data-type="${type}" style="position:static;display:flex;opacity:1;transform:none;margin-bottom:8px"><div data-icon><span class="omvra-toast-dot"></span></div><div data-content><div data-title>Toast: ${type}</div><div data-description>What happened</div></div></div>`).join('')}</div>
    <div><span class="omvra-label">Field label</span><span class="omvra-hint">Field hint</span></div></div>`;
  const states = [['Default', ''], ['Hover', 'data-force="hover"'], ['Pressed', 'data-force="active"'], ['Focus', 'data-force="focus"'], ['Invalid', 'aria-invalid="true"'], ['Read only', 'readonly'], ['Disabled', 'disabled']];
  const tones = ['neutral', 'info', 'positive', 'warning', 'danger'];
  const sheet = document.createElement('div');
  document.querySelector('#control-states')?.remove();
  sheet.id = 'control-states';
  sheet.style.cssText = 'position:fixed;inset:0;z-index:99999;overflow:auto;padding:16px;background:var(--omvra-color-surface-default);color:var(--omvra-color-text-body)';
  // Without transitions the picture is right even when the window is covered.
  sheet.innerHTML = `<style>#control-states * { transition: none !important; }</style><table style="border-spacing:14px 5px;border-collapse:separate"><tr><td></td>${states.map(([title]) => `<td class="omvra-label">${title}</td>`).join('').replace(/class="omvra-label"/g, '')}</tr>${rows.map(([title, draw]) => `<tr><td>${title}</td>${states.map(([, extra]) => `<td>${draw(extra)}</td>`).join('')}</tr>`).join('')}</table>
    ${second ? extras : `<div style="display:flex;align-items:center;gap:8px;margin:8px 14px">${tones.map(tone => `<span class="omvra-pill omvra-tone-${tone}">${tone}</span>`).join('')}${tones.map(tone => `<div class="omvra-notice omvra-tone-${tone}">Notice: ${tone}</div>`).join('')}</div>`}`;
  document.body.append(sheet);
}

const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
const report = {};
(async () => {
  await app.whenReady();
  while (!BrowserWindow.getAllWindows()[0]) await pause(50);
  const window = BrowserWindow.getAllWindows()[0];
  const page = window.webContents;
  page.on('console-message', event => { if (event.level === 'error') (report.errors ??= []).push(event.message.slice(0, 200)); });
  page.setBackgroundThrottling(false);
  window.unmaximize();
  window.setContentSize(1440, 900);
  const js = code => page.executeJavaScript(code, true);
  for (let attempt = 0; attempt < 200 && !(await js('Boolean(document.querySelector(".app-sidebar [aria-label=\\"Settings\\"]"))').catch(() => false)); attempt += 1) await pause(50);
  if ((await js(`document.documentElement.classList.contains('dark')`)) !== dark) (report.errors ??= []).push('the saved appearance is not used');
  await pause(1200);
  const shoot = async name => {
    await pause(450);
    fs.writeFileSync(path.join(out, `${name}.png`), (await page.capturePage()).toPNG());
    report[name] = await js(`(${inspect})()`);
  };
  const press = selector => js(`(() => { const node = ${selector}; if (!node) return false; node.scrollIntoView?.({ block: 'center' }); node.click(); return true; })()`);
  const byLabel = label => `document.querySelector('[aria-label=${JSON.stringify(label)}]')`;
  const byText = text => `[...document.querySelectorAll('button')].find(item => item.checkVisibility() && item.textContent.trim() === ${JSON.stringify(text)})`;
  const close = async () => { for (let count = 0; count < 3; count += 1) { page.sendInputEvent({ type: 'keyDown', keyCode: 'Escape' }); page.sendInputEvent({ type: 'keyUp', keyCode: 'Escape' }); await pause(250); } };
  const problem = text => (report.errors ??= []).push(text);
  const escape = async () => { page.sendInputEvent({ type: 'keyDown', keyCode: 'Escape' }); page.sendInputEvent({ type: 'keyUp', keyCode: 'Escape' }); await pause(350); };
  // Opens a dialog with the keyboard on its button, and checks that focus goes in, Escape closes it and focus comes back.
  const open = async (name, selector, inside) => {
    await js(`(${selector})?.focus()`);
    if (!(await press(selector))) { (report.missing ??= []).push(name); return; }
    await pause(500);
    const layers = `document.querySelectorAll('[role=dialog],[role=alertdialog]').length`;
    if (!(await js(`Boolean(document.activeElement?.closest('[role=dialog],[role=alertdialog]'))`))) problem(`${name}: focus did not move into the dialog`);
    await shoot(name);
    const before = await js(layers);
    if (inside) await inside();
    await escape();
    if ((await js(layers)) >= before) problem(`${name}: Escape did not close it`);
    else if (!(await js(`document.activeElement === (${selector})`))) problem(`${name}: focus did not return to its button`);
  };

  await press(byLabel('Collapse sidebar'));
  await shoot('sidebar-collapsed');
  await press(byLabel('Expand sidebar'));

  for (const view of await js(`[...document.querySelectorAll('.app-sidebar-group button:not([aria-haspopup])')].map(item => item.getAttribute('aria-label'))`)) {
    if (!wanted(view)) continue;
    await press(byLabel(view));
    await pause(900);
    const name = `view-${view.toLowerCase()}`;
    await shoot(name);
    if (/kanban/i.test(view)) {
      // Searching must work, not only look right.
      await js(`document.querySelector('.kanban-toolbar input[type=search]')?.focus()`);
      await page.insertText('task 3');
      await pause(500);
      const cards = await js(`document.querySelectorAll('.kanban-task-card-ui').length`);
      if (cards !== 1) (report.errors ??= []).push(`Searching the board for "task 3" shows ${cards} cards instead of 1`);
      await js(`document.querySelector('.kanban-toolbar input[type=search]')?.select()`);
      page.delete();
      await pause(500);
      await open('dialog-task-edit', byLabel('Edit task'), async () => { await js(`document.querySelector('[role=dialog] textarea')?.scrollIntoView({ block: 'center' })`); await shoot('task-description'); if (await press(`document.querySelector('[aria-label^="Contributors:"]')`)) { await shoot('contributors'); await escape(); } else (report.missing ??= []).push('contributors'); });
      await open('dialog-task-details', `document.querySelector('.kanban-task-card-ui')`);
      await open('dialog-column', `document.querySelector('.kanban-column-header-ui .omvra-button--link')`, () => open('dialog-column-delete', byText('Delete')));
      await open('dialog-column-new', byLabel('Add board'));
      await open('dialog-task-new', `document.querySelector('.kanban-column-shell .omvra-button--create')`);
    }
    if (/timeline/i.test(view)) await open('dialog-project', byLabel('Add project'));
    if (/calendar/i.test(view)) {
      const key = async keyCode => { page.sendInputEvent({ type: 'keyDown', keyCode }); page.sendInputEvent({ type: 'keyUp', keyCode }); await pause(250); };
      const iso = offset => js(`(() => { const date = new Date(); date.setDate(date.getDate() + ${offset}); return [date.getFullYear(), date.getMonth() + 1, date.getDate()].map(part => String(part).padStart(2, '0')).join('-'); })()`);
      const focusedDay = () => js(`document.activeElement?.dataset.day`);
      const saved = await js(`window.electron.storeGet('omvra.tasks.v1')`);
      const setTasks = async tasks => { await js(`window.electron.storeSet('omvra.tasks.v1', ${JSON.stringify(tasks)})`); await pause(900); };
      const today = await iso(0);
      const same = { startDate: today, endDate: today };
      const crowd = [
        ...saved,
        ...Array.from({ length: 7 }, (_, index) => task(20 + index, ['open', 'in-progress', 'under-review'][index % 3], { ...same, title: `Same-day task ${index + 1} with a title that needs more than one line` })),
        task(30, 'in-progress', { title: 'Three weeks of work', startDate: await iso(-10), endDate: await iso(11) }),
        task(31, 'open', { title: 'No dates', startDate: undefined, endDate: undefined }),
      ];
      await setTasks(crowd);
      await shoot('calendar-week-crowded');
      await open('calendar-task-details', `document.querySelector('.calendar-card')`);
      await open('calendar-add-task', `document.querySelector('.calendar-week-day[data-today] .calendar-week-add')`, async () => {
        const dates = await js(`[...document.querySelectorAll('[role=dialog] input[type=date]')].map(item => item.value)`);
        if (dates.length !== 2 || dates.some(value => value !== today)) problem(`calendar: a new task gets the dates ${JSON.stringify(dates)}`);
      });
      // With no project and no assignee the Timeline cannot show it, so neither can the calendar.
      await press(`document.querySelector('.calendar-week-day[data-today] .calendar-week-add')`);
      await pause(500);
      await page.insertText('Homeless task');
      await pause(200);
      await press(byText('Create'));
      await pause(700);
      if (!(await js(`document.querySelector('[data-sonner-toast]')?.textContent.includes('It needs dates')`))) problem('calendar: a new task that is not shown is not explained');
      await shoot('calendar-task-not-shown');
      await js(`document.querySelector('.kanban-toolbar input[type=search]').focus()`);
      await page.insertText('same-day');
      await pause(400);
      await shoot('calendar-week-filtered');
      const matches = await js(`document.querySelectorAll('.calendar-card, .calendar-bar').length`);
      if (matches !== 7) problem(`calendar: searching for "same-day" shows ${matches} tasks instead of 7`);
      await page.insertText(' nothing');
      await pause(400);
      await shoot('calendar-week-no-match');
      await js(`document.querySelector('.kanban-toolbar input[type=search]').select()`);
      page.delete();
      await js(`document.querySelector('[aria-label="Calendar view"]').focus()`);
      await key('Space'); await key('Down'); await key('Return');
      await shoot('calendar-month');
      if (await js(`document.body.textContent.includes('No dates')`)) problem('calendar: shows a task without dates');
      if (!(await js(`Boolean(document.querySelector('.calendar-bar[data-continues-before][data-continues-after]'))`))) problem('calendar: a task over three weeks does not continue on both sides');
      if (await press(`document.querySelector('[data-today] .calendar-month-more')`)) {
        await shoot('calendar-day-list');
        const listed = await js(`document.querySelectorAll('.calendar-day-list li').length`);
        const named = Number((await js(`document.querySelector('[data-day="${today}"]').getAttribute('aria-label')`)).match(/(\d+) tasks?$/)?.[1]);
        if (listed !== named) problem(`calendar: the day list has ${listed} tasks, the day says ${named}`);
        await escape();
        if (!(await focusedDay())) problem('calendar: focus did not return to the day');
      } else (report.missing ??= []).push('calendar-day-list');
      await js(`document.querySelector('[data-day="${today}"]').focus()`);
      await key('Right');
      if ((await focusedDay()) !== await iso(1)) problem(`calendar: Right went to ${await focusedDay()}`);
      await key('Down'); await key('Down'); await key('Down'); await key('Down'); await key('Down'); await key('Down');
      if ((await focusedDay()) !== await iso(43)) problem(`calendar: moving down six weeks went to ${await focusedDay()}`);
      await key('PageUp');
      await key('Return');
      await shoot('calendar-month-keyboard');
      await escape();
      const state = await js(`window.electron.storeGet('omvra_viewstate_calendar')`);
      if (state?.mode !== 'month' || !state?.date) problem(`calendar: saved ${JSON.stringify(state)}`);
      await press(byText('Today'));
      await pause(300);
      if ((await js(`window.electron.storeGet('omvra_viewstate_calendar')`)).date !== '') problem('calendar: Today did not clear the saved day');
      window.setContentSize(1024, 640);
      await shoot('calendar-month-small');
      await js(`document.querySelector('[aria-label="Calendar view"]').focus()`);
      await key('Space'); await key('Up'); await key('Return');
      if (!(await js(`Boolean(document.querySelector('.calendar-week'))`))) problem(`calendar: did not go back to the week, focus is on ${await js(`document.activeElement?.outerHTML.slice(0, 200)`)}`);
      await shoot('calendar-week-small');
      await js(`document.querySelector('[aria-label="Calendar view"]').focus()`);
      await key('Space'); await key('Down'); await key('Return');
      window.setContentSize(1440, 900);
      await setTasks([]);
      await shoot('calendar-month-empty');
      await setTasks(saved);
    }
    if (/goal|workflow/i.test(view)) {
      await press(`[...document.querySelectorAll('button')].find(item => item.textContent.trim() === 'Made-up goal')`);
      await shoot('goal-open');
      await press(`document.querySelector('.goals-view [role=group][aria-label*="Helper"]')`);
      await pause(400);
      const skillLines = () => js(`[...document.querySelectorAll('[id^=goal-skill-]')].flatMap(input => [...input.closest('section').querySelectorAll('li')]).map(item => item.innerText.replace(/\\n+/g, ' | '))`);
      for (const skill of ['House style', 'process-modeler', 'nowhere-skill']) {
        await js(`document.querySelector('[id^=goal-skill-]')?.focus()`);
        await page.insertText(skill);
        page.sendInputEvent({ type: 'keyDown', keyCode: 'Return' }); page.sendInputEvent({ type: 'char', keyCode: 'Return' }); page.sendInputEvent({ type: 'keyUp', keyCode: 'Return' });
        await pause(200);
      }
      await pause(1200);
      await js(`document.querySelector('[id^=goal-skill-]')?.scrollIntoView({ block: 'center' })`);
      await shoot('goal-skills');
      const lines = await skillLines();
      if (!/house-style.*your folder .team-skills/.test(lines[0]) || !/process-modeler.*From Omvra.*not in your skill folders/.test(lines[1]) || !/nowhere-skill.*Not found/.test(lines[2])) problem(`goal: required skills show ${JSON.stringify(lines)}`);
      const savedSkills = (await js(`window.electron.storeGet('omvra.goals.v1')`))[0].elements.find(item => item.id === 'e2').requiredSkills;
      if (JSON.stringify(savedSkills) !== '[{"skillId":"house-style"},{"skillId":"process-modeler"},{"skillId":"nowhere-skill"}]') problem(`goal: saved required skills ${JSON.stringify(savedSkills)}`);
      await open('dialog-goal-new', byText('New goal'));
    }
    if (/milestone|roadmap/i.test(view)) {
      await open('dialog-milestone', `[...document.querySelectorAll('button')].find(item => /^(add|new|create) milestone$/i.test(item.textContent.trim()) || /^(add|new|create) milestone$/i.test(item.getAttribute('aria-label') || ''))`);
      await press(`[...document.querySelectorAll('button')].find(item => item.textContent.includes('Made-up milestone'))`);
      await pause(500);
      await shoot('dialog-milestone-details');
      await press(byLabel('Milestone actions'));
      await pause(200);
      if (await press(`[...document.querySelectorAll('[role=menuitem]')].find(item => item.checkVisibility() && item.textContent.trim().endsWith('Start work'))`)) { await pause(500); await shoot('milestone-start-work'); await escape(); } else (report.missing ??= []).push('milestone-start-work');
      await press(byLabel('Milestone actions'));
      await pause(200);
      await press(`[...document.querySelectorAll('button,[role=menuitem]')].find(item => item.checkVisibility() && /edit$/i.test(item.textContent.trim()) && item.closest('[role=dialog]'))`);
      await pause(700);
      await shoot('milestone-editor');
      await open('milestone-link-tasks', byText('Link tasks'), async () => { await js(`[...document.querySelectorAll('[data-slot=popover-content] input[type=checkbox]')].slice(0, 2).forEach(item => item.click())`); await shoot('milestone-link-tasks-selected'); });
      await open('milestone-delete', byText('Delete'));
      // Type a goal, then change the same milestone from outside: the typing must stay.
      await js(`(() => { const field = document.querySelector('#milestone-notes'); Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(field, 'My own typing'); field.dispatchEvent(new Event('input', { bubbles: true })); })()`);
      await js(`(async () => { const saved = await window.electron.storeGet('omvra.milestones.v1'); await window.electron.storeSet('omvra.milestones.v1', saved.map(item => ({ ...item, notes: 'Their text', title: 'Renamed elsewhere' }))); })()`);
      await pause(900);
      await shoot('milestone-changed-elsewhere');
      if ((await js(`document.querySelector('#milestone-notes')?.value`)) !== 'My own typing') problem('milestone editor: a change made elsewhere replaced the typing');
      if (!(await js(`Boolean([...document.querySelectorAll('[role=alert]')].find(item => item.textContent.includes('changed elsewhere')))`))) problem('milestone editor: a change made elsewhere is not shown');
      // Saving keeps the typing and what someone else changed.
      await press(byText('Update'));
      await pause(900);
      const stored = await js(`window.electron.storeGet('omvra.milestones.v1').then(items => items[0])`);
      if (stored?.notes !== 'My own typing' || stored?.title !== 'Renamed elsewhere') problem(`milestone editor: saved ${JSON.stringify([stored?.title, stored?.notes])}`);
      await close();
    }
  }
  if (wanted('onboarding')) {
    await js(`window.dispatchEvent(new Event('omvra:replay-onboarding'))`);
    await pause(900);
    for (let step = 1; step < 20; step += 1) {
      await pause(1500);
      await shoot(`onboarding-${step}`);
      if (!(await press(`[...document.querySelectorAll('[role=dialog] button')].find(item => item.checkVisibility() && /^(take a tour|next)/i.test(item.textContent.trim()))`))) break;
    }
    await close();
  }
  const update = { version: '9.9.9', releaseName: 'Made up', releaseNotes: '- First change\n- Second change', releaseDate: null, isPrerelease: true };
  if (wanted('updates')) for (const state of [{ status: 'available' }, { status: 'downloading', progressPercent: 54 }, { status: 'error', error: 'Made-up network failure' }, { status: 'downloaded', progressPercent: 100 }]) {
    page.send('updates/state-changed', { supported: true, packaged: true, channel: 'rc', update, progressPercent: null, error: null, requiresBackup: true, lastCheckedAt: null, ...state });
    await shoot(`update-${state.status}`);
    if (state.status === 'available') { await press(byText('Update now')); await shoot('update-backup'); }
  }
  page.send('updates/state-changed', { supported: false, packaged: false, channel: 'rc', status: 'idle', update: null, progressPercent: null, error: null, requiresBackup: false, lastCheckedAt: null });
  let tabs = [];
  if (wanted('settings')) {
  await press(byLabel('Settings'));
  await pause(800);
  tabs = await js(`[...document.querySelectorAll('nav:not(.app-sidebar) button, [role=dialog] nav a, [data-settings-nav] button')].filter(item => item.checkVisibility()).map(item => item.textContent.trim())`);
  await shoot('settings');
  for (const tab of tabs) {
    await press(`[...document.querySelectorAll('nav:not(.app-sidebar) button, [role=dialog] nav a, [data-settings-nav] button')].find(item => item.textContent.trim() === ${JSON.stringify(tab)})`);
    await shoot(`settings-${tab.replace(/^[a-z0-9-]+(?=[A-Z])/, '').toLowerCase().replace(/[^a-z]+/g, '-')}`);
  }
  // The look changes at once, is saved, and reaches Electron, which colors the title bar.
  await press(`[...document.querySelectorAll('nav:not(.app-sidebar) button, [role=dialog] nav a, [data-settings-nav] button')].find(item => item.textContent.trim().endsWith('General'))`);
  await pause(400);
  const choose = async value => { await js(`(() => { const field = document.querySelector('#appearance'); field.value = '${value}'; field.dispatchEvent(new Event('change', { bubbles: true })); })()`); await pause(700); return JSON.stringify([await js(`document.documentElement.classList.contains('dark')`), nativeTheme.themeSource, (await js(`window.electron.storeGet('omvra.preferences.v1')`)).appearance]); };
  const start = dark ? 'dark' : 'light';
  for (const [value, expected] of [[dark ? 'light' : 'dark', [!dark, dark ? 'light' : 'dark', dark ? 'light' : 'dark']], ['system', null], [start, [dark, start, start]]]) {
    const actual = await choose(value);
    if (expected ? actual !== JSON.stringify(expected) : !actual.includes('"system","system"')) problem(`appearance: choosing ${value} gives ${actual}`);
    if (expected?.[0] === !dark) await shoot('settings-other-look');
  }
  // Skill folders: reorder, switch off and remove, with the keyboard focus kept.
  await press(`[...document.querySelectorAll('nav:not(.app-sidebar) button, [role=dialog] nav a, [data-settings-nav] button')].find(item => item.textContent.trim().endsWith('Workflows'))`);
  await pause(500);
  const savedRoots = async () => { await pause(400); return (await js(`window.electron.storeGet('omvra.preferences.v1')`)).skillRoots.map(item => path.basename(item.root) + (item.enabled === false ? ' off' : '')).join(', '); };
  const expectRoots = async (step, expected) => { const actual = await savedRoots(); if (actual !== expected) problem(`skill folders: after ${step} saved "${actual}"`); };
  await js(`document.querySelector('[aria-label="Skill folders, in the order Omvra looks"] details').open = true`);
  await js(`document.querySelector('#skill-folders-heading')?.scrollIntoView({ block: 'start' })`);
  await shoot('settings-skill-folders');
  const folderText = await js(`document.querySelector('#skill-folders-heading')?.closest('section').innerText`);
  for (const text of ['3 skills', '2 skills', 'Folder not found']) if (!folderText?.includes(text)) problem(`skill folders: "${text}" is not shown`);
  await js(`${byLabel('Move my-skills up')}?.focus()`);
  await press(byLabel('Move my-skills up'));
  await expectRoots('moving up', 'my-skills, team-skills, moved-away');
  if ((await js(`document.activeElement?.getAttribute('aria-label')`)) !== 'Move my-skills down') problem('skill folders: moving to the top lost the focus');
  await press(byLabel('Use team-skills'));
  await expectRoots('switching off', 'my-skills, team-skills off, moved-away');
  await press(byLabel('Remove moved-away from the list'));
  await expectRoots('removing', 'my-skills, team-skills off');
  await js(`(() => { const field = document.querySelector('#skill-fallback'); field.value = 'stop'; field.dispatchEvent(new Event('change', { bubbles: true })); })()`);
  await pause(400);
  if ((await js(`window.electron.storeGet('omvra.preferences.v1')`)).skillFallback !== 'stop') problem('skill folders: the fallback choice was not saved');
  await shoot('settings-skill-folders-changed');
  // Adding goes through the system's folder window, answered here with a made-up folder.
  dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [skillFolder('new-skills', ['first']).root] });
  await press(`document.querySelector('#skill-folders-heading').closest('section').querySelector('.omvra-button--tertiary')`);
  await expectRoots('adding', 'my-skills, team-skills off, new-skills');
  skillFolder('new-skills', ['second']);
  await press(byText('Check again'));
  await pause(400);
  const added = await js(`document.querySelector('[data-root$="new-skills"]')?.innerText`);
  if (!added?.includes('2 skills')) problem(`skill folders: after checking again the new folder shows ${JSON.stringify(added)}`);
  await close();
  window.setContentSize(1024, 640);
  await press(`document.querySelectorAll('.view-toggle-button')[1]`);
  await pause(900);
  await shoot('small-window');

  // Every shared control in every state, drawn with the app's own styles. Chromium holds the
  // hover, pressed and focus states, so the picture shows the real rules.
  window.setContentSize(1280, 1000);
  page.debugger.attach();
  await page.debugger.sendCommand('DOM.enable');
  await page.debugger.sendCommand('CSS.enable');
  // People who ask for less motion must not get moving controls.
  await page.debugger.sendCommand('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  report.stillMoving = await js(`[...document.querySelectorAll('.omvra-button,.omvra-field,.omvra-toggle,.omvra-checkbox')].filter(node => getComputedStyle(node).transitionDuration.split(',').some(time => parseFloat(time) > 0.01)).map(node => node.className + ' ' + getComputedStyle(node).transition)`);
  await page.debugger.sendCommand('Emulation.setEmulatedMedia', { features: [] });
  for (const [name, second] of [['control-states', false], ['control-states-2', true]]) {
    await js(`(${drawStates})(${second})`);
    const { root } = await page.debugger.sendCommand('DOM.getDocument', { depth: 0 });
    for (const [state, classes] of [['hover', ['hover']], ['active', ['hover', 'active']], ['focus', ['focus', 'focus-visible']]]) {
      const { nodeIds } = await page.debugger.sendCommand('DOM.querySelectorAll', { nodeId: root.nodeId, selector: `#control-states [data-force=${state}]` });
      for (const nodeId of nodeIds) await page.debugger.sendCommand('CSS.forcePseudoState', { nodeId, forcedPseudoClasses: classes });
    }
    await shoot(name);
  }
  }
  report.requests = await js(`performance.getEntriesByType('resource').map(item => item.name).filter(item => /^https?:/.test(item) && !item.startsWith('http://localhost:5173/'))`);
  report.loadedFonts = await js(`[...document.fonts].filter(item => item.status === 'loaded').map(item => item.family)`);
  fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify(report, null, 1));
  const screens = Object.keys(report).filter(key => report[key]?.controls);
  console.log(JSON.stringify({ screens: screens.length, missing: report.missing, errors: report.errors, requests: report.requests, stillMoving: report.stillMoving, loadedFonts: report.loadedFonts, lowContrast: screens.reduce((sum, key) => sum + report[key].low.length, 0), tabs }, null, 1));
  app.exit(0);
})().catch(error => { console.error('FAILED', error); app.exit(1); });
