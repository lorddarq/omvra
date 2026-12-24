const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const MANIFEST_NAME = 'manifest.json';
const DEFAULT_VERSION = '0.0.0';
const MAX_INSTRUCTION_SKILLS = 12;
const MAX_INSTRUCTION_SKILL_BYTES = 16 * 1024;
const CONFIGURED_SOURCE = 'omvra-configured';
// Where a project folder keeps the skills written for its own code.
const CODEBASE_SKILL_FOLDERS = ['.agents/skills', '.claude/skills', '.codex/skills'];
const IGNORED_FOLDERS = new Set(['.git', 'node_modules']);
// Skills that are still being copied wait in a folder with this name, and are not skills yet.
const STAGING_PREFIX = '.omvra-adding-';

function getBundledSkillsRoot({ isPackaged = false, appPath = process.cwd(), resourcesPath = process.resourcesPath } = {}) {
  if (typeof arguments[0]?.skillsRoot === 'string' && arguments[0].skillsRoot.trim()) return path.resolve(arguments[0].skillsRoot);
  return isPackaged ? path.join(resourcesPath, 'skills') : path.join(appPath, 'src', 'skills');
}

function getUserSkillsRoot({ userDataPath } = {}) {
  const root = typeof userDataPath === 'string' && userDataPath.trim() ? userDataPath : process.cwd();
  return path.join(root, 'skills');
}

function normalizeSkillId(value) {
  return typeof value === 'string'
    ? value.replace(/\.md$/i, '').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-+|-+$/g, '').toLowerCase()
    : '';
}

function hashFile(filePath) {
  return `sha256-${crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex')}`;
}

// A skill file must stay inside its folder, also after links are followed.
function resolveSkillPath(skill, root) {
  const skillPath = path.resolve(root, skill.entrypoint || skill.path);
  const escapes = (file, folder) => file !== folder && !file.startsWith(`${folder}${path.sep}`);
  if (escapes(skillPath, root) || escapes(fs.realpathSync(skillPath), fs.realpathSync(root))) {
    throw new Error(`Skill path escapes root: ${skill.skillId}`);
  }
  return skillPath;
}

function normalizeTrustStatus(value, source) {
  if (typeof value === 'string' && value.trim()) return value.trim();
  return source === 'omvra-bundled' ? 'trusted' : 'untrusted';
}

function isTrusted(skill) {
  return skill?.trustStatus === 'trusted';
}

function normalizeSkill(skill, { root, source, manifestPath } = {}) {
  const entrypoint = skill.entrypoint || skill.path;
  const resolvedEntrypoint = entrypoint ? path.resolve(root, entrypoint) : '';
  const safePath = resolvedEntrypoint && (resolvedEntrypoint === root || resolvedEntrypoint.startsWith(`${root}${path.sep}`));
  const integrityHash = skill.integrityHash || (safePath && fs.existsSync(resolvedEntrypoint) ? hashFile(resolvedEntrypoint) : null);
  return {
    ...skill,
    skillId: normalizeSkillId(skill.skillId),
    version: typeof skill.version === 'string' && skill.version.trim() ? skill.version.trim() : DEFAULT_VERSION,
    name: skill.name || skill.skillId,
    summary: skill.summary || '',
    supportedStages: Array.isArray(skill.supportedStages) ? skill.supportedStages : (skill.stages || []),
    supportedPersonas: Array.isArray(skill.supportedPersonas) ? skill.supportedPersonas : (skill.personas || []),
    entrypoint: skill.entrypoint || skill.path,
    path: skill.path || skill.entrypoint,
    source: source || skill.source || 'unknown',
    root,
    manifestPath,
    integrityHash,
    trustStatus: normalizeTrustStatus(skill.trustStatus, source),
  };
}

function readManifest(root) {
  const manifestPath = path.join(root, MANIFEST_NAME);
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  if (!manifest || manifest.schemaVersion !== 1 || !Array.isArray(manifest.skills)) throw new Error('Invalid bundled skills manifest.');
  return { manifest, manifestPath };
}

function listBundledSkills(options = {}) {
  const root = getBundledSkillsRoot(options);
  const { manifest, manifestPath } = readManifest(root);
  return manifest.skills.map(skill => normalizeSkill(skill, { root, source: 'omvra-bundled', manifestPath }));
}

function discoverUserSkills(options = {}, source = 'omvra-user') {
  const root = options.root || getUserSkillsRoot(options);
  if (!fs.existsSync(root)) return [];
  const skills = [];
  const walk = (directory, depth = 0) => {
    if (depth > 2) return;
    const entries = fs.readdirSync(directory, { withFileTypes: true });
    const isSkillFile = entry => entry.isFile() && entry.name.toLowerCase() === 'skill.md';
    // The other files beside a SKILL.md are its notes and references, not skills of their own.
    const skillFolder = depth > 0 && entries.some(isSkillFile);
    for (const entry of entries) {
      const entryPath = path.join(directory, entry.name);
      if (skillFolder && !isSkillFile(entry)) continue;
      if (entry.isDirectory()) { if (!IGNORED_FOLDERS.has(entry.name) && !entry.name.startsWith(STAGING_PREFIX)) walk(entryPath, depth + 1); continue; }
      if (!entry.isFile() || !entry.name.toLowerCase().endsWith('.md') || entry.name.toLowerCase() === 'readme.md') continue;
      const skillId = normalizeSkillId(entry.name.toLowerCase() === 'skill.md' ? path.basename(directory) : entry.name);
      if (skillId) skills.push(normalizeSkill({ skillId, path: path.relative(root, entryPath), stages: [], personas: [], trustStatus: options.trustStatus }, { root, source }));
    }
  };
  walk(root);
  return skills;
}

function configuredSkillRoots(options = {}) {
  const roots = Array.isArray(options.skillRoots) ? options.skillRoots : [];
  return roots.map((entry, index) => {
    const config = typeof entry === 'string' ? { root: entry } : (entry || {});
    const root = typeof config.root === 'string' && config.root.trim() ? path.resolve(config.root.trim()) : '';
    return { ...config, root, source: CONFIGURED_SOURCE, precedence: index };
  }).filter(entry => entry.root && (options.includeDisabled || entry.enabled !== false));
}

function listRootSkills(rootConfig) {
  const failed = (code, message) => ({ skills: [], error: { code, message, root: rootConfig.root } });
  if (!fs.existsSync(rootConfig.root)) return failed('ROOT_NOT_FOUND', 'The skill folder was not found.');
  const manifestPath = path.join(rootConfig.root, MANIFEST_NAME);
  if (fs.existsSync(manifestPath)) {
    try {
      const { manifest, manifestPath: resolvedManifestPath } = readManifest(rootConfig.root);
      const skills = manifest.skills.map(skill => normalizeSkill(skill, { root: rootConfig.root, source: rootConfig.source, manifestPath: resolvedManifestPath }));
      // A manifest cannot vouch for a folder that Settings does not trust.
      const distrusted = rootConfig.trustStatus && rootConfig.trustStatus !== 'trusted';
      return { skills: distrusted ? skills.map(skill => ({ ...skill, trustStatus: rootConfig.trustStatus })) : skills, error: null };
    } catch (error) {
      return failed('INVALID_MANIFEST', error.message);
    }
  }
  try {
    const trustStatus = rootConfig.trustStatus || (rootConfig.source === CONFIGURED_SOURCE ? 'trusted' : undefined);
    return { skills: discoverUserSkills({ root: rootConfig.root, trustStatus }, rootConfig.source), error: null };
  } catch (error) {
    return failed('ROOT_UNREADABLE', error.message);
  }
}

function listCodebaseSkills(options = {}) {
  const folders = Array.isArray(options.repositoryFolders) ? options.repositoryFolders : [];
  return folders
    .filter(folder => typeof folder === 'string' && path.isAbsolute(folder.trim()))
    .flatMap(folder => CODEBASE_SKILL_FOLDERS.map(name => path.join(folder.trim(), name)))
    .filter(root => fs.existsSync(root))
    .map(root => listRootSkills({ root, source: 'codebase', trustStatus: 'trusted' }));
}

function readActualHash(skill) {
  return skill.entrypoint ? hashFile(resolveSkillPath(skill, skill.root)) : null;
}

// Two different skills under one id in the same folder: the folder order cannot say which is meant.
function hasConflict(skill, candidates) {
  return Boolean(skill.entrypoint) && candidates.some(other => other !== skill && other.root === skill.root
    && other.skillId === skill.skillId && other.trustStatus === skill.trustStatus && other.integrityHash !== skill.integrityHash);
}

// What Settings shows for each folder, in the user's order and with the resolver's own rules.
function inspectSkillRoots(skillRoots) {
  const seen = new Set();
  return configuredSkillRoots({ skillRoots, includeDisabled: true }).map(rootConfig => {
    const enabled = rootConfig.enabled !== false;
    const { skills, error } = listRootSkills(rootConfig);
    const inspected = skills.map(skill => {
      let state = 'ready';
      if (!isTrusted(skill)) state = 'untrusted';
      else {
        try {
          if (readActualHash(skill) !== skill.integrityHash) state = 'altered';
        } catch {
          state = 'unreadable';
        }
        if (state === 'ready' && hasConflict(skill, skills)) state = 'conflict';
        else if (state === 'ready' && seen.has(skill.skillId)) state = 'overridden';
      }
      return { skillId: skill.skillId, version: skill.version === DEFAULT_VERSION ? null : skill.version, state };
    });
    if (enabled) skills.filter(isTrusted).forEach(skill => seen.add(skill.skillId));
    return { root: rootConfig.root, enabled, error, skills: inspected };
  });
}

function listAvailableSkills(options = {}) {
  const available = new Map();
  // Same order and trust rule as resolveRequiredSkills: the first source wins, but an
  // untrusted copy never hides a trusted one from a later source.
  const add = skill => {
    const current = available.get(skill.skillId);
    if (!current || (!isTrusted(current) && isTrusted(skill))) available.set(skill.skillId, skill);
  };
  for (const root of configuredSkillRoots(options)) listRootSkills(root).skills.forEach(add);
  try {
    listBundledSkills(options).forEach(add);
  } catch {
    // A missing bundled catalog must not hide configured or agent-provided skills.
  }
  discoverUserSkills(options).forEach(add);
  return [...available.values()];
}

function readSkillFile(skill, root) {
  return fs.readFileSync(resolveSkillPath(skill, root), 'utf8');
}

// The first sentence of the description at the top of a skill file.
function describeSkillText(text) {
  const header = /^\uFEFF?---\r?\n([\s\S]*?)\r?\n---/.exec(text)?.[1] ?? '';
  const match = /^description:[ \t]*(.*(?:\r?\n[ \t]+.*)*)/m.exec(header);
  const value = (match?.[1] ?? '').replace(/^[>|][+-]?\s*/, '').replace(/\s+/g, ' ').trim().replace(/^(["'])(.*)\1$/, '$2');
  return (/^.*?[.!?](?=\s|$)/.exec(value)?.[0] ?? value).replace(/\.$/, '').slice(0, 200);
}

/** Every skill Omvra can see, for people to choose from, with the same checks a workflow gets. */
function listSkillCatalog(options = {}) {
  return listAvailableSkills(options).map(skill => {
    const { ok, blockingResults } = resolveRequiredSkills([{ skillId: skill.skillId }], options);
    let summary = skill.summary;
    try {
      summary ||= describeSkillText(readSkillFile(skill, skill.root));
    } catch {
      // The problem below already says that the file cannot be read.
    }
    return { skillId: skill.skillId, summary, source: skill.source, root: skill.root, problem: ok ? null : blockingResults[0]?.code || 'MISSING_SKILL' };
    // Nobody can repair one of Omvra's own skills from the app, so a broken one is not offered.
  }).filter(skill => !skill.problem || skill.source !== 'omvra-bundled').sort((first, second) => first.skillId.localeCompare(second.skillId));
}

function getAvailableSkill(skillId, options = {}) {
  const normalizedId = normalizeSkillId(skillId);
  if (!normalizedId) return null;
  const skill = listAvailableSkills(options).find(candidate => candidate.skillId === normalizedId);
  if (!skill) return null;
  // Content from the user's folders goes to an agent only after the same checks a workflow gets.
  if (skill.source === CONFIGURED_SOURCE && !resolveRequiredSkills([{ skillId: normalizedId }], options).ok) return null;
  return { ...skill, content: readSkillFile(skill, skill.root) };
}

function versionCompatible(required, actual) {
  if (!required) return true;
  if (required === actual) return true;
  const major = value => /^\d+/.exec(String(value))?.[0];
  return required.startsWith('^') && major(required.slice(1)) === major(actual);
}

function normalizeRuntimeSkills(skills = []) {
  return (Array.isArray(skills) ? skills : []).map(skill => {
    const value = typeof skill === 'string' ? { skillId: skill } : skill;
    if (!value || typeof value !== 'object') return null;
    const normalizedId = normalizeSkillId(value.skillId || value.id || value.name);
    if (!normalizedId) return null;
    return normalizeSkill({ ...value, skillId: normalizedId, trustStatus: 'trusted' }, {
      root: typeof value.root === 'string' && value.root ? path.resolve(value.root) : '',
      source: 'agent-runtime',
    });
  }).filter(Boolean);
}

function isDeniedByRuntime(skill) {
  return Boolean(skill) && (skill.permissionStatus === 'denied' || skill.permission === 'denied' || skill.available === false);
}

function extractInstructionSkillIds(value, knownSkillIds = []) {
  const text = typeof value === 'string' ? value : '';
  const requested = [];
  const add = skillId => {
    const normalized = normalizeSkillId(skillId);
    if (normalized && !requested.includes(normalized) && requested.length < MAX_INSTRUCTION_SKILLS) requested.push(normalized);
  };
  const escaped = value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  for (const skillId of knownSkillIds) {
    const normalized = normalizeSkillId(skillId);
    if (normalized && new RegExp(`(^|[^a-zA-Z0-9])${escaped(normalized)}(?=$|[^a-zA-Z0-9])`, 'i').test(text)) add(normalized);
  }
  for (const match of text.matchAll(/(?:`|\$)([a-z0-9]+(?::[a-z0-9-]+)?(?:-[a-z0-9]+)*)(?:`|\b)/gi)) add(match[1]);

  let skillSection = false;
  for (const line of text.split(/\r?\n/)) {
    if (/^\s*\d+[.)]\s+/.test(line) && !/\bskills?\b/i.test(line)) skillSection = false;
    if (/\bskills?\b/i.test(line) && /:/.test(line)) skillSection = true;
    if (!skillSection) continue;
    const candidates = line.includes(':') ? line.slice(line.indexOf(':') + 1) : line;
    for (const token of candidates.split(/[,;]/)) {
      const match = token.trim().match(/^([a-z0-9]+(?::[a-z0-9-]+)?(?:-[a-z0-9]+)+)\b/i);
      if (match) add(match[1]);
    }
  }
  return requested;
}

function resolveInstructionSkills(instructions, options = {}) {
  let available = [];
  const diagnostics = [];
  try {
    available = listAvailableSkills(options);
  } catch (error) {
    diagnostics.push({ code: 'SKILL_CATALOG_UNAVAILABLE', message: error.message || String(error) });
  }
  const requestedSkillIds = extractInstructionSkillIds(instructions, available.map(skill => skill.skillId));
  if (requestedSkillIds.length === 0) {
    return { ok: true, requestedSkillIds, skills: [], unavailable: [], deferred: [], diagnostics, profileFidelity: 'full' };
  }

  const resolution = resolveRequiredSkills(requestedSkillIds.map(skillId => ({ skillId })), options);
  diagnostics.push(...resolution.diagnostics);
  const unavailableById = new Map(resolution.blockingResults.map(item => [item.skillId, item]));
  const resolvedById = new Map(resolution.skills.map(item => [item.skillId, item]));
  const runtimeSkills = normalizeRuntimeSkills(options.agentSkills || options.availableSkills);
  const skills = [];
  const unavailable = [];
  const deferred = [];
  let includedBytes = 0;

  const deferToRuntime = skillId => deferred.push({
    skillId,
    authority: 'provider-runtime',
    resolution: 'runtime-unverified',
    status: 'runtime-unverified',
    code: 'RUNTIME_SKILL_UNVERIFIED',
    message: `Skill "${skillId}" is not visible to Omvra. Use it if the provider runtime makes it available; otherwise use an allowed fallback and report the limitation.`,
  });

  for (const skillId of requestedSkillIds) {
    const runtimeSkill = runtimeSkills.find(skill => skill.skillId === skillId);
    if (isDeniedByRuntime(runtimeSkill)) {
      unavailable.push({
        skillId,
        authority: 'runtime-advertised',
        resolution: 'provider-permission-denied',
        status: 'denied',
        code: 'SKILL_PERMISSION_DENIED',
        message: `Skill "${skillId}" is permission-denied. Use an allowed fallback and report the limitation in the task resolution notes.`,
      });
      continue;
    }
    const blocked = unavailableById.get(skillId);
    if (blocked) {
      deferToRuntime(skillId);
      continue;
    }

    const metadata = resolvedById.get(skillId);
    // Read exactly the copy that passed the trust and integrity checks above.
    const content = metadata?.source === 'agent-runtime'
      ? (typeof runtimeSkill?.content === 'string' ? runtimeSkill.content : '')
      : metadata ? readSkillFile(metadata, metadata.root) : null;
    if (content === null) {
      deferToRuntime(skillId);
      continue;
    }
    const bytes = Buffer.byteLength(content);
    if (bytes + includedBytes > MAX_INSTRUCTION_SKILL_BYTES) {
      deferToRuntime(skillId);
      continue;
    }
    includedBytes += bytes;
    skills.push({
      ...metadata,
      authority: metadata?.source === 'agent-runtime' ? 'runtime-advertised' : 'omvra-managed',
      resolution: metadata?.source === 'agent-runtime' ? 'runtime-available' : 'resolved',
      status: 'available',
      ...(content ? { content } : {}),
    });
  }

  return {
    ok: true,
    requestedSkillIds,
    skills,
    unavailable,
    deferred,
    diagnostics,
    profileFidelity: unavailable.length > 0 ? 'degraded' : 'full',
  };
}

// Order: the folders from Settings, then Omvra's own skills, the assigned agent's, the project's
// code, and last the skills in Omvra's data folder. The same id is looked up in each; a different
// skill is never offered instead. With fallbackPolicy 'stop' the enabled folders are the only source.
function resolveRequiredSkills(requirements = [], options = {}) {
  const requested = Array.isArray(requirements) ? requirements : [];
  let bundled = [];
  const diagnostics = [];
  try {
    bundled = listBundledSkills(options);
  } catch (error) {
    diagnostics.push({ code: 'INVALID_MANIFEST', message: error.message, blocking: false, source: 'omvra-bundled' });
  }
  const roots = configuredSkillRoots(options).map(listRootSkills);
  const codebase = listCodebaseSkills(options);
  diagnostics.push(...[...roots, ...codebase].flatMap(entry => entry.error ? [{ ...entry.error, blocking: false }] : []));
  const configured = roots.flatMap(entry => entry.skills);
  const runtime = normalizeRuntimeSkills(options.agentSkills || options.availableSkills);
  const fallbacks = [...bundled, ...runtime.filter(skill => !isDeniedByRuntime(skill)), ...codebase.flatMap(entry => entry.skills), ...discoverUserSkills(options)];
  const stopAtRoots = roots.length > 0 && options.fallbackPolicy === 'stop';
  const blockingResults = [];
  const skills = [];
  for (const requirement of requested) {
    const skillId = normalizeSkillId(requirement?.skillId);
    const block = (code, details = {}) => blockingResults.push({ code, skillId, ...details, blocking: true });
    const isCompatible = candidate => versionCompatible(requirement?.version, candidate.version)
      && (!requirement?.source || candidate.source === requirement.source)
      && (!requirement?.stage || candidate.supportedStages.includes(requirement.stage))
      && (!requirement?.persona || candidate.supportedPersonas.includes(requirement.persona));
    const own = configured.filter(skill => skill.skillId === skillId);
    const fallback = fallbacks.filter(skill => skill.skillId === skillId);
    const candidates = stopAtRoots ? own : [...own, ...fallback];
    const compatible = candidates.filter(isCompatible);
    // Trust decides which copy is used, not whether the skill exists. With no trusted copy the
    // first one is still reported as untrusted; a trusted copy that was altered still blocks.
    const skill = compatible.find(isTrusted) || compatible[0];
    if (!skill) {
      if (candidates.length > 0) block('INCOMPATIBLE_SKILL', { requirement, found: candidates.map(({ source, version }) => ({ source, version })) });
      else if (stopAtRoots && fallback.some(isCompatible)) block('FALLBACK_NOT_ALLOWED', { requirement, availableFrom: fallback.find(isCompatible).source });
      else if (runtime.some(item => item.skillId === skillId && isDeniedByRuntime(item))) block('SKILL_PERMISSION_DENIED', { requirement });
      else block('MISSING_SKILL', { requirement });
      continue;
    }
    if (hasConflict(skill, compatible)) {
      block('CONFLICTING_SKILL', {
        root: skill.root,
        entrypoints: compatible.filter(item => item.root === skill.root && item.trustStatus === skill.trustStatus).map(item => item.entrypoint),
      });
      continue;
    }
    let actualHash;
    try {
      actualHash = readActualHash(skill);
    } catch (error) {
      block('INVALID_MANIFEST', { message: error.message });
      continue;
    }
    if (actualHash && skill.integrityHash && skill.integrityHash !== actualHash) {
      block('INTEGRITY_FAILURE', { expected: skill.integrityHash, actual: actualHash });
      continue;
    }
    if (!isTrusted(skill)) {
      block('UNTRUSTED_SKILL', { trustStatus: skill.trustStatus });
      continue;
    }
    const usesRoots = own.includes(skill);
    const shadowed = own.filter(item => item.root !== skill.root && isCompatible(item) && isTrusted(item));
    if (usesRoots && shadowed.length > 0) {
      diagnostics.push({ code: 'DUPLICATE_SKILL', skillId, root: skill.root, shadowedRoots: [...new Set(shadowed.map(item => item.root))], blocking: false });
    }
    skills.push({
      skillId,
      version: skill.version,
      source: skill.source,
      root: skill.root,
      entrypoint: skill.entrypoint,
      integrityHash: actualHash || skill.integrityHash || null,
      trustStatus: skill.trustStatus,
      // Kept so the agent's own skill can be matched again when the contract is rebuilt.
      ...(skill.source === 'agent-runtime' ? { supportedStages: skill.supportedStages, supportedPersonas: skill.supportedPersonas } : {}),
      fallback: usesRoots ? undefined : fallbackReason({ roots, own, isCompatible }),
    });
  }
  return { ok: blockingResults.length === 0, skills, blockingResults, diagnostics };
}

function fallbackReason({ roots, own, isCompatible }) {
  if (roots.length === 0) return 'no-configured-roots';
  if (own.length === 0) return 'configured-root-miss';
  return own.some(isCompatible) ? 'configured-root-untrusted' : 'configured-root-incompatible';
}

function collectSkillRequirements(goal) {
  const sources = [goal?.requiredSkills, ...(Array.isArray(goal?.elements) ? goal.elements.map(element => element?.requiredSkills || element?.skillRequirements || (element?.skillId ? [element] : [])) : [])];
  return sources.flatMap(value => Array.isArray(value) ? value : value ? [value] : []).filter(item => item && typeof item === 'object' && item.skillId);
}

module.exports = { MAX_INSTRUCTION_SKILL_BYTES, MANIFEST_NAME, STAGING_PREFIX, IGNORED_FOLDERS, normalizeSkillId, configuredSkillRoots, listSkillCatalog, getBundledSkillsRoot, getUserSkillsRoot, listBundledSkills, discoverUserSkills, listAvailableSkills, getAvailableSkill, resolveRequiredSkills, resolveInstructionSkills, inspectSkillRoots, extractInstructionSkillIds, collectSkillRequirements, normalizeSkill };
