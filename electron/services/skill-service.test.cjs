const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const { getBundledSkillsRoot, getUserSkillsRoot, listBundledSkills, listAvailableSkills, getAvailableSkill, resolveRequiredSkills, resolveInstructionSkills } = require('./skill-service.cjs');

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
