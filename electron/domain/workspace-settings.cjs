// The preferences that are rules about the shared work, or reading style. Only these
// fields travel between computers. Everything else in the preferences, such as the MCP
// token and folder paths, stays here, and so does any field added there later.
const { isDeepStrictEqual } = require('node:util');
const { isPlainObject } = require('./store-diff.cjs');

const PREFERENCES_KEY = 'omvra.preferences.v1';
const SETTINGS_KEY = 'omvra.workspaceSettings.v1';

/** The same values as in the interface; a test compares them. */
const DEFAULTS = Object.freeze({
  autoArchivePolicy: { mode: 'off', days: 365 },
  executionLoadStatusIds: ['in-progress'],
  pipelineLoadStatusIds: ['open'],
  skillFallback: 'chain',
  markdownAppearance: {
    listIndent: '0rem', taskIndent: '1rem', blockSpacing: '1rem', listBlockSpacing: '1rem', listItemSpacing: '1rem', codeBlockSpacing: '1rem',
    inlineCodePaddingX: '0.25rem', inlineCodePaddingY: '0.125rem', inlineCodeBg: '#000000', inlineCodeColor: '#9feec8', inlineCodeRadius: '0.25rem',
    inlineCodeMarginX: '0.125rem', inlineCodeMarginY: '0', preformattedPaddingX: '0', preformattedPaddingY: '0', preformattedBg: '#ffffff00',
    preformattedColor: '#1f2937', preformattedRadius: '0',
  },
});
const FIELDS = Object.keys(DEFAULTS);

// A saved `undefined` and a missing field mean the same.
const plain = value => (value === undefined ? undefined : JSON.parse(JSON.stringify(value)));
const same = (a, b) => isDeepStrictEqual(plain(a), plain(b));
const valueIn = (preferences, field) => plain(preferences?.[field]) ?? plain(DEFAULTS[field]);

/**
 * The shared record for these preferences, or `previous` itself when nothing changed.
 * A field nobody ever changed is left out, so a default never beats another computer's choice.
 */
function toWorkspaceSettings(preferences, previous, changedAt) {
  const next = isPlainObject(previous) ? { ...previous } : {};
  for (const field of FIELDS) {
    const value = valueIn(preferences, field);
    if (next[field] !== undefined ? !same(next[field], value) : !same(value, DEFAULTS[field])) next[field] = value;
  }
  if (!isPlainObject(previous)) return next; // When these were chosen is unknown.
  return same(next, previous) ? previous : { ...next, updatedAt: changedAt };
}

/** The preferences with the shared fields filled in, or `preferences` itself when they already match. */
function fromWorkspaceSettings(settings, preferences) {
  const changes = FIELDS.map(field => [field, valueIn(settings, field)]).filter(([field, value]) => !same(value, valueIn(preferences, field)));
  return changes.length ? { ...preferences, ...Object.fromEntries(changes) } : preferences;
}

module.exports = { DEFAULTS, PREFERENCES_KEY, SETTINGS_KEY, fromWorkspaceSettings, toWorkspaceSettings };
