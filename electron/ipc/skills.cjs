const { extractInstructionSkillIds, inspectSkillRoots, listAvailableSkills, listSkillCatalog } = require('../services/skill-service.cjs');
const { importSkillFiles, inspectSkillFiles, MAX_DROPPED, readSaveFolder } = require('../services/skill-import-service.cjs');

const MAX_REQUIREMENTS = 100;
const REQUIREMENT_FIELDS = ['skillId', 'version', 'source', 'stage', 'persona'];

function readRequirements(value) {
  return (Array.isArray(value) ? value : []).slice(0, MAX_REQUIREMENTS)
    .map(item => Object.fromEntries(REQUIREMENT_FIELDS.filter(field => typeof item?.[field] === 'string' && item[field].trim()).map(field => [field, item[field].trim()])))
    .filter(item => item.skillId);
}

const readPaths = value => (Array.isArray(value) ? value : []).filter(item => typeof item === 'string').slice(0, MAX_DROPPED + 1);

function registerSkillIpcHandlers({ ipcMain, getOptions, resolveGoalSkills, dialog, discard }) {
  // Read again on every call, so a skill someone put in the folder by hand shows up.
  ipcMain.handle('skills/catalog', () => {
    const options = getOptions();
    const { root, label, isNew, problem } = readSaveFolder(options);
    return { skills: listSkillCatalog(options), folder: { root, label, isNew, problem } };
  });
  ipcMain.handle('skills/pick-files', async (_, kind) => {
    // Only macOS can offer files and folders in one window.
    const properties = process.platform === 'darwin' ? ['openFile', 'openDirectory'] : [kind === 'folders' ? 'openDirectory' : 'openFile'];
    const result = await dialog.showOpenDialog({ properties: [...properties, 'multiSelections'] });
    return result.canceled ? [] : result.filePaths;
  });
  ipcMain.handle('skills/inspect-files', (_, paths) => inspectSkillFiles(readPaths(paths), getOptions()));
  ipcMain.handle('skills/import-files', (_, items) => importSkillFiles(
    (Array.isArray(items) ? items : []).slice(0, MAX_DROPPED).map(item => ({ path: String(item?.path ?? ''), replace: item?.replace === true })),
    { ...getOptions(), discard },
  ));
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
