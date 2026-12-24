const { extractInstructionSkillIds, listAvailableSkills } = require('../services/skill-service.cjs');

// Tells the agent editor which skills Omvra knows, and which ones an agent's instructions name.
function registerSkillIpcHandlers({ ipcMain, getOptions }) {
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
}

module.exports = { registerSkillIpcHandlers };
