// Claude Code says which models it offers, and that list decides. The rules below only read
// what someone typed, and stand in while there is no list.

/** Short names mean the newest model of that kind that Claude Code knows. Suggested until its own list is there. */
export const CLAUDE_SHORT_NAMES = [
  { id: 'opus', label: 'Opus' },
  { id: 'sonnet', label: 'Sonnet' },
  { id: 'haiku', label: 'Haiku' },
  { id: 'fable', label: 'Fable' },
];

const FAMILY = 'opus|sonnet|haiku|fable|mythos';
const SHORT_NAME = /^(?:opus|sonnet|haiku|fable|best|opusplan|default)(?:\[1m\])?$/;
const FULL_NAMES = [
  // claude-opus-5-6, claude-opus-4-5-20251101 and claude-opus-4-5@20251101
  new RegExp(`^claude-(?:${FAMILY})-\\d{1,2}(?:-\\d{1,2})?(?:[-@]\\d{8})?(?:\\[1m\\])?$`),
  // claude-3-5-sonnet-20241022
  new RegExp(`^claude-\\d(?:-\\d)?-(?:${FAMILY})(?:[-@](?:\\d{8}|latest))?$`),
  // Amazon Bedrock names and addresses
  /^(?:[a-z-]+\.)?anthropic\.claude-[a-z0-9.:-]+(?:\[1m\])?$/,
  /^arn:aws[a-z-]*:bedrock:\S+$/,
];
const EFFORT = /(?:^|[^a-z])(low|medium|high|xhigh|max)$/;

const isWellFormed = name => SHORT_NAME.test(name) || FULL_NAMES.some(pattern => pattern.test(name));
/** The same model without its date or context size. */
const base = name => name.replace(/\[1m\]$/, '').replace(/[-@]\d{8}$/, '');

/** The listed model this name stands for, by its own name or by the full name behind it. */
export function findListedModel(value, listed) {
  const name = typeof value === 'string' ? value.trim() : '';
  if (!name || !Array.isArray(listed)) return undefined;
  return listed.find(model => model.id === name)
    ?? listed.find(model => [model.id, model.resolved].some(known => known && base(known) === base(name)));
}

function readTypedName(name) {
  const lower = name.toLowerCase();
  const effort = lower.match(EFFORT)?.[1] ?? null;
  const plain = effort ? lower.slice(0, -effort.length).replace(/[^a-z0-9\]]+$/, '') : lower;
  if (isWellFormed(plain)) return { meant: plain, effort };
  // "Opus5.6", "Claude Opus 5.6", "opus-5-6" and "5.6 opus"
  const words = plain.replace(/^claude/, '').replace(/[\s._-]+/g, ' ').trim();
  const [, before, family, after] = words.match(new RegExp(`^(\\d{1,2}(?: \\d{1,2})?)? ?(${FAMILY}) ?(\\d{1,2}(?: \\d{1,2})?)?$`)) ?? [];
  const version = after || before;
  const meant = !family || (before && after) ? null
    : version ? `claude-${family}-${version.replace(' ', '-')}`
    : family === 'mythos' ? null : family;
  return { meant, effort };
}

/**
 * Null when the name is fine. Otherwise `reason` is "unlisted" for a proper name that Claude Code
 * doesn't list, or "unknown", with the closest name to use instead and any effort level found in it.
 */
export function checkClaudeModel(value, listed = []) {
  const name = typeof value === 'string' ? value.trim() : '';
  if (!name || SHORT_NAME.test(name) || findListedModel(name, listed)) return null;
  const wellFormed = isWellFormed(name);
  if (!listed.length && wellFormed) return null;
  const { meant, effort } = wellFormed ? { meant: name, effort: null } : readTypedName(name);
  const reason = wellFormed ? 'unlisted' : 'unknown';
  if (!listed.length || !meant) return { reason, suggestion: meant, effort };
  if (SHORT_NAME.test(meant)) return { reason, suggestion: meant, effort };
  const family = meant.match(new RegExp(FAMILY))?.[0];
  const match = findListedModel(meant, listed)
    ?? listed.find(model => family && [model.id, model.resolved].some(known => known?.includes(family)));
  return { reason, suggestion: match?.id ?? null, effort };
}
