const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const { getBundledSkillsRoot, getUserSkillsRoot, listBundledSkills, listAvailableSkills, getAvailableSkill, resolveRequiredSkills, resolveInstructionSkills, inspectSkillRoots } = require('./skill-service.cjs');

const skillsRoot = path.resolve(__dirname, '../../src/skills');

test('bundled skill catalog resolves from the local source tree', () => {
  assert.equal(getBundledSkillsRoot({ skillsRoot }), skillsRoot);
  const skills = listBundledSkills({ skillsRoot });
  assert.ok(skills.length >= 15);
  assert.ok(skills.some(skill => skill.skillId === 'business-problem-framing'));
  assert.ok(skills.every(skill => skill.source === 'omvra-bundled'));
});

test('bundled skill reads are constrained to manifest entries', () => {
  const skill = getAvailableSkill('process-modeler', { skillsRoot, userDataPath: path.resolve(__dirname, '../../.tmp-skill-user-data') });
  assert.equal(skill.skillId, 'process-modeler');
  assert.match(skill.content, /process model/i);
  assert.equal(getAvailableSkill('not-installed', { skillsRoot, userDataPath: path.resolve(__dirname, '../../.tmp-skill-user-data') }), null);
});

test('user-local skills are discovered outside the packaged bundle', () => {
  const userDataPath = path.resolve(__dirname, '../../.tmp-skill-user-data');
  const userSkillsRoot = getUserSkillsRoot({ userDataPath });
  const fs = require('node:fs');
  fs.mkdirSync(path.join(userSkillsRoot, 'custom'), { recursive: true });
  fs.writeFileSync(path.join(userSkillsRoot, 'custom', 'release-readiness.md'), '# Release readiness\n');
  const skills = listAvailableSkills({ skillsRoot, userDataPath });
  assert.ok(skills.some(skill => skill.skillId === 'release-readiness' && skill.source === 'omvra-user'));
  fs.rmSync(path.resolve(__dirname, '../../.tmp-skill-user-data'), { recursive: true, force: true });
});

test('required skills resolve bundled metadata and explicit local overrides in order', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'omvra-skills-'));
  const entrypoint = path.join(root, 'override.md');
  fs.writeFileSync(entrypoint, '# Override\n');
  fs.writeFileSync(path.join(root, 'manifest.json'), JSON.stringify({ schemaVersion: 1, skills: [{
    skillId: 'process-modeler', version: '1.2.0', name: 'Override', summary: 'Local override',
    supportedStages: ['qa'], supportedPersonas: ['qa'], entrypoint: 'override.md', trustStatus: 'trusted',
  }] }));
  const resolved = resolveRequiredSkills([{ skillId: 'process-modeler', version: '^1.0.0', stage: 'qa', persona: 'qa' }], { skillsRoot, skillRoots: [{ root }] });
  assert.equal(resolved.ok, true);
  assert.equal(resolved.skills[0].source, 'omvra-configured');
  assert.equal(resolved.skills[0].version, '1.2.0');
  fs.rmSync(root, { recursive: true, force: true });
});

test('configured external skills resolve from SKILL.md without a manifest', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'omvra-skills-'));
  const skillRoot = path.join(root, 'external-review');
  fs.mkdirSync(skillRoot);
  fs.writeFileSync(path.join(skillRoot, 'SKILL.md'), '# External review\n');

  const options = { skillsRoot, skillRoots: [{ root }] };
  const available = getAvailableSkill('external-review', options);
  assert.equal(available.source, 'omvra-configured');
  assert.equal(available.manifestPath, undefined);
  assert.equal(available.trustStatus, 'trusted');
  assert.match(available.content, /External review/);

  const resolved = resolveRequiredSkills([{ skillId: 'external-review' }], options);
  assert.equal(resolved.ok, true);
  assert.equal(resolved.skills[0].source, 'omvra-configured');
  assert.equal(resolved.skills[0].trustStatus, 'trusted');

  const blocked = resolveRequiredSkills([{ skillId: 'external-review' }], {
    skillsRoot,
    skillRoots: [{ root, trustStatus: 'untrusted' }],
  });
  assert.equal(blocked.ok, false);
  assert.equal(blocked.blockingResults[0].code, 'UNTRUSTED_SKILL');
  fs.rmSync(root, { recursive: true, force: true });
});

function writeSkillRoot(skills) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'omvra-skills-'));
  for (const skill of skills) fs.writeFileSync(path.join(root, skill.entrypoint), skill.content);
  fs.writeFileSync(path.join(root, 'manifest.json'), JSON.stringify({ schemaVersion: 1, skills: skills.map(({ content, ...skill }) => skill) }));
  return root;
}

test('an untrusted configured copy does not hide the trusted bundled skill', () => {
  // No trustStatus in the manifest, as in a folder copied from the bundled catalog.
  const root = writeSkillRoot([{ skillId: 'process-modeler', entrypoint: 'copy.md', content: '# Unvetted copy\n' }]);
  const userDataPath = fs.mkdtempSync(path.join(os.tmpdir(), 'omvra-skills-user-'));
  try {
    const options = { skillsRoot, userDataPath, skillRoots: [{ root, source: 'omvra-configured' }] };
    const bundledContent = getAvailableSkill('process-modeler', { skillsRoot, userDataPath }).content;

    const required = resolveRequiredSkills([{ skillId: 'process-modeler' }], options);
    assert.equal(required.ok, true);
    assert.equal(required.skills[0].source, 'omvra-bundled');
    assert.equal(required.skills[0].fallback, 'configured-root-untrusted');

    const listed = listAvailableSkills(options).filter(skill => skill.skillId === 'process-modeler');
    assert.deepEqual(listed.map(skill => skill.source), ['omvra-bundled']);

    const injected = resolveInstructionSkills('Skills: process-modeler', options);
    assert.deepEqual(injected.deferred, []);
    assert.equal(injected.skills[0].content, bundledContent);
    assert.doesNotMatch(injected.skills[0].content, /Unvetted copy/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
    fs.rmSync(userDataPath, { recursive: true, force: true });
  }
});

test('a trusted configured copy still overrides the bundled skill, and the first trusted root wins', () => {
  const copy = (content, trustStatus) => writeSkillRoot([{ skillId: 'process-modeler', entrypoint: 'copy.md', content, trustStatus }]);
  const roots = [copy('# Unvetted\n', 'untrusted'), copy('# First trusted\n', 'trusted'), copy('# Second trusted\n', 'trusted')];
  try {
    const options = { skillsRoot, skillRoots: roots.map(root => ({ root })) };
    const required = resolveRequiredSkills([{ skillId: 'process-modeler' }], options);
    assert.equal(required.skills[0].root, roots[1]);
    assert.equal(getAvailableSkill('process-modeler', options).content, '# First trusted\n');
    assert.equal(resolveInstructionSkills('Skills: process-modeler', options).skills[0].content, '# First trusted\n');
  } finally {
    for (const root of roots) fs.rmSync(root, { recursive: true, force: true });
  }
});

test('an altered trusted copy blocks instead of falling back to the bundled skill', () => {
  const root = writeSkillRoot([{ skillId: 'process-modeler', entrypoint: 'copy.md', content: '# Altered\n', trustStatus: 'trusted', integrityHash: 'sha256-invalid' }]);
  try {
    const options = { skillsRoot, skillRoots: [{ root }] };
    assert.equal(resolveRequiredSkills([{ skillId: 'process-modeler' }], options).blockingResults[0].code, 'INTEGRITY_FAILURE');
    const injected = resolveInstructionSkills('Skills: process-modeler', options);
    assert.deepEqual(injected.skills, []);
    assert.deepEqual(injected.deferred.map(skill => skill.skillId), ['process-modeler']);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('required skill failures are typed and block setup without installation', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'omvra-skills-'));
  fs.writeFileSync(path.join(root, 'manifest.json'), '{"schemaVersion": 9}');
  const invalid = resolveRequiredSkills([{ skillId: 'missing-skill' }], { skillsRoot, skillRoots: [{ root }] });
  assert.equal(invalid.ok, false);
  assert.equal(invalid.blockingResults[0].code, 'MISSING_SKILL');
  assert.equal(invalid.diagnostics.some(item => item.code === 'INVALID_MANIFEST'), true);

  fs.writeFileSync(path.join(root, 'manifest.json'), JSON.stringify({ schemaVersion: 1, skills: [{
    skillId: 'untrusted', version: '1.0.0', entrypoint: 'untrusted.md', trustStatus: 'untrusted',
  }, { skillId: 'tampered', version: '1.0.0', entrypoint: 'tampered.md', trustStatus: 'trusted', integrityHash: 'sha256-invalid' }] }));
  fs.writeFileSync(path.join(root, 'untrusted.md'), '# Untrusted\n');
  fs.writeFileSync(path.join(root, 'tampered.md'), '# Tampered\n');
  const failed = resolveRequiredSkills([{ skillId: 'untrusted' }, { skillId: 'tampered' }, { skillId: 'not-there' }], { skillsRoot, skillRoots: [{ root }] });
  assert.equal(failed.ok, false);
  assert.deepEqual(failed.blockingResults.map(item => item.code), ['UNTRUSTED_SKILL', 'INTEGRITY_FAILURE', 'MISSING_SKILL']);
  fs.rmSync(root, { recursive: true, force: true });
});

test('persona instruction skills resolve Omvra skills and defer provider-native availability without degradation', () => {
  const result = resolveInstructionSkills([
    'For this task:',
    '1. Inspect the current behavior.',
    '2. Select skills by need:',
    '   - Process: process-modeler, unavailable-review-skill',
    '3. Complete the task using an allowed fallback when a skill is unavailable.',
  ].join('\n'), { skillsRoot });

  assert.equal(result.ok, true);
  assert.deepEqual(result.requestedSkillIds, ['process-modeler', 'unavailable-review-skill']);
  assert.equal(result.skills[0].skillId, 'process-modeler');
  assert.match(result.skills[0].content, /process model/i);
  assert.deepEqual(result.unavailable, []);
  assert.deepEqual(result.deferred, [{
    skillId: 'unavailable-review-skill',
    authority: 'provider-runtime',
    resolution: 'runtime-unverified',
    status: 'runtime-unverified',
    code: 'RUNTIME_SKILL_UNVERIFIED',
    message: 'Skill "unavailable-review-skill" is not visible to Omvra. Use it if the provider runtime makes it available; otherwise use an allowed fallback and report the limitation.',
  }]);
  assert.equal(result.skills[0].authority, 'omvra-managed');
  assert.equal(result.skills[0].resolution, 'resolved');
  assert.equal(result.profileFidelity, 'full');
  assert.equal(Object.hasOwn(result, 'install'), false);
});

test('persona instruction skills report runtime permission denial without widening access', () => {
  const result = resolveInstructionSkills('Skills: org-review-skill', {
    skillsRoot,
    agentSkills: [{
      skillId: 'org-review-skill',
      content: '# Restricted organization skill',
      permissionStatus: 'denied',
    }],
  });

  assert.equal(result.ok, true);
  assert.deepEqual(result.skills, []);
  assert.deepEqual(result.unavailable, [{
    skillId: 'org-review-skill',
    authority: 'runtime-advertised',
    resolution: 'provider-permission-denied',
    status: 'denied',
    code: 'SKILL_PERMISSION_DENIED',
    message: 'Skill "org-review-skill" is permission-denied. Use an allowed fallback and report the limitation in the task resolution notes.',
  }]);
  assert.equal(result.profileFidelity, 'degraded');
  assert.equal(Object.hasOwn(result, 'install'), false);
});

test('malformed bundled manifests produce a typed resolver result', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'omvra-skills-'));
  fs.writeFileSync(path.join(root, 'manifest.json'), '{"schemaVersion": 9}');
  const result = resolveRequiredSkills([{ skillId: 'process-modeler' }], { skillsRoot: root });
  assert.equal(result.ok, false);
  assert.equal(result.blockingResults[0].code, 'MISSING_SKILL');
  assert.equal(result.diagnostics[0].code, 'INVALID_MANIFEST');
  fs.rmSync(root, { recursive: true, force: true });
});

test('configured skills remain usable when the bundled catalog is unavailable', () => {
  const bundledRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'omvra-bundled-skills-'));
  const configuredRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'omvra-configured-skills-'));
  fs.writeFileSync(path.join(configuredRoot, 'local.md'), '# Local skill\n');
  fs.writeFileSync(path.join(configuredRoot, 'manifest.json'), JSON.stringify({ schemaVersion: 1, skills: [{
    skillId: 'local-skill', version: '1.0.0', entrypoint: 'local.md', supportedStages: ['implementation'], supportedPersonas: ['backend-engineer'], trustStatus: 'trusted',
  }] }));
  fs.writeFileSync(path.join(bundledRoot, 'manifest.json'), '{"schemaVersion": 9}');

  const result = resolveRequiredSkills([{ skillId: 'local-skill', stage: 'implementation', persona: 'backend-engineer' }], {
    skillsRoot: bundledRoot,
    skillRoots: [{ root: configuredRoot }],
  });
  assert.equal(result.ok, true);
  assert.equal(result.skills[0].source, 'omvra-configured');
  assert.equal(result.diagnostics.some(item => item.code === 'INVALID_MANIFEST'), true);

  fs.rmSync(bundledRoot, { recursive: true, force: true });
  fs.rmSync(configuredRoot, { recursive: true, force: true });
});

test('agent-provided skills remain usable when bundled resolution is unavailable', () => {
  const bundledRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'omvra-bundled-skills-'));
  const result = resolveRequiredSkills([{ skillId: 'agent-skill', version: '^2.0.0' }], {
    skillsRoot: bundledRoot,
    agentSkills: [{ skillId: 'agent-skill', version: '2.1.0' }],
  });
  assert.equal(result.ok, true);
  assert.equal(result.skills[0].source, 'agent-runtime');
  assert.equal(result.skills[0].trustStatus, 'trusted');
  fs.rmSync(bundledRoot, { recursive: true, force: true });
});

test('bundled task-management instructions fit beside Goals and Loops', () => {
  const skillIds = ['omvra-mcp-task-management', 'omvra-goals-loops'];
  const userDataPath = fs.mkdtempSync(path.join(os.tmpdir(), 'omvra-dispatch-test-'));
  try {
    for (const requested of [skillIds.slice(0, 1), skillIds]) {
      const result = resolveInstructionSkills(`Skills: ${requested.join(', ')}`, { skillsRoot, userDataPath });
      assert.deepEqual([...result.requestedSkillIds].sort(), [...requested].sort());
      assert.deepEqual(result.deferred, []);
      assert.deepEqual(result.skills.map(skill => skill.skillId).sort(), [...requested].sort());
      assert.ok(result.skills.every(skill => skill.authority === 'omvra-managed' && skill.content));
    }
  } finally {
    fs.rmSync(userDataPath, { recursive: true, force: true });
  }
});

test('task-management reference is retrievable by its documented MCP skill ID', () => {
  const options = { skillsRoot, userDataPath: fs.mkdtempSync(path.join(os.tmpdir(), 'omvra-reference-test-')) };
  try {
    const core = getAvailableSkill('omvra-mcp-task-management', options);
    const referenceId = core.content.match(/skillId: "([^"]+)"/)?.[1];
    assert.equal(referenceId, 'omvra-mcp-task-management-reference');
    const reference = getAvailableSkill(referenceId, options);
    assert.ok(reference);
    assert.equal(reference.entrypoint, 'omvra/omvra-mcp-task-management/REFERENCE.md');
    assert.match(reference.content, /Live MCP and interrupted writes/);
    assert.match(reference.content, /Execution contracts and fallbacks/);
  } finally {
    fs.rmSync(options.userDataPath, { recursive: true, force: true });
  }
});

const workflowSkillIds = ['omvra-resume-work', 'omvra-review-handoff', 'omvra-blocked-decision', 'omvra-plan-drift-review'];
const workflowStages = ['shaping', 'design', 'implementation', 'qa', 'human-acceptance'];
const workflowPersonas = ['backend-engineer', 'content-strategist', 'copywriter', 'frontend-engineer', 'fullstack-engineer', 'marketing', 'product-architect', 'product-manager', 'qa', 'ux-designer'];

test('workflow skills are selectable, lean and injected individually without a Goal', () => {
  const userDataPath = fs.mkdtempSync(path.join(os.tmpdir(), 'omvra-workflow-skills-'));
  try {
    const options = { skillsRoot, userDataPath };
    const catalog = listAvailableSkills(options);
    for (const skillId of workflowSkillIds) {
      assert.equal(catalog.filter(skill => skill.skillId === skillId).length, 1);
      const available = getAvailableSkill(skillId, options);
      assert.equal(available.entrypoint, `omvra/${skillId}/SKILL.md`);
      assert.match(available.content, new RegExp(`^---\\nname: ${skillId}\\n`));
      const bytes = Buffer.byteLength(available.content, 'utf8');
      assert.ok(bytes >= 1024 && bytes <= 2048, `${skillId}: ${bytes} bytes`);
      const injected = resolveInstructionSkills(`Skills: ${skillId}`, options);
      assert.deepEqual(injected.requestedSkillIds, [skillId]);
      assert.deepEqual(injected.skills.map(skill => skill.skillId), [skillId]);
      assert.equal(injected.skills[0].content, available.content);
      assert.equal(injected.skills[0].authority, 'omvra-managed');
      assert.deepEqual(injected.deferred, []);
      assert.deepEqual(injected.unavailable, []);
    }
    for (const instructions of ['Resume the task.', 'Skills: omvra-mcp-task-management']) {
      const injected = resolveInstructionSkills(instructions, options);
      assert.ok(injected.skills.every(skill => !workflowSkillIds.includes(skill.skillId)), 'Workflow skills must be opt-in');
    }
  } finally {
    fs.rmSync(userDataPath, { recursive: true, force: true });
  }
});

test('workflow skill stage/persona declarations use the existing resolver semantics', () => {
  const userDataPath = fs.mkdtempSync(path.join(os.tmpdir(), 'omvra-workflow-eligibility-'));
  try {
    const options = { skillsRoot, userDataPath };
    for (const skillId of workflowSkillIds) {
      const skill = getAvailableSkill(skillId, options);
      assert.deepEqual(skill.supportedStages, workflowStages);
      assert.deepEqual(skill.supportedPersonas, workflowPersonas);
      for (const stage of workflowStages) {
        for (const persona of workflowPersonas) {
          const result = resolveRequiredSkills([{ skillId, stage, persona }], options);
          assert.equal(result.ok, true, `${skillId}: ${stage}/${persona}`);
          assert.equal(result.skills[0].source, 'omvra-bundled');
        }
      }
      for (const requirement of [{ skillId, stage: 'unsupported-stage' }, { skillId, persona: 'unsupported-persona' }]) {
        const result = resolveRequiredSkills([requirement], options);
        assert.equal(result.ok, false);
        assert.equal(result.blockingResults[0].code, 'INCOMPATIBLE_SKILL');
      }
    }
  } finally {
    fs.rmSync(userDataPath, { recursive: true, force: true });
  }
});

test('representative workflow bundles fit the unchanged shared instruction budget', () => {
  const userDataPath = fs.mkdtempSync(path.join(os.tmpdir(), 'omvra-workflow-budget-'));
  const management = 'omvra-mcp-task-management';
  const goals = 'omvra-goals-loops';
  const combinations = [
    [management, 'omvra-resume-work', 'omvra-review-handoff'],
    [management, 'omvra-resume-work', 'omvra-blocked-decision'],
    [management, 'omvra-plan-drift-review'],
    [goals, 'omvra-plan-drift-review'],
    [goals, 'omvra-resume-work', 'omvra-review-handoff'],
  ];
  try {
    const options = { skillsRoot, userDataPath };
    for (const requested of combinations) {
      const result = resolveInstructionSkills(`Skills: ${requested.join(', ')}`, options);
      assert.deepEqual([...result.requestedSkillIds].sort(), [...requested].sort());
      assert.deepEqual(result.skills.map(skill => skill.skillId).sort(), [...requested].sort());
      assert.deepEqual(result.deferred, []);
      assert.deepEqual(result.unavailable, []);
      const bytes = result.skills.reduce((sum, skill) => sum + Buffer.byteLength(skill.content, 'utf8'), 0);
      assert.ok(bytes <= 16 * 1024, `${requested.join(' + ')}: ${bytes} bytes`);
    }
    const overBudget = resolveInstructionSkills(`Skills: ${management}, ${goals}, omvra-resume-work`, options);
    assert.deepEqual(overBudget.skills.map(skill => skill.skillId).sort(), [management, goals].sort());
    assert.deepEqual(overBudget.deferred.map(skill => skill.skillId), ['omvra-resume-work']);
  } finally {
    fs.rmSync(userDataPath, { recursive: true, force: true });
  }
});

// A folder tree from { 'review/SKILL.md': '# Review' }, removed when the test ends.
function makeTree(t, files = {}) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'omvra-skill-tree-')));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  for (const [name, content] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, name)), { recursive: true });
    fs.writeFileSync(path.join(root, name), content);
  }
  return root;
}
const resolveOne = (requirement, options) => resolveRequiredSkills([requirement], { skillsRoot, ...options });

test('with no folders set, skills come from Omvra, then the agent, then the project code', t => {
  const repository = makeTree(t, { '.claude/skills/house-style/SKILL.md': '# House', '.claude/skills/process-modeler/SKILL.md': '# Local', '.agents/skills/agent-skill/SKILL.md': '# Repo' });
  const options = { userDataPath: makeTree(t), repositoryFolders: [repository], agentSkills: [{ skillId: 'agent-skill', version: '2.1.0' }, 'process-modeler'] };
  for (const skillRoots of [undefined, [], [{ root: makeTree(t), enabled: false }]]) {
    const { ok, skills } = resolveRequiredSkills([{ skillId: 'process-modeler' }, { skillId: 'agent-skill' }, { skillId: 'house-style' }], { skillsRoot, ...options, skillRoots });
    assert.equal(ok, true);
    assert.deepEqual(skills.map(skill => skill.source), ['omvra-bundled', 'agent-runtime', 'codebase']);
    assert.deepEqual(skills.map(skill => skill.fallback), Array(3).fill('no-configured-roots'));
    assert.equal(skills[2].root, path.join(repository, '.claude/skills'));
    assert.match(skills[2].integrityHash, /^sha256-/);
  }
});

test('a folder that lacks the skill follows the chosen fallback, and says so', t => {
  const root = makeTree(t, { 'other/SKILL.md': '# Other' });
  const options = { userDataPath: makeTree(t), skillRoots: [{ root }] };
  assert.equal(resolveOne({ skillId: 'process-modeler' }, options).skills[0].fallback, 'configured-root-miss');

  const stopped = resolveOne({ skillId: 'process-modeler' }, { ...options, fallbackPolicy: 'stop' });
  assert.deepEqual([stopped.ok, stopped.blockingResults[0].code, stopped.blockingResults[0].availableFrom], [false, 'FALLBACK_NOT_ALLOWED', 'omvra-bundled']);
  assert.equal(resolveOne({ skillId: 'nowhere' }, { ...options, fallbackPolicy: 'stop' }).blockingResults[0].code, 'MISSING_SKILL');
  assert.equal(resolveOne({ skillId: 'other' }, { ...options, fallbackPolicy: 'stop' }).ok, true);
  // "Stop" protects folders the user set; with none on there is nothing to protect.
  assert.equal(resolveOne({ skillId: 'process-modeler' }, { ...options, skillRoots: [], fallbackPolicy: 'stop' }).ok, true);
});

test('missing, unreadable and invalid folders are named, and never lend their trust', t => {
  const file = path.join(makeTree(t, { 'plain.txt': 'x' }), 'plain.txt');
  const gone = path.join(makeTree(t), 'gone');
  const invalid = makeTree(t, { 'manifest.json': '{', 'process-modeler/SKILL.md': '# Mine' });
  const result = resolveOne({ skillId: 'process-modeler' }, { userDataPath: makeTree(t), skillRoots: [{ root: gone }, { root: file }, { root: invalid }] });
  assert.equal(result.skills[0].source, 'omvra-bundled');
  assert.deepEqual(result.diagnostics.map(item => [item.code, item.root]), [['ROOT_NOT_FOUND', gone], ['ROOT_UNREADABLE', file], ['INVALID_MANIFEST', invalid]]);

  const selfTrusted = makeTree(t, { 'a.md': '# A', 'manifest.json': JSON.stringify({ schemaVersion: 1, skills: [{ skillId: 'a', path: 'a.md', trustStatus: 'trusted' }] }) });
  assert.equal(resolveOne({ skillId: 'a' }, { skillRoots: [{ root: selfTrusted, trustStatus: 'untrusted' }] }).blockingResults[0].code, 'UNTRUSTED_SKILL');
});

test('the folder order settles a shared id; two different skills in one folder do not', t => {
  const first = makeTree(t, { 'review/SKILL.md': '# First' });
  const second = makeTree(t, { 'review/SKILL.md': '# Second' });
  const ordered = resolveOne({ skillId: 'review' }, { skillRoots: [{ root: second }, { root: first }] });
  assert.equal(ordered.skills[0].root, second);
  assert.deepEqual(ordered.diagnostics.map(item => [item.code, item.shadowedRoots]), [['DUPLICATE_SKILL', [first]]]);

  const ambiguous = makeTree(t, { 'review/SKILL.md': '# One', 'team/review/SKILL.md': '# Two' });
  const conflict = resolveOne({ skillId: 'review' }, { skillRoots: [{ root: ambiguous }, { root: first }] });
  assert.equal(conflict.blockingResults[0].code, 'CONFLICTING_SKILL');
  assert.equal(conflict.blockingResults[0].entrypoints.length, 2);
  assert.equal(getAvailableSkill('review', { skillsRoot, skillRoots: [{ root: ambiguous }] }), null);
  const copies = makeTree(t, { 'review/SKILL.md': '# Same', 'team/review/SKILL.md': '# Same' });
  assert.equal(resolveOne({ skillId: 'review' }, { skillRoots: [{ root: copies }] }).ok, true);
});

test('version and source limits are kept, not worked around', t => {
  const root = makeTree(t, { 'a.md': '# A', 'manifest.json': JSON.stringify({ schemaVersion: 1, skills: [{ skillId: 'process-modeler', path: 'a.md', version: '3.0.0', trustStatus: 'trusted' }] }) });
  const options = { userDataPath: makeTree(t), skillRoots: [{ root }] };
  const wrongVersion = resolveOne({ skillId: 'process-modeler', version: '^9.0.0' }, options).blockingResults[0];
  assert.equal(wrongVersion.code, 'INCOMPATIBLE_SKILL');
  assert.deepEqual(wrongVersion.found[0], { source: 'omvra-configured', version: '3.0.0' });
  const bundled = resolveOne({ skillId: 'process-modeler', source: 'omvra-bundled' }, options).skills[0];
  assert.deepEqual([bundled.source, bundled.fallback], ['omvra-bundled', 'configured-root-incompatible']);
  assert.equal(resolveOne({ skillId: 'process-modeler', source: 'codebase' }, options).blockingResults[0].code, 'INCOMPATIBLE_SKILL');
  // A saved folder cannot pass itself off as another source.
  assert.equal(resolveOne({ skillId: 'process-modeler' }, { skillRoots: [{ root, source: 'omvra-bundled' }] }).skills[0].source, 'omvra-configured');
  assert.equal(resolveOne({ skillId: 'org' }, { agentSkills: [{ skillId: 'org', permissionStatus: 'denied' }] }).blockingResults[0].code, 'SKILL_PERMISSION_DENIED');
});

test('a manifest cannot point outside its folder, by path or by link', t => {
  const outside = makeTree(t, { 'secret.md': 'secret' });
  const root = makeTree(t, { 'manifest.json': JSON.stringify({ schemaVersion: 1, skills: [
    { skillId: 'by-path', path: `../${path.basename(outside)}/secret.md`, trustStatus: 'trusted' },
    { skillId: 'by-link', path: 'link.md', trustStatus: 'trusted' },
  ] }) });
  fs.symlinkSync(path.join(outside, 'secret.md'), path.join(root, 'link.md'));
  const options = { skillsRoot, userDataPath: makeTree(t), skillRoots: [{ root }] };
  assert.deepEqual(resolveRequiredSkills([{ skillId: 'by-path' }, { skillId: 'by-link' }], options).blockingResults.map(item => item.code), ['INVALID_MANIFEST', 'INVALID_MANIFEST']);
  const injected = resolveInstructionSkills('Skills: by-path, by-link', options);
  assert.deepEqual([injected.skills.length, injected.deferred.length], [0, 2]);
  assert.equal(getAvailableSkill('by-link', options), null);
});

test('notes beside a SKILL.md are not skills, and Settings sees each folder as the lookup does', t => {
  const first = makeTree(t, { 'review/SKILL.md': '# First', 'review/REFERENCE.md': 'notes', 'review/refs/deep.md': 'notes', 'README.md': 'about', 'loose.md': '# Loose' });
  const second = makeTree(t, { 'review/SKILL.md': '# Second', 'x/twin/SKILL.md': '# A', 'y/twin/SKILL.md': '# B' });
  const states = folder => Object.fromEntries(folder.skills.map(skill => [skill.skillId, skill.state]));
  const [one, two, off, gone] = inspectSkillRoots([{ root: first }, { root: second }, { root: second, enabled: false }, { root: path.join(first, 'gone') }]);
  assert.deepEqual(states(one), { loose: 'ready', review: 'ready' });
  assert.deepEqual(states(two), { review: 'overridden', twin: 'conflict' });
  assert.equal(off.enabled, false);
  assert.equal(gone.error.code, 'ROOT_NOT_FOUND');
  assert.deepEqual(inspectSkillRoots([{ root: ' ' }, null]), []);
});
