export interface ListedModel { id: string; label?: string; resolved?: string }
export const CLAUDE_SHORT_NAMES: Array<{ id: string; label: string }>;
export function findListedModel(value: unknown, listed: ListedModel[]): ListedModel | undefined;
export function checkClaudeModel(value: unknown, listed?: ListedModel[]): { reason: 'unlisted' | 'unknown'; suggestion: string | null; effort: string | null } | null;
