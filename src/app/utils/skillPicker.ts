import type { AgentProvider } from '../types.ts';
import { AGENT_PROVIDER_LABELS, MAX_SKILL_LENGTH, skillKey } from './agentPreferences.ts';

export interface CatalogSkill {
  skillId: string;
  summary: string;
  source: string;
  root: string;
  /** Why it can't be used, as a code from the main process. */
  problem: string | null;
}

export interface SkillCatalog {
  skills: CatalogSkill[];
  /** Where dropped files are saved. */
  folder: { root: string; label: string; isNew: boolean; problem: string | null };
}

export type DroppedSkill =
  | { path: string; name: string; status: 'new' | 'saved'; from: string; canReplace: boolean; overrides: boolean; isLong: boolean }
  | { path: string; name: string; status: 'refused'; message: string };

/** The names in what someone typed, without repeats. */
export function splitSkillNames(text: string): string[] {
  const seen = new Set<string>();
  return text.split(',').map(name => name.trim().slice(0, MAX_SKILL_LENGTH)).filter(name => {
    const key = skillKey(name);
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** Skills that hold every typed word come first, then those that hold a similar one. */
export function searchSkills<T extends { skillId: string; summary: string }>(skills: T[], query: string): T[] {
  const words = skillKey(query).split('-').filter(Boolean);
  if (words.length === 0) return skills;
  return skills.map(skill => {
    const text = `${skill.skillId} ${skill.summary}`.toLowerCase();
    const isFull = words.every(word => text.includes(word));
    // "testing" should also find "testable".
    const isClose = words.some(word => word.length >= 4 && text.includes(word.slice(0, Math.max(4, word.length - 3))));
    return { skill, score: isFull ? 2 : isClose ? 1 : 0 };
  }).filter(item => item.score > 0).sort((first, second) => second.score - first.score).map(item => item.skill);
}

const providerName = (provider?: AgentProvider) => provider && provider !== 'acp' ? AGENT_PROVIDER_LABELS[provider] : 'its provider';

export const describeByName = (agent: string, provider?: AgentProvider) => `Not found in Omvra. ${agent} will use it from ${providerName(provider)} if it is installed there.`;
export const describeAddedByName = (provider?: AgentProvider) => `Added by name, used from ${providerName(provider)}`;

/** The line under the name of a dropped file. */
export function describeDropped(item: DroppedSkill, isReplacing: boolean, provider?: AgentProvider): string {
  if (item.status === 'refused') return item.message;
  const parts = [item.status === 'new' ? `From ${item.from}.` : isReplacing ? 'Replaces the version in your skills folder.' : 'Already in your skills folder. The saved version is kept.'];
  if (item.overrides) parts.push('Used instead of Omvra’s own skill with this name.');
  if (item.isLong && (item.status === 'new' || isReplacing)) parts.push(`Too long for Omvra to pass on, so it is used only if ${providerName(provider)} has it too.`);
  return parts.length === 1 ? parts[0].replace(/^(From .*)\.$/, '$1') : parts.join(' ');
}
