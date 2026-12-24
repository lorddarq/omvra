const test = require('node:test');
const assert = require('node:assert/strict');
const { applyAppearance, getThemeSource, getWindowBackground } = require('./appearance.cjs');

test('only a saved dark or system choice changes the light look', () => {
  assert.deepEqual([undefined, null, {}, { appearance: 'blue' }, { appearance: 'light' }, { appearance: 'dark' }, { appearance: 'system' }].map(getThemeSource),
    ['light', 'light', 'light', 'light', 'light', 'dark', 'system']);
});

test('the theme is set only when the choice changes, because setting it redraws every window', () => {
  let writes = 0;
  let source = 'system';
  const nativeTheme = { get themeSource() { return source; }, set themeSource(value) { source = value; writes += 1; } };
  applyAppearance(nativeTheme, { appearance: 'dark' });
  applyAppearance(nativeTheme, { appearance: 'dark', condensedUI: true });
  assert.deepEqual([source, writes], ['dark', 1]);
});

test('the window starts in the color of its look', () => {
  assert.notEqual(getWindowBackground({ shouldUseDarkColors: true }), getWindowBackground({ shouldUseDarkColors: false }));
});
