const { extractInstructionSkillIds, inspectSkillRoots, listAvailableSkills } = require('../services/skill-service.cjs');

const MAX_REQUIREMENTS = 100;
const REQUIREMENT_FIELDS = ['skillId', 'version', 'source', 'stage', 'persona'];

function readRequirements(value) {
  return (Array.isArray(value) ? value : []).slice(0, MAX_REQUIREMENTS)
    .map(item => Object.fromEntries(REQUIREMENT_FIELDS.filter(field => typeof item?.[field] === 'string' && item[field].trim()).map(field => [field, item[field].trim()])))
    .filter(item => item.skillId);
}

function registerSkillIpcHandlers({ ipcMain, getOptions, resolveGoalSkills }) {
  // Tells the agent editor which skills Omvra knows, and which ones an agent's instructions name.
  ipcMain.handle('skills/describe', (_, instructions) => {
    let known = [];
    try {
      known = listAvailableSkills(getOptions()).map(skill => skill.skillId);
    } catch {
      // An unreadable catalogue leaves every skill "not checked"; it must not block editing.
    }
    // A single quoted word is usually a command or a file, so it counts only when Omvra knows it.
    const named = extractInstructionSkillIds(instructions, known).filter(id => known.includes(id) || id.includes('-'));
    return { known, named };
  });

  // Reads the folders again on every call, so a changed file shows up without a restart.
  ipcMain.handle('skills/inspect-roots', (_, skillRoots) => inspectSkillRoots(skillRoots));

  // The same lookup the contract uses, for the editor to show before a run starts.
  ipcMain.handle('skills/resolve-for-goal', (_, payload) => {
    const requirements = readRequirements(payload?.requirements);
    const goalId = typeof payload?.goalId === 'string' ? payload.goalId : '';
    // One at a time, so every requirement gets its own answer, in order.
    return requirements.map(requirement => {
      const { skills, blockingResults } = resolveGoalSkills(goalId, [requirement]);
      const [skill] = skills;
      const problem = blockingResults[0];
      return skill
        ? { ok: true, skillId: requirement.skillId, version: skill.version === '0.0.0' ? null : skill.version, source: skill.source, root: skill.root, fallback: skill.fallback || null }
        : { ok: false, skillId: requirement.skillId, code: problem?.code || 'MISSING_SKILL' };
    });
  });
}

module.exports = { registerSkillIpcHandlers };
