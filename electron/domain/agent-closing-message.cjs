// The last thing an agent said in a run, made safe to keep: secrets removed, newest text kept, and bounded.
const MAX_CLOSING_MESSAGE_BYTES = 4096;
const REMOVED = '[removed]';
const SECRETS = [
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|$)/g, REMOVED],
  [/\b(?:sk|pk|rk)[-_][A-Za-z0-9_-]{16,}/g, REMOVED],
  [/\bgh[a-z]_[A-Za-z0-9]{20,}|\bgithub_pat_[A-Za-z0-9_]{20,}|\bglpat-[A-Za-z0-9_-]{16,}/g, REMOVED],
  [/\bxox[a-z]-[A-Za-z0-9-]{10,}/g, REMOVED],
  [/\b(?:AKIA|ASIA)[A-Z0-9]{16}\b|\bAIza[A-Za-z0-9_-]{30,}/g, REMOVED],
  [/\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]*/g, REMOVED],
  [/\b(bearer\s+)[A-Za-z0-9._~+/=-]{12,}/gi, `$1${REMOVED}`],
  [/([a-z][a-z0-9+.-]*:\/\/[^\s/:@]*:)[^\s/@]+@/gi, `$1${REMOVED}@`],
  [/((?:api[-_ ]?key|access[-_ ]?key|secret|token|password|passwd|credential)[a-z0-9_-]*["'`]?\s*[:=]\s*["'`]?)[^\s"'`,;]{6,}/gi, `$1${REMOVED}`],
];

function closingMessage(value) {
  if (typeof value !== 'string') return '';
  // Remove secrets before shortening, so a cut can never leave half of one behind.
  const text = SECRETS.reduce((result, [pattern, replacement]) => result.replace(pattern, replacement), value)
    .replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '')
    .trim();
  if (Buffer.byteLength(text) <= MAX_CLOSING_MESSAGE_BYTES) return text;
  const bytes = Buffer.from(text);
  let start = bytes.length - (MAX_CLOSING_MESSAGE_BYTES - Buffer.byteLength('…'));
  while ((bytes[start] & 0xc0) === 0x80) start++;
  return `…${bytes.subarray(start).toString('utf8')}`;
}

module.exports = { closingMessage, MAX_CLOSING_MESSAGE_BYTES };
