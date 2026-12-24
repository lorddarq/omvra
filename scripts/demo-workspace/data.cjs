// Made-up workspace for recording the tutorials in videoscripts/. Dates follow the day it is made.
// The names match the scripts, so change both together.
const DAY = 86400000;
const pad = value => String(value).padStart(2, '0');
/** A calendar day in local time, `offset` days from today. */
const day = offset => { const date = new Date(); date.setHours(12, 0, 0, 0); date.setDate(date.getDate() + offset); return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`; };
const at = (offset, hours = 0) => new Date(Date.now() + offset * DAY + hours * 3600000).toISOString();

const SCENES = {
  'first-run': 'An empty workspace that opens on the welcome screen.',
  basics: 'Two projects and a few tasks. No people, no agents and no connections.',
  unplanned: 'Everything, but Prepare launch checklist has no project and no dates yet.',
  'no-agent': 'Everything, but the Build assistant profile is not there yet.',
  connect: 'Everything, but no agent app is connected over ACP or MCP.',
  full: 'The whole demo: projects, people, agents, past sessions, a milestone at risk and a workflow.',
};

// Which scene each clip starts from. `first` is for clips whose opening shot shows the finished result.
const CLIPS = {
  'getting-started-with-omvra': { scene: 'first-run', first: 'full' },
  'creating-and-assigning-your-first-task': { scene: 'basics', first: 'full' },
  'organizing-work-with-kanban-projects-and-milestones': { scene: 'full' },
  'adding-task-details-dependencies-and-context': { scene: 'full' },
  'planning-work-on-the-timeline': { scene: 'unplanned', first: 'full' },
  'moving-and-resizing-timeline-tasks': { scene: 'full' },
  'understanding-timeline-projects-and-visibility': { scene: 'full' },
  'planning-work-in-the-calendar': { scene: 'full' },
  'fixing-a-task-missing-from-the-timeline': { scene: 'full' },
  'checking-project-health-and-sharing-a-report': { scene: 'full' },
  'balancing-work-across-people': { scene: 'full' },
  'creating-agent-profiles-instructions-and-skills': { scene: 'no-agent', first: 'full' },
  'connecting-agent-runtimes-through-acp': { scene: 'connect' },
  'assigning-work-to-an-agent': { scene: 'full' },
  'starting-supervising-and-continuing-agent-work': { scene: 'full' },
  'completing-agent-work-and-requesting-human-review': { scene: 'full' },
  'building-and-running-workflows': { scene: 'full' },
  'using-mcp-with-coding-agents': { scene: 'connect' },
  'securing-and-troubleshooting-mcp-access': { scene: 'full' },
  'backing-up-workspace-and-replaying-onboarding': { scene: 'full' },
  'restoring-your-workspace-and-managing-updates': { scene: 'basics' },
};

const WEBSITE = 'demo-website', LAUNCH = 'demo-launch', HELP = 'demo-help';
const PROJECT_NAMES = { [WEBSITE]: 'Website refresh', [LAUNCH]: 'Product launch', [HELP]: 'Help center' };
const RUNTIME = 'demo-agent';
// As in src/app/constants/swimlanes.ts. Only the sample backup needs them.
const STATUS_COLUMNS = [
  { id: 'open', title: 'Open', color: '#06b6d4', loadClassification: 'open-tasks', roadmapStage: 'not-started' },
  { id: 'in-progress', title: 'In Progress', color: '#3b82f6', loadClassification: 'in-progress', roadmapStage: 'in-progress' },
  { id: 'under-review', title: 'Under Review', color: '#ec4899', loadClassification: 'in-review', roadmapStage: 'in-review' },
  { id: 'done', title: 'Done', color: '#a855f7', loadClassification: 'none', roadmapStage: 'complete' },
];

const task = (id, title, status, project, start, end, extra = {}) => ({
  id, title, status, size: 'm', complexity: 'medium', priority: 'normal', notes: '', __mcpRevision: 1, createdAt: at(-30),
  ...(project ? { projectIds: [project], swimlaneId: project, project: PROJECT_NAMES[project] } : { projectIds: [] }),
  ...(start === null ? {} : { startDate: day(start), endDate: day(end) }),
  dependencyIds: [], timeEntries: [], attachments: [], comments: [], ...extra,
});
const time = (id, actor, hours, offset, note) => ({ id: `time-${id}`, minutes: hours * 60, actor, loggedAt: at(offset), note });
const logged = (...entries) => ({ timeEntries: entries, timeSpentMinutes: entries.reduce((sum, entry) => sum + entry.minutes, 0) });
const comment = (id, author, content, offset) => ({ id: `comment-${id}`, author, content, createdAt: at(offset) });
const file = (id, name, folder) => { const path = `${folder}/${name}`; return { id: `file-${id}`, name, path, uri: `file://${encodeURI(path)}`, addedAt: at(-3) }; };

const BUILD_ASSISTANT = {
  id: 'demo-build', name: 'Build assistant', role: 'Front-end engineer', kind: 'agentic', color: '#0ea5e9', providerPreference: 'claude', modelPreference: 'claude-sonnet-5-6',
  preferredSkills: ['launch-copy', 'accessibility-check'], availableForSubagentDelegation: false,
  agentInstructions: 'Work in small steps and say what you are about to change. Prefer the simplest solution that meets the request. Ask when the scope is unclear.',
  agentOperationalInstructions: '1. Read the task, its comments and its context history.\n2. Change only files in the project folder.\n3. Check the result at a phone and a desktop width.\n4. Hand back a list of changed files, the checks you ran and any open questions.',
};

const LAUNCH_CHECKLIST_NOTES = 'Everything that must be true before we announce.\n\nDone when:\n\n- [x] Owner named for each step\n- [ ] Rollback steps written\n- [ ] Support team briefed\n- [ ] Announcement approved';

function people() {
  return [
    { id: 'demo-alex', name: 'Alex Morgan', role: 'Product designer', kind: 'human', color: '#f97316' },
    { id: 'demo-priya', name: 'Priya Shah', role: 'Developer', kind: 'human', color: '#8b5cf6' },
    { id: 'demo-sam', name: 'Sam Rivera', role: 'Marketing lead', kind: 'human', color: '#10b981' },
    { id: 'demo-jordan', name: 'Jordan Lee', role: 'Writer', kind: 'human', color: '#ec4899' },
    BUILD_ASSISTANT,
    { id: 'demo-review', name: 'Review assistant', role: 'Quality reviewer', kind: 'agentic', color: '#14b8a6', preferredSkills: ['accessibility-check'], availableForSubagentDelegation: true,
      agentInstructions: 'Look for what could go wrong. Separate facts from opinions.', agentOperationalInstructions: 'Check the result against the request. List each problem with where it is and how to see it.' },
    { id: 'demo-research', name: 'Research assistant', role: 'Researcher', kind: 'agentic', color: '#6366f1', availableForSubagentDelegation: true,
      agentInstructions: 'Prefer primary sources and give a date for each one.', agentOperationalInstructions: 'Hand back a short summary first, then the sources.' },
  ];
}

function tasks(folder) {
  const site = `${folder}/Website refresh`;
  const papers = `${folder}/Sample files`;
  return [
    // Website refresh goes well.
    task('demo-outline', 'Draft homepage outline', 'in-progress', WEBSITE, -3, 4, { assigneeId: 'demo-alex', milestoneId: 'demo-homepage', priority: 'moderate', notes: 'Outline the headline, three benefits and a contact section.', ...logged(time('outline', 'demo-alex', 3, -1)) }),
    task('demo-feedback', 'Collect homepage feedback', 'open', WEBSITE, 5, 8, { assigneeId: 'demo-alex', milestoneId: 'demo-homepage', size: 's', dependencyIds: ['demo-outline'], notes: 'Ask five customers what they expect to find first. Write down their words, not a summary.' }),
    task('demo-empty', 'Add empty-state guidance', 'open', WEBSITE, 0, 3, { assigneeId: 'demo-build', milestoneId: 'demo-homepage', priority: 'moderate', notes: 'People who open an empty project list do not know what to do next.\n\nIn scope: the empty project list.\nOut of scope: other lists and the sign-up page.\n\nDone when:\n\n- [ ] The page says what a project is for, in one sentence\n- [ ] One button creates the first project\n- [ ] It reads well at a phone width' }),
    task('demo-navigation', 'Rebuild the navigation menu', 'under-review', WEBSITE, -8, -1, { endDate: day(1), assigneeId: 'demo-build', milestoneId: 'demo-homepage', size: 'l',
      notes: 'Make every page reachable in two steps.\n\nHandoff: changed navigation.html. The menu now has four groups in place of eleven links.\n\n- Checked at 390 and 1440 pixels wide\n- Checked with the keyboard only\n- Open question: should Pricing be in the first group?',
      attachments: [file('navigation', 'navigation.html', site)], comments: [comment('nav', 'Build assistant', 'Ready for review. Pricing is in the second group for now.', -1)], ...logged(time('nav', 'demo-build', 2, -2), time('nav-2', 'demo-priya', 1, -1)) }),
    task('demo-colors', 'Choose the color palette', 'done', WEBSITE, -20, -14, { completedAt: at(-14), assigneeId: 'demo-alex', milestoneId: 'demo-homepage', size: 's', complexity: 'routine', ...logged(time('colors', 'demo-alex', 5, -15)) }),
    task('demo-speed', 'Make the homepage load faster', 'done', WEBSITE, -15, -9, { completedAt: at(-9), assigneeId: 'demo-build', milestoneId: 'demo-homepage', complexity: 'hard', ...logged(time('speed', 'demo-build', 3, -10), time('speed-2', 'demo-priya', 4, -9)) }),
    task('demo-contact', 'Connect the contact form', 'in-progress', WEBSITE, -2, 6, { assigneeId: 'demo-priya', milestoneId: 'demo-homepage', size: 'l', complexity: 'hard', ...logged(time('contact', 'demo-priya', 6, -1)) }),
    // Product launch needs attention: one task is late and one ends after the milestone.
    task('demo-checklist', 'Prepare launch checklist', 'in-progress', LAUNCH, -1, 6, { assigneeId: 'demo-sam', milestoneId: 'demo-launch-day', size: 's', priority: 'urgent', notes: LAUNCH_CHECKLIST_NOTES, dependencyIds: ['demo-pricing'],
      attachments: [file('notes', 'Launch notes.txt', papers), file('old', 'Last year’s plan.txt', papers)],
      comments: [comment('list-1', 'Priya Shah', 'I can write the rollback steps once pricing is live.', -2), comment('list-2', 'Sam Rivera', 'Thanks. Support would like the text two days early.', -1)], ...logged(time('list', 'demo-sam', 2, -1)) }),
    task('demo-pricing', 'Publish the pricing page', 'in-progress', LAUNCH, -10, -2, { assigneeId: 'demo-priya', milestoneId: 'demo-launch-day', size: 'l', complexity: 'hard', priority: 'urgent', notes: 'Waiting for the final numbers.', ...logged(time('pricing', 'demo-priya', 9, -3)) }),
    task('demo-film', 'Record the product film', 'open', LAUNCH, 8, 17, { milestoneId: 'demo-launch-day', assigneeId: 'demo-jordan', size: 'l', notes: 'Two minutes, with captions.' }),
    task('demo-email', 'Write the announcement email', 'in-progress', LAUNCH, 0, 5, { milestoneId: 'demo-launch-day', assigneeId: 'demo-jordan', size: 's', ...logged(time('email', 'demo-jordan', 1, 0)) }),
    task('demo-research', 'Compare three similar launches', 'done', LAUNCH, -18, -12, { completedAt: at(-12), milestoneId: 'demo-launch-day', assigneeId: 'demo-research', size: 's', ...logged(time('research', 'demo-research', 1, -13)) }),
    task('demo-payments', 'Test payments end to end', 'open', LAUNCH, 1, 7, { milestoneId: 'demo-launch-day', assigneeId: 'demo-priya', complexity: 'hard', priority: 'urgent' }),
    // Help center has not started, and has work without an owner or dates.
    task('demo-articles', 'Write the first ten help articles', 'open', HELP, null, null, { assigneeId: 'demo-jordan', size: 'l', milestoneId: 'demo-help-live', notes: 'It has no dates yet, so it is not on the Timeline.' }),
    task('demo-search', 'Add search to the help center', 'open', HELP, 12, 20, { milestoneId: 'demo-help-live', size: 'm' }),
    task('demo-translate', 'Plan the translations', 'open', HELP, 15, 19, { milestoneId: 'demo-help-live', size: 's', complexity: 'routine', priority: 'low' }),
    task('demo-screens', 'Take new screenshots', 'open', HELP, 9, 11, { size: 'xs', complexity: 'routine', priority: 'low' }),
    // Together with the work above these make today a busy day in the month.
    ...['Update the team page', 'Check broken links', 'Book the launch room', 'Reply to partner questions'].map((title, index) => task(`demo-today-${index}`, title, index === 1 ? 'in-progress' : 'open', index < 2 ? WEBSITE : LAUNCH, 0, 0, { size: 'xs', complexity: 'routine', priority: 'low', ...(index === 0 ? {} : { assigneeId: ['demo-sam', 'demo-priya', 'demo-sam', 'demo-sam'][index] }) })),
  ];
}

const node = (id, type, title, x, y, extra = {}) => ({ id, type, title, x, y, width: type === 'goal' ? 250 : 220, height: type === 'goal' ? 104 : 90, status: 'draft', ...extra });
const link = (id, title, sourceId, targetId) => ({ id, type: 'connector', title, x: 0, y: 0, sourceId, targetId, sourceSide: 'right', targetSide: 'left' });
function goal() {
  return { id: 'demo-goal', title: 'Publish the launch page', color: '#2563eb', updatedAt: at(-1), projectBindings: [{ id: 'demo-binding', projectId: LAUNCH, role: 'primary' }], elements: [
    node('goal', 'goal', 'Publish the launch page', -335, -160, { body: 'A launch page that a person has approved.' }),
    node('write', 'agent', 'Write the page', -30, -160, { body: 'Draft the page from the launch notes.', assigneeId: 'demo-build', agentConfiguration: { version: 1, mode: 'existing', assigneeId: 'demo-build', instructions: 'Draft the launch page from the launch notes. Mark every claim that needs a source.' }, requiredSkills: [{ id: 'launch-copy' }] }),
    node('approve', 'approval-gate', 'Approve the page', -30, 0, { body: 'Sam reads the page before it is published.', policy: { acceptanceActor: 'human' } }),
    node('page', 'deliverable', 'Launch page', -30, 160, { body: 'The approved page, ready to publish.', deliverySpec: { outcomeKind: 'file', instructions: 'One page with headline, three benefits and a sign-up button.', format: 'HTML', acceptanceCriteria: ['Every claim has a source', 'It reads well at a phone width'] } }),
    link('l1', 'Write', 'goal', 'write'), { ...link('l2', 'Review', 'write', 'approve'), sourceSide: 'bottom', targetSide: 'top' }, { ...link('l3', 'Deliver', 'approve', 'page'), sourceSide: 'bottom', targetSide: 'top' },
  ] };
}

/** Past agent sessions. Omvra moves them into its history the first time it opens. */
function history() {
  const past = [['speed', 'demo-speed', 'closed', 'completed', -10, 48200], ['research', 'demo-research', 'closed', 'completed', -13, 21900], ['navigation', 'demo-navigation', 'closed', 'completed', -1, 63500]];
  const bindings = past.map(([id, taskId, state, turn, offset]) => ({
    schemaVersion: 1, id: `demo-session-${id}`, revision: 3, idempotencyKey: `demo-${id}`, runtimeProfileId: RUNTIME, state, capabilities: [],
    scope: { kind: 'task', taskId, executionAttemptId: `demo-attempt-${id}`, taskRevision: 1 }, createdAt: at(offset, -1), updatedAt: at(offset), lastObservedAt: at(offset), terminalReason: 'closed',
    turn: { schemaVersion: 1, id: `demo-turn-${id}`, state: turn, createdAt: at(offset, -1), startedAt: at(offset, -1), updatedAt: at(offset), finishedAt: at(offset) },
  }));
  const events = past.map(([id, , , , offset, tokens]) => ({
    schemaVersion: 1, id: `demo-usage-${id}`, bindingId: `demo-session-${id}`, runtimeProfileId: RUNTIME, sourceKind: 'usage', sourceProtocol: 'acp', nativeEventType: 'turn/usage', observedAt: at(offset),
    turnId: `demo-turn-${id}`, usage: { aggregation: 'cumulative', inputTokens: Math.round(tokens * 0.8), outputTokens: tokens - Math.round(tokens * 0.8), totalTokens: tokens },
  }));
  // Says which agent did the work, so its sessions and tokens are credited to it.
  const agents = { 'demo-research': 'demo-research' };
  const attempts = past.map(([id, taskId, , , offset]) => ({
    schemaVersion: 1, id: `demo-attempt-${id}`, taskId, contributionId: '', ordinal: 1, state: 'completed', createdAt: at(offset, -1), updatedAt: at(offset),
    sessionBindingId: `demo-session-${id}`, executionContract: { assigneeId: agents[taskId] || BUILD_ASSISTANT.id },
  }));
  return { bindings, events, attempts };
}

const context = (id, taskId, kind, summary, actor, provenance, offset) => ({ schemaVersion: 1, id: `demo-context-${id}`, taskId, kind, fromRevision: 1, toRevision: 1, summary, markers: [], provenance, actor, sourceRefs: [{ type: 'task-change', id: `${taskId}:1` }], createdAt: at(offset) });

/** Everything Omvra reads at its first start, in the shape of its settings file. */
function buildWorkspace(scene, { folder, port, dark, agentPath }) {
  if (!SCENES[scene]) throw new Error(`Unknown scene “${scene}”. Choose one of: ${Object.keys(SCENES).join(', ')}`);
  const preferences = { appearance: dark ? 'dark' : 'light', mcpPort: port, mcpAgentAccessEnabled: false, mcpCapabilityProfile: 'read_only' };
  if (scene === 'first-run') return { preferences: { v1: preferences } };

  const projects = [
    { id: WEBSITE, name: PROJECT_NAMES[WEBSITE], color: '#3b82f6', description: 'A clearer homepage that loads fast.', repositoryFolder: `${folder}/Website refresh` },
    { id: LAUNCH, name: PROJECT_NAMES[LAUNCH], color: '#f59e0b', description: 'Everything needed to announce the new version.' },
    { id: HELP, name: PROJECT_NAMES[HELP], color: '#10b981', description: 'Answers people can find themselves.' },
  ];
  const common = { onboarding: { v1: { version: 2, status: 'dismissed' } }, goals: { v1: [] }, preferences: { v1: preferences } };
  if (scene === 'basics') {
    const some = tasks(folder).filter(item => ['demo-outline', 'demo-checklist', 'demo-colors'].includes(item.id))
      .map(({ assigneeId, milestoneId, ...item }) => ({ ...item, dependencyIds: [], comments: [], attachments: [], timeEntries: [], timeSpentMinutes: 0 }));
    return { ...common, swimlanes: { v1: projects.slice(0, 2) }, people: { v1: [] }, milestones: { v1: [] }, tasks: { v1: some } };
  }

  let work = tasks(folder), team = people();
  if (scene === 'unplanned') work = work.map(item => (item.id === 'demo-checklist' ? { ...item, projectIds: [], swimlaneId: undefined, project: undefined, startDate: undefined, endDate: undefined, milestoneId: undefined } : item));
  if (scene === 'no-agent') {
    team = team.filter(item => item.id !== BUILD_ASSISTANT.id);
    work = work.map(item => (item.assigneeId === BUILD_ASSISTANT.id ? { ...item, assigneeId: undefined } : item));
  }
  const milestone = (id, title, project, start, end, color, notes) => ({ id, title, projectIds: [project], startDate: day(start), endDate: day(end), color, notes, linkedTaskIds: work.filter(item => item.milestoneId === id).map(item => item.id) });
  const { bindings, events, attempts } = history();
  const connected = scene !== 'connect';
  return {
    ...common,
    swimlanes: { v1: projects }, people: { v1: team }, tasks: { v1: work },
    milestones: { v1: [
      milestone('demo-homepage', 'Homepage ready', WEBSITE, -20, 12, '#3b82f6', 'The new homepage is live and five customers have tried it.'),
      milestone('demo-launch-day', 'Launch day', LAUNCH, -18, 14, '#f59e0b', 'The new version is announced and people can buy it.'),
      milestone('demo-help-live', 'Help center live', HELP, 9, 40, '#10b981', 'Customers can answer the ten most common questions themselves.'),
    ] },
    goals: { v1: scene === 'no-agent' ? [] : [goal()] },
    taskContextEntries: { v1: [
      context('1', 'demo-checklist', 'decision', 'We announce on a weekday, so support is at work.', 'Sam Rivera', 'human-authored', -2),
      context('2', 'demo-checklist', 'blocker', 'Rollback steps wait for the pricing page.', 'Priya Shah', 'human-authored', -1),
      context('3', 'demo-navigation', 'evidence', 'Checked at 390 and 1440 pixels wide, and with the keyboard only. No problems found.', 'Build assistant', 'agent-authored', -1),
    ] },
    preferences: { v1: { ...preferences, skillRoots: [{ root: `${folder}/Skills`, source: 'omvra-configured' }], ...(connected ? { mcpAgentAccessEnabled: true, mcpCapabilityProfile: 'task_write' } : {}) } },
    taskContributionAttempts: { v1: attempts },
    acpSessionBindings: { v1: bindings }, acpSessionEvents: { v1: events },
    ...(connected ? {
      // The second app last used another port, so Omvra says it needs attention.
      mcpConnectedApps: { v1: [
        { id: 'claude-code', name: 'Claude Code', kind: 'claude', version: '2.0.0', port, connectedAt: at(-6), lastUsedAt: at(0, -1) },
        { id: 'codex', name: 'Codex', kind: 'codex', version: '1.0.0', port: port + 1, connectedAt: at(-12), lastUsedAt: at(-4) },
      ] },
      agentRuntimeProfiles: { v1: { schemaVersion: 1, profiles: [{ schemaVersion: 1, id: RUNTIME, name: 'Demo agent', integrationMode: 'acp-local-stdio', executablePath: agentPath, fixedArgs: [], enabled: true, createdAt: at(-20), updatedAt: at(-20) }] } },
      agentRuntimeDefaults: { v1: { schemaVersion: 1, acpRuntimeAccessEnabled: true, globalProfileId: RUNTIME, globalWorkspacePath: `${folder}/Website refresh`, projectProfileIds: {} } },
    } : {}),
  };
}

/** Files the clips open, attach, import or restore. Paths are inside the demo folder. */
function buildFiles(folder, port) {
  const full = buildWorkspace('full', { folder, port: 0, dark: false, agentPath: '' });
  const page = (title, body) => `<!doctype html>\n<html lang="en">\n<title>${title}</title>\n<body>\n${body}\n</body>\n</html>\n`;
  return {
    'Website refresh/README.md': '# Website refresh\n\nMade-up project for the Omvra tutorials.\n',
    'Website refresh/projects.html': page('Projects', '  <h1>Projects</h1>\n  <!-- The empty list has no guidance yet. -->\n  <ul></ul>'),
    'Website refresh/navigation.html': page('Navigation', '  <nav>Product, Pricing, Help, Company</nav>'),
    'Sample files/Launch notes.txt': 'Launch notes\n\nAnnounce on a weekday.\nSupport needs the text two days early.\n',
    'Sample files/Homepage sketch.txt': 'Homepage sketch\n\nHeadline\nThree benefits\nContact\n',
    'Sample files/Content assistant.md': '# Content assistant\nRole: Writer and editor\nProvider: Claude\nSkills: launch-copy\nSub-agent: yes\n\n## Behaviour\nWrite plainly. Use the words customers use.\n\n## Operational instructions\nRead the notes first. Hand back the text and a list of claims that need a source.\n',
    'Sample files/Demo backup.json': `${JSON.stringify({ version: 2, exportedAt: at(0), tasks: full.tasks.v1, milestones: full.milestones.v1, projects: full.swimlanes.v1, people: full.people.v1, statusColumns: STATUS_COLUMNS, preferences: { mcpAgentAccessEnabled: false, mcpPort: port }, electronStore: { 'omvra.goals.v1': full.goals.v1 } }, null, 2)}\n`,
    'Skills/launch-copy/SKILL.md': '---\nname: launch-copy\ndescription: Write clear launch text with a source for every claim.\n---\n\n# Launch copy\n\nWrite the headline last. Give a source for every claim.\n',
    'Skills/accessibility-check/SKILL.md': '---\nname: accessibility-check\ndescription: Check a page with the keyboard and at a phone width.\n---\n\n# Accessibility check\n\nUse only the keyboard. Then check the page at 390 pixels wide.\n',
  };
}

module.exports = { CLIPS, SCENES, buildFiles, buildWorkspace };
