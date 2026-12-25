// Decides which model a task session runs on: task choice, then the agent, then the
// connection. The connection is itself resolved project first, then app default.

const { checkClaudeModel, findListedModel } = require('./claude-model-names.mjs');

const PROVIDER_BY_MODE = {
  'claude-stream-json-stdio': 'claude',
  'codex-app-server-stdio': 'codex',
  'acp-local-stdio': 'acp',
};
const PROVIDER_LABELS = { claude: 'Claude', codex: 'Codex', acp: 'another ACP agent' };

const text = value => typeof value === 'string' ? value.trim() : '';

function providerLabel(provider) {
  return typeof provider === 'string' && Object.hasOwn(PROVIDER_LABELS, provider) ? PROVIDER_LABELS[provider] : null;
}

function readAgentPreferences(person) {
  if (!person || (person.kind !== undefined && person.kind !== 'agentic')) return { model: null, provider: null, skills: [] };
  return {
    model: text(person.modelPreference || person.preferredModel) || null,
    provider: providerLabel(person.providerPreference) ? person.providerPreference : null,
    skills: (Array.isArray(person.preferredSkills) ? person.preferredSkills : []).map(text).filter(Boolean),
  };
}

function chooseModel({ requestedModel, assignee, profile, observation, connectionChecked = true } = {}) {
  const requested = text(requestedModel) || null;
  const { model: preferred, provider: preferredProvider } = readAgentPreferences(assignee);
  const connectionProvider = PROVIDER_BY_MODE[profile?.integrationMode] || null;
  const models = Array.isArray(observation?.models) ? observation.models : [];
  const isClaude = connectionProvider === 'claude';
  const advertised = model => isClaude ? Boolean(findListedModel(model, models)) : models.some(item => [item?.id, item?.model].includes(model));
  const fallback = text(profile?.modelPreference) || observation?.modelOrMode || null;
  const blockers = [];
  const warnings = [];
  const result = (effective, source, selected = null) => {
    // Claude Code's list is short and it can accept other models, so an unlisted name is sent with a warning.
    const typed = selected || text(profile?.modelPreference);
    const problem = isClaude && effective === typed ? checkClaudeModel(typed, models) : null;
    if (problem) warnings.push({ code: 'ACP_MODEL_NAME_UNRECOGNIZED', message: `${models.length ? 'Your version of Claude Code doesn’t list the model' : 'Claude Code may not know the model'} “${typed}”.${problem.suggestion ? ` ${problem.reason === 'unlisted' ? 'It offers' : 'Did you mean'} ${problem.suggestion}${problem.reason === 'unlisted' ? '.' : '?'}` : ''}` });
    return { requested, preferred, preferredProvider, effective, source, selected, blockers, warnings };
  };

  if (requested) {
    if (!isClaude && connectionChecked && models.length && !advertised(requested)) blockers.push({ code: 'ACP_MODEL_UNSUPPORTED', message: `The agent app doesn’t offer the model “${requested}”.` });
    else if (!models.length) warnings.push({ code: 'ACP_MODEL_UNVERIFIED', message: 'The agent app doesn’t list its models, so Omvra checks the model when work starts.' });
    return result(requested, 'task', requested);
  }

  const name = text(assignee?.name) || 'This agent';
  const instead = fallback ? `${fallback} will be used instead.` : 'The app’s usual model will be used instead.';
  // An ACP agent can front any provider, so its own model list decides, not its type.
  const otherProvider = preferredProvider && connectionProvider && preferredProvider !== connectionProvider
    && !(connectionProvider === 'acp' && preferred && advertised(preferred));
  if (otherProvider) {
    const wanted = providerLabel(preferredProvider);
    warnings.push({ code: 'ACP_AGENT_PROVIDER_MISMATCH', message: `${name} prefers ${preferred ? `${preferred} on ${wanted}` : wanted}, but this connection uses ${providerLabel(connectionProvider)}. ${instead}` });
  } else if (preferred) {
    // A stated Claude preference is passed on as written, listed or not.
    const unlisted = isClaude && preferredProvider === 'claude';
    if (advertised(preferred) || unlisted) return result(preferred, 'agent', preferred);
    warnings.push({
      code: 'ACP_PERSONA_MODEL_UNAVAILABLE',
      message: !isClaude
        ? `${name}’s model "${preferred}" is not offered by this connection. ${instead}`
        : `${name}’s model "${preferred}" has no provider set, so Omvra can’t tell if this connection offers it. ${instead}`,
    });
  }
  return result(fallback, 'connection');
}

// What the runtime says it started with, when it says anything.
function reportedModel(configuration) {
  return text(configuration?.model) || text(configuration?.models?.currentModelId) || null;
}

// Short names such as "opus" match the full name the provider reports.
function isSameModel(expected, actual) {
  return !expected || !actual || actual.toLowerCase().includes(expected.toLowerCase());
}

module.exports = { chooseModel, isSameModel, providerLabel, readAgentPreferences, reportedModel };
