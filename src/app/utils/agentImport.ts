// What an import of agent profiles would do, worked out before anything is saved.
import type { PersonUpdates } from '../hooks/usePeopleActions.ts';
import type { Person } from '../types.ts';
import { parseAgentConfigurationFile } from './agentConfiguration.ts';
import { readProfileFile, type AgentProfileDraft, type ParsedAgentMarkdown, type ProfileFile } from './agentMarkdown.ts';
import { AGENT_PROVIDER_LABELS, readAgentPreferences } from './agentPreferences.ts';

export interface ImportEntry {
  id: string;
  fileName: string;
  error?: string;
  /** As in the file, with the changes made during review. */
  profile?: AgentProfileDraft;
  notes: string[];
  /** Update the agent of the same name, or add another one. */
  choice: 'update' | 'add';
  /** Set when one agent is being replaced from a file, whatever name the file gives. */
  targetId?: string;
}

export type ImportStatus = 'new' | 'update' | 'unchanged' | 'needs-role' | 'needs-name' | 'duplicate' | 'unreadable';

export interface ImportChange {
  id: 'details' | 'agentInstructions' | 'agentOperationalInstructions';
  title: string;
  before: string;
  after: string;
  changed: boolean;
  /** The file says nothing about it, so what is there stays. */
  kept: boolean;
}

export interface ReviewedEntry {
  entry: ImportEntry;
  status: ImportStatus;
  label: string;
  tone?: 'positive' | 'info' | 'warning' | 'danger';
  /** Why it is skipped, or empty when it will be imported. */
  reason: string;
  /** The agent it can update. */
  match?: Person;
  updates?: PersonUpdates;
  changes: ImportChange[];
}

const NOT_SET = 'not set';
const sameName = (left: string, right: string) => left.trim().toLocaleLowerCase() === right.trim().toLocaleLowerCase();

const describeNotes = ({ ignored, unclear }: ParsedAgentMarkdown): string[] => [
  ignored.length > 0 && `Not used: ${[...new Set(ignored)].slice(0, 6).join(', ')}. A profile cannot give an agent tools or access.`,
  unclear.length > 0 && `Not understood, so left out: ${unclear.join(', ')}.`,
].filter((note): note is string => Boolean(note));

const MAX_EXPORT_FILE_BYTES = 10 * 1024 * 1024;

/** Markdown holds one agent. The JSON file from "Export profiles" holds all of them. */
export async function readAgentFiles(files: Array<Pick<File, 'name' | 'size' | 'arrayBuffer'>>): Promise<ProfileFile[]> {
  return (await Promise.all(files.map(file => (/\.json$/i.test(file.name) ? readExportFile(file) : readProfileFile(file))))).flat();
}

async function readExportFile(file: Pick<File, 'name' | 'size' | 'arrayBuffer'>): Promise<ProfileFile[]> {
  const fileName = file.name;
  const failed = (error: string): ProfileFile[] => [{ fileName, ok: false, error }];
  if (file.size > MAX_EXPORT_FILE_BYTES) return failed('This file is too large to be an export of agent profiles.');
  let content: unknown;
  try {
    content = JSON.parse(new TextDecoder().decode(await file.arrayBuffer()));
  } catch {
    return failed('Omvra couldn’t read this file. It may be damaged.');
  }
  const result = parseAgentConfigurationFile(content);
  if (result.ok === false) return failed(result.error);
  if (result.agents.length === 0) return failed('There are no agents in this file.');
  return result.agents.map(({ id, ...profile }): ProfileFile => ({ fileName, targetId: id, ok: true, parsed: { profile, ignored: [], unclear: [] } }));
}

export function createImportEntries(files: ProfileFile[], targetId?: string): ImportEntry[] {
  return files.map((file, index): ImportEntry => ({
    id: String(index),
    fileName: file.fileName,
    choice: 'update',
    ...(file.ok === true
      ? { profile: file.parsed.profile, notes: describeNotes(file.parsed), targetId: targetId ?? file.targetId }
      : { error: file.error, notes: [] }),
  }));
}

/** "Senior Engineer · Claude · claude-opus-5-6 · 6 preferred skills" */
export function describeSetup(person: Pick<Person, 'role'> & Partial<Person>): string {
  const { providerPreference, modelPreference, preferredSkills } = readAgentPreferences(person);
  return [
    person.role || `Role ${NOT_SET}`,
    providerPreference ? AGENT_PROVIDER_LABELS[providerPreference] : `Agent app ${NOT_SET}`,
    modelPreference || `Model ${NOT_SET}`,
    preferredSkills?.length ? `Skills: ${preferredSkills.join(', ')}` : 'No preferred skills',
    person.availableForSubagentDelegation ? 'Can help other agents' : 'Works only on its own tasks',
  ].join(' · ');
}

/** The whole profile after the import. Whatever the file leaves out stays as it is. */
function mergeProfile(profile: AgentProfileDraft, current?: Person): PersonUpdates {
  return {
    name: profile.name.trim(),
    role: profile.role?.trim() || current?.role || '',
    kind: 'agentic',
    agentInstructions: profile.agentInstructions ?? current?.agentInstructions,
    agentOperationalInstructions: profile.agentOperationalInstructions ?? current?.agentOperationalInstructions,
    availableForSubagentDelegation: profile.availableForSubagentDelegation ?? current?.availableForSubagentDelegation === true,
    ...readAgentPreferences({ ...current, ...profile }),
  };
}

function compare(profile: AgentProfileDraft, updates: PersonUpdates, current?: Person): ImportChange[] {
  const before = current ? `${current.name} · ${describeSetup(current)}` : '';
  const after = `${updates.name} · ${describeSetup(updates)}`;
  const text = (id: 'agentInstructions' | 'agentOperationalInstructions', title: string): ImportChange => {
    const old = current?.[id]?.trim() ?? '';
    const next = updates[id]?.trim() ?? '';
    return { id, title, before: old, after: next, changed: old !== next, kept: Boolean(current) && profile[id] === undefined };
  };
  return [
    { id: 'details', title: 'Role, model and skills', before, after, changed: before !== after, kept: false },
    text('agentInstructions', 'Behaviour'),
    text('agentOperationalInstructions', 'Operational instructions'),
  ];
}

const LABELS: Record<ImportStatus, [label: string, tone?: ReviewedEntry['tone']]> = {
  new: ['New', 'positive'], update: ['Matches agent', 'info'], unchanged: ['No changes'],
  'needs-role': ['Needs role', 'warning'], 'needs-name': ['Needs name', 'warning'], duplicate: ['Duplicate', 'warning'], unreadable: ['Can’t be read', 'danger'],
};

/** Decides what happens to each file. Read again after every change, against the agents as they are now. */
export function reviewImport(entries: ImportEntry[], people: Person[]): ReviewedEntry[] {
  const agents = people.filter(person => person.kind === 'agentic');
  const taken: Array<{ fileName: string; name: string; targetId?: string }> = [];
  return entries.map(entry => {
    const finish = (status: ImportStatus, reason = '', rest: Partial<ReviewedEntry> = {}): ReviewedEntry => (
      { entry, status, label: LABELS[status][0], tone: LABELS[status][1], reason, changes: [], ...rest }
    );
    if (!entry.profile) return finish('unreadable', entry.error);
    const { profile } = entry;
    const match = (entry.targetId && agents.find(agent => agent.id === entry.targetId)) || agents.find(agent => sameName(agent.name, profile.name));
    const target = entry.choice === 'update' ? match : undefined;
    const updates = mergeProfile(profile, target);
    const changes = compare(profile, updates, target);
    const details = { match, changes };
    if (!updates.name) return finish('needs-name', `${entry.fileName} is skipped until it has a name.`, details);
    if (!updates.role) return finish('needs-role', `${entry.fileName} is skipped until it has a role.`, details);
    const twin = taken.find(item => (target ? item.targetId === target.id : !item.targetId && sameName(item.name, updates.name)));
    if (twin) return finish('duplicate', `${entry.fileName} is skipped, because ${twin.fileName} is for the same agent.`, details);
    taken.push({ fileName: entry.fileName, name: updates.name, targetId: target?.id });
    if (target && changes.every(change => !change.changed)) return finish('unchanged', `${entry.fileName} is skipped, because ${target.name} already has all of it.`, details);
    return finish(target ? 'update' : 'new', '', { ...details, updates });
  });
}
