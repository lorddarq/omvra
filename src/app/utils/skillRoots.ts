/** A folder the user picked for skills. The order of the list is the order Omvra looks in. */
export interface SkillRoot {
  root: string;
  source?: string;
  enabled?: boolean;
  trustStatus?: 'untrusted';
}

/** What a workflow does when the enabled folders do not have a skill it needs. */
export type SkillFallback = 'chain' | 'stop';

export interface GoalSkillRequirement {
  skillId: string;
  version?: string;
  source?: string;
  stage?: string;
  persona?: string;
}

export interface SkillRootReport {
  root: string;
  enabled: boolean;
  error: { code: string; message: string } | null;
  skills: Array<{ skillId: string; version: string | null; state: keyof typeof SKILL_STATE_LABELS }>;
}

export interface SkillResolution {
  ok: boolean;
  skillId: string;
  version?: string | null;
  source?: string;
  root?: string;
  fallback?: string | null;
  code?: string;
}

export function sanitizeSkillRoots(value: unknown, fallback: SkillRoot[] = []): SkillRoot[] {
  if (!Array.isArray(value)) return fallback;
  const seen = new Set<string>();
  return value.flatMap(item => {
    const root = typeof item?.root === 'string' ? item.root.trim() : '';
    if (!root || seen.has(root)) return [];
    seen.add(root);
    return [{
      root,
      source: 'omvra-configured',
      ...(item.enabled === false ? { enabled: false } : {}),
      // Any mark other than "trusted" is kept as a refusal, so a restore never widens trust.
      ...(item.trustStatus !== undefined && item.trustStatus !== 'trusted' ? { trustStatus: 'untrusted' as const } : {}),
    }];
  });
}

export const sanitizeSkillFallback = (value: unknown): SkillFallback => (value === 'stop' ? 'stop' : 'chain');

export function moveSkillRoot(roots: SkillRoot[], index: number, step: -1 | 1): SkillRoot[] {
  const target = index + step;
  if (index < 0 || index >= roots.length || target < 0 || target >= roots.length) return roots;
  const next = [...roots];
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}

export const SKILL_STATE_LABELS = {
  ready: 'Ready',
  overridden: 'A folder above has this one',
  untrusted: 'Not marked as trusted',
  altered: 'Changed since its manifest was written',
  unreadable: 'File missing or outside this folder',
  conflict: 'Two different skills share this name',
};

export const SKILL_ROOT_ERROR_LABELS: Record<string, string> = {
  ROOT_NOT_FOUND: 'Folder not found',
  ROOT_UNREADABLE: 'Omvra can’t read this folder',
  INVALID_MANIFEST: 'manifest.json isn’t valid, so nothing here is used',
};

const SOURCE_LABELS: Record<string, string> = {
  'omvra-bundled': 'Omvra',
  'agent-runtime': 'the agent',
  codebase: 'the project folder',
  'omvra-user': 'Omvra’s data folder',
};

export const folderName = (root: string) => root.split(/[\\/]/).filter(Boolean).at(-1) ?? root;

/** "From Omvra · version 1.2.0 · not in your skill folders" */
export function describeSkillSource({ source = '', root = '', version, fallback }: Pick<SkillResolution, 'source' | 'root' | 'version' | 'fallback'>): string {
  const from = source === 'omvra-configured' ? `your folder “${folderName(root)}”` : SOURCE_LABELS[source] ?? source;
  const reason = fallback === 'configured-root-miss' ? 'not in your skill folders'
    : fallback === 'configured-root-untrusted' ? 'the copy in your folders isn’t trusted'
    : fallback === 'configured-root-incompatible' ? 'the copy in your folders doesn’t fit'
    : '';
  return [`From ${from}`, version && version !== '0.0.0' ? `version ${version}` : '', reason].filter(Boolean).join(' · ');
}

const PROBLEM_LABELS: Record<string, string> = {
  MISSING_SKILL: 'Not found. An agent that has it can still report it when the run starts.',
  FALLBACK_NOT_ALLOWED: 'Not in your skill folders, and Settings says not to look further.',
  INCOMPATIBLE_SKILL: 'Found, but not in the version or source this step asks for.',
  CONFLICTING_SKILL: 'Two different skills in one folder share this name. Rename or remove one.',
  UNTRUSTED_SKILL: 'Found, but not trusted.',
  INTEGRITY_FAILURE: 'The file changed since its manifest was written.',
  INVALID_MANIFEST: 'Found in a manifest, but its file can’t be read.',
  SKILL_PERMISSION_DENIED: 'The agent isn’t allowed to use it.',
};

export const describeSkillProblem = (code = '') => PROBLEM_LABELS[code] ?? 'Can’t be used.';
