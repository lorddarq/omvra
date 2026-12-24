// Agent profiles as Markdown: one file per agent. The format is described in docs/architecture/agent-profile-markdown.md.
// Everything read from a file is text to show and store. Nothing in it is run, and nothing in it gives access.
import type { Person } from '../types.ts';
import type { PortableAgentConfiguration } from './agentConfiguration.ts';
import { AGENT_PROVIDER_LABELS, readAgentPreferences, sanitizePreferredSkills } from './agentPreferences.ts';

export const MAX_PROFILE_FILE_BYTES = 256 * 1024;
export const MAX_PROFILE_FILES = 50;
const MAX_LINE_FIELD = 160;

type SectionId = 'agentInstructions' | 'agentOperationalInstructions';
const SECTIONS: Array<{ id: SectionId; title: string; pattern: RegExp }> = [
  { id: 'agentInstructions', title: 'Behaviour', pattern: /^##[ \t]+behaviou?r[ \t]*$/i },
  { id: 'agentOperationalInstructions', title: 'Operational instructions', pattern: /^##[ \t]+operational instructions[ \t]*$/i },
];
/** A line that would be taken for one of the headings, with or without backslashes in front. */
const HEADING_LIKE = /^\\*##[ \t]+(?:behaviou?r|operational instructions)[ \t]*$/i;

export const AGENT_TEMPLATE = `# Edgar
Role: Senior Full-stack Engineer
Provider: Claude
Model: claude-opus-5-6
Skills: react-best-practices, react-data-fetching
Sub-agent: yes

## Behaviour
How this agent approaches its work.

## Operational instructions
Tools, checks and handoff expectations.
`;

const oneLine = (value: string) => value.replace(/\s+/g, ' ').trim();
/** "none" stands for an empty list, so a skill of that name is written with a backslash. */
const writeSkill = (skill: string) => oneLine(skill).replace(/\\/g, '\\\\').replace(/,/g, '\\,').replace(/^none$/i, '\\$&');
const readSkills = (value: string) => (/^none$/i.test(value) ? [] : (value.match(/(?:\\.|[^,\\]|\\$)+/g) ?? []).map(skill => skill.trim().replace(/\\(.)/g, '$1')));

export function buildAgentMarkdown(person: Omit<PortableAgentConfiguration, 'id'>): string {
  const preferences = readAgentPreferences(person);
  const header = [
    `# ${oneLine(person.name)}`,
    `Role: ${oneLine(person.role)}`,
    preferences.providerPreference && `Provider: ${AGENT_PROVIDER_LABELS[preferences.providerPreference]}`,
    preferences.modelPreference && `Model: ${oneLine(preferences.modelPreference)}`,
    preferences.preferredSkills && `Skills: ${preferences.preferredSkills.map(writeSkill).join(', ') || 'none'}`,
    `Sub-agent: ${person.availableForSubagentDelegation ? 'yes' : 'no'}`,
  ].filter(Boolean).join('\n');
  const sections = SECTIONS.filter(section => person[section.id]?.trim()).map(section => (
    `## ${section.title}\n${person[section.id]!.trim().split('\n').map(line => (HEADING_LIKE.test(line) ? `\\${line}` : line)).join('\n')}`
  ));
  return `${[header, ...sections].join('\n\n')}\n`;
}

/** What a file says. A field that is not in the file is left out, so it is never mistaken for an empty one. */
export type AgentProfileDraft = Partial<Omit<PortableAgentConfiguration, 'id'>> & { name: string };

export interface ParsedAgentMarkdown {
  profile: AgentProfileDraft;
  /** Settings in the file that Omvra does not use, such as a list of tools. */
  ignored: string[];
  /** Settings Omvra knows, with a value it does not. */
  unclear: string[];
}

function readProvider(value: string) {
  const wanted = value.toLowerCase();
  return Object.entries(AGENT_PROVIDER_LABELS).find(([id, label]) => wanted === id || wanted === label.toLowerCase())?.[0] as Person['providerPreference'];
}

function readField(key: string, value: string, result: ParsedAgentMarkdown): boolean {
  const { profile, unclear } = result;
  const text = oneLine(value);
  switch (key.toLowerCase()) {
    case 'name': if (text) profile.name = text.slice(0, MAX_LINE_FIELD); return true;
    case 'role': if (text) profile.role = text.slice(0, MAX_LINE_FIELD); return true;
    case 'provider': {
      const provider = readProvider(text);
      if (provider) profile.providerPreference = provider;
      else if (text) unclear.push(`Provider “${text.slice(0, 40)}”`);
      return true;
    }
    case 'model': Object.assign(profile, readAgentPreferences({ modelPreference: text })); return true;
    case 'skills': if (text) profile.preferredSkills = sanitizePreferredSkills(readSkills(text)); return true;
    case 'sub-agent':
      if (/^(yes|no)$/i.test(text)) profile.availableForSubagentDelegation = text.toLowerCase() === 'yes';
      else if (text) unclear.push(`Sub-agent “${text.slice(0, 40)}”`);
      return true;
    default: return false;
  }
}

const nameFromFile = (fileName: string) => {
  const words = fileName.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim();
  return (words ? words[0].toUpperCase() + words.slice(1) : 'Imported agent').slice(0, MAX_LINE_FIELD);
};

export function parseAgentMarkdown(source: string, fileName: string): ParsedAgentMarkdown {
  const lines = source.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split('\n');
  const result: ParsedAgentMarkdown = { profile: { name: '' }, ignored: [], unclear: [] };
  let index = 0;
  const skipEmpty = () => { while (index < lines.length && !lines[index].trim()) index += 1; };
  const readLine = () => /^([A-Za-z][A-Za-z-]*):(?:[ \t]+(.*))?$/.exec(lines[index]);

  skipEmpty();
  // The block other agent apps put on top, between two lines of dashes.
  const end = lines[index]?.trim() === '---' ? lines.findIndex((line, at) => at > index && line.trim() === '---') : -1;
  if (end !== -1) {
    for (index += 1; index < end; index += 1) {
      const field = readLine();
      if (field && !readField(field[1], (field[2] ?? '').trim().replace(/^(["'])(.*)\1$/, '$2').replace(/^\[(.*)\]$/, '$1'), result)) result.ignored.push(field[1]);
    }
    index = end + 1;
    skipEmpty();
  }
  const heading = /^#[ \t]+(.+)$/.exec(lines[index] ?? '');
  if (heading) {
    result.profile.name = oneLine(heading[1]).slice(0, MAX_LINE_FIELD);
    index += 1;
  }
  for (skipEmpty(); index < lines.length; index += 1) {
    const field = readLine();
    if (!field || !readField(field[1], field[2] ?? '', result)) break;
  }

  // Text without a heading belongs to how the agent behaves.
  let section: SectionId = 'agentInstructions';
  const seen = new Set<SectionId>();
  const text: Record<SectionId, string[]> = { agentInstructions: [], agentOperationalInstructions: [] };
  for (const line of lines.slice(index)) {
    const next = SECTIONS.find(item => item.pattern.test(line) && !seen.has(item.id));
    if (next) {
      section = next.id;
      seen.add(next.id);
    } else text[section].push(line.startsWith('\\') && HEADING_LIKE.test(line) ? line.slice(1) : line);
  }
  SECTIONS.forEach(({ id }) => {
    const value = text[id].join('\n').trim();
    if (value) result.profile[id] = value;
  });
  result.profile.name ||= nameFromFile(fileName);
  return result;
}

/** targetId: the agent this profile was exported from. */
export type ProfileFile = { fileName: string; targetId?: string } & ({ ok: true; parsed: ParsedAgentMarkdown } | { ok: false; error: string });

export async function readProfileFile(file: Pick<File, 'name' | 'size' | 'arrayBuffer'>): Promise<ProfileFile> {
  const failed = (error: string): ProfileFile => ({ fileName: file.name, ok: false, error });
  if (!/\.(md|markdown)$/i.test(file.name)) return failed('This is not a Markdown file. Its name should end in .md.');
  if (file.size > MAX_PROFILE_FILE_BYTES) return failed(`This file is larger than ${MAX_PROFILE_FILE_BYTES / 1024} KB, which is too much for a profile.`);
  let source: string;
  try {
    source = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer());
  } catch {
    return failed('This file could not be read as text. It may be damaged.');
  }
  // eslint-disable-next-line no-control-regex
  if (/\u0000/.test(source)) return failed('This file could not be read as text. It may be damaged.');
  if (!source.trim()) return failed('This file is empty.');
  return { fileName: file.name, ok: true, parsed: parseAgentMarkdown(source, file.name) };
}
