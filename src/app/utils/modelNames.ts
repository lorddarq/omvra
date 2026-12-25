import type { AgentProvider } from '../types.ts';
import { CLAUDE_SHORT_NAMES, checkClaudeModel, findListedModel, type ListedModel } from '../../../electron/domain/claude-model-names.mjs';
import { AGENT_PROVIDER_LABELS } from './agentPreferences.ts';

export { CLAUDE_SHORT_NAMES, type ListedModel };

export interface ModelProblem {
  message: string;
  /** A name that would work, offered as a button. */
  suggestion?: string;
}

/** What is wrong with a typed model name, if Omvra can tell. `listed` holds the models the connected apps report. */
export function getModelProblem(value: string | undefined, provider: AgentProvider | undefined, listed: ListedModel[]): ModelProblem | null {
  const model = value?.trim();
  if (!model) return null;
  if (provider === 'codex' || provider === 'acp') {
    if (!listed.length || listed.some(item => item.id === model)) return null;
    const suggestion = listed.find(item => item.id.toLowerCase() === model.toLowerCase())?.id;
    const app = provider === 'codex' ? AGENT_PROVIDER_LABELS.codex : 'Your agent app';
    return { message: `${app} doesn’t list this model.`, ...(suggestion ? { suggestion } : {}) };
  }
  // Without an agent app, the name may belong to any of them. Only a Claude name can be judged.
  if (!provider) {
    if (findListedModel(model, listed)) return null;
    const problem = checkClaudeModel(model);
    return !problem || problem.suggestion ? { message: 'Choose Claude as the agent app, or Claude won’t use this model.' } : null;
  }
  const problem = checkClaudeModel(model, listed);
  if (!problem) return null;
  return {
    message: [
      listed.length ? 'Your version of Claude Code doesn’t list this model, so it may not work.' : 'Claude Code may not know this name.',
      problem.effort && 'The effort level isn’t part of the model name.',
    ].filter(Boolean).join(' '),
    ...(problem.suggestion ? { suggestion: problem.suggestion } : {}),
  };
}
