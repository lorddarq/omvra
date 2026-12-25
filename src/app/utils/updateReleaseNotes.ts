export interface ReleaseNote {
  /** The words the notes put in bold first, such as the name of a feature. */
  lead: string | null;
  text: string;
}

export interface ReleaseNoteSection {
  title: string | null;
  notes: ReleaseNote[];
}

const LIST_ITEM = /^\s*(?:[-*•]|\d+\.)\s+(.*)$/;
const HEADING = /^\s*#{1,6}\s+(.*)$/;
const NOT_NEWS = /^(?:(?:changes|what['’]s new|whats new|release notes?):?|version\s+v?\d[\w.-]*)$/i;
const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

/**
 * Release notes as sections with separate notes. They are written in Markdown, but
 * the updater gets them from GitHub as HTML, so the structure is read from both.
 */
export function parseReleaseNotes(source: string | null | undefined): ReleaseNoteSection[] {
  const sections: ReleaseNoteSection[] = [];
  const seen = new Set<string>();
  let section: ReleaseNoteSection = { title: null, notes: [] };
  let open: string[] | null = null;

  const finishNote = () => {
    const note = open && toNote(open.join(' '));
    open = null;
    if (!note?.text && !note?.lead) return;
    const key = `${note.lead ?? ''} ${note.text}`;
    if (NOT_NEWS.test(key.trim()) || seen.has(key)) return;
    seen.add(key);
    section.notes.push(note);
  };
  const finishSection = () => {
    finishNote();
    if (section.notes.length > 0) sections.push(section);
  };

  for (const line of htmlToLines(source ?? '').split('\n')) {
    const heading = HEADING.exec(line);
    const item = LIST_ITEM.exec(line);
    if (heading) {
      finishSection();
      const title = plain(heading[1]);
      section = { title: title && !NOT_NEWS.test(title) ? title : null, notes: [] };
    } else if (item) {
      finishNote();
      open = [item[1]];
    } else if (!line.trim()) finishNote();
    else if (NOT_NEWS.test(plain(line))) finishNote();
    else (open ??= []).push(line.trim());
  }
  finishSection();
  return sections;
}

/**
 * A few notes for a small space. A list above the first heading is the author's own
 * choice. Without one: the first note of each section, then the next ones.
 */
export function pickHighlights(allSections: ReleaseNoteSection[], count = 3): ReleaseNote[] {
  const sections = allSections[0]?.title === null ? allSections.slice(0, 1) : allSections;
  const highlights: ReleaseNote[] = [];
  const longest = Math.max(0, ...sections.map(section => section.notes.length));
  for (let index = 0; index < longest; index += 1) {
    for (const { notes } of sections) {
      if (highlights.length === count) return highlights;
      if (notes[index]) highlights.push({ ...notes[index], text: firstSentence(notes[index].text) });
    }
  }
  return highlights;
}

export function releasePageUrl(version: string) {
  return `https://github.com/lorddarq/omvra/releases/tag/${encodeURIComponent(`v${version}`)}`;
}

/** Turns the tags that carry structure into their Markdown, and drops the rest. */
function htmlToLines(source: string) {
  return source
    .replace(/\r\n?/g, '\n')
    .replace(/<h[1-6]\b[^>]*>\s*/gi, '\n\n## ')
    .replace(/<li\b[^>]*>\s*(?:<p\b[^>]*>\s*)?/gi, '\n- ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/?(?:strong|b)>/gi, '**')
    .replace(/<\/(?:h[1-6]|li|ul|ol|p|div)>/gi, '\n\n')
    .replace(/<\/?[a-z][^>]*>/gi, '')
    .replace(/&(?:#(\d+)|#x([\da-f]+)|([a-z]+));/gi, (match, decimal, hex, name) => {
      if (name) return ENTITIES[name.toLowerCase()] ?? match;
      const code = decimal ? Number(decimal) : Number.parseInt(hex, 16);
      return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : match;
    });
}

function toNote(source: string): ReleaseNote {
  const match = /^\*\*(.+?)\*\*\s*(.*)$/.exec(source.trim());
  return match ? { lead: plain(match[1]), text: plain(match[2]) } : { lead: null, text: plain(source) };
}

function plain(source: string) {
  return source.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/\*\*|`/g, '').replace(/\s+/g, ' ').trim();
}

function firstSentence(text: string) {
  return /^.*?[.!?](?=\s+\p{Lu}|$)/u.exec(text)?.[0] ?? text;
}
