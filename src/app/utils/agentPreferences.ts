import type { AgentProvider, Person } from '../types.ts';

export type AgentPreferences = Pick<Person, 'modelPreference' | 'providerPreference' | 'preferredSkills'>;

export const AGENT_PROVIDER_LABELS: Record<AgentProvider, string> = {
  claude: 'Claude',
  codex: 'Codex',
  acp: 'Another agent app',
};

const MAX_MODEL_LENGTH = 256;
export const MAX_SKILLS = 12;
export const MAX_SKILL_LENGTH = 160;

const cleanText = (value: unknown, maxLength: number) => typeof value === 'string' ? value.trim().slice(0, maxLength) : '';

// An empty skills list is kept: it means someone removed them all, so nothing is suggested again.
export function sanitizePreferredSkills(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const seen = new Set<string>();
  return value.map(item => cleanText(item, MAX_SKILL_LENGTH)).filter(skill => {
    const key = skill.toLowerCase();
    if (!skill || seen.has(key)) return false;
    seen.add(key);
    return true;
  }).slice(0, MAX_SKILLS);
}

/** The id Omvra files a skill under, so "React Best Practices" matches react-best-practices. */
export const skillKey = (name: string) => name.replace(/\.md$/i, '').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-+|-+$/g, '').toLowerCase();

/** Only the fields that hold something, so agents without preferences keep their current shape. */
export function readAgentPreferences(value: object): AgentPreferences {
  const candidate = value as Record<string, unknown>;
  const modelPreference = cleanText(candidate.modelPreference, MAX_MODEL_LENGTH);
  const providerPreference = candidate.providerPreference as AgentProvider;
  const preferredSkills = sanitizePreferredSkills(candidate.preferredSkills);
  return {
    ...(modelPreference ? { modelPreference } : {}),
    ...(typeof providerPreference === 'string' && Object.hasOwn(AGENT_PROVIDER_LABELS, providerPreference) ? { providerPreference } : {}),
    ...(preferredSkills ? { preferredSkills } : {}),
  };
}

/** Replaces whatever preferences a record carries; people who are not agents have none. */
export function withAgentPreferences<T extends { kind: Person['kind'] }>(person: T, source: object): T {
  const { modelPreference: _model, providerPreference: _provider, preferredSkills: _skills, ...rest } = person as T & AgentPreferences;
  return { ...rest, ...(person.kind === 'agentic' ? readAgentPreferences(source) : {}) } as T;
}
