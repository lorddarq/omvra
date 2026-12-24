// The saved look also colors the title bar, native menus and dialogs, so it is set on Electron itself.
const WINDOW_BACKGROUND = { light: '#ffffff', dark: '#27272a' };

function getThemeSource(preferences) {
  return ['dark', 'system'].includes(preferences?.appearance) ? preferences.appearance : 'light';
}

function applyAppearance(nativeTheme, preferences) {
  const source = getThemeSource(preferences);
  if (nativeTheme.themeSource !== source) nativeTheme.themeSource = source;
}

// Shown until the page has drawn, so a dark window does not start with a white flash.
function getWindowBackground(nativeTheme) {
  return nativeTheme.shouldUseDarkColors ? WINDOW_BACKGROUND.dark : WINDOW_BACKGROUND.light;
}

module.exports = { applyAppearance, getThemeSource, getWindowBackground };
