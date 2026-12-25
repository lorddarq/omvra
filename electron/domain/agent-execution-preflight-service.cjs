const crypto = require('node:crypto');
const { chooseModel } = require('./agent-model-choice.cjs');
const { splitTaskDescription } = require('./agent-runtime-context-pack.cjs');

const TERMINAL_ATTEMPT_STATES = new Set(['submitted', 'completed', 'stopped', 'failed']);
const MAX_REQUIRED_CAPABILITIES = 20;

function createAgentExecutionPreflightService({
  getTaskById,
  listTasks,
  readAttempts,
  readObservations,
  resolveRuntimeProfile,
  resolveTaskContext,
  startContributionAttempt,
  normalizeString,
}) {
  const required = { getTaskById, listTasks, readAttempts, readObservations, resolveRuntimeProfile, resolveTaskContext, startContributionAttempt, normalizeString };
  for (const [name, value] of Object.entries(required)) {
    if (typeof value !== 'function') throw new TypeError(`createAgentExecutionPreflightService requires ${name}.`);
  }

  const issue = (code, message, details = {}) => ({ code, message, ...details });
  const hash = value => crypto.createHash('sha256').update(JSON.stringify(value)).digest('hex');

  function prepare(store, input = {}) {
    const taskId = normalizeString(input.taskId);
    const contributionId = normalizeString(input.contributionId);
    const blockers = [];
    const warnings = [];
    if (!taskId) return { ok: false, canStart: false, blockers: [issue('TASK_ID_REQUIRED', 'taskId is required.')], warnings };

    const task = getTaskById(store, taskId);
    if (!task) return { ok: false, canStart: false, blockers: [issue('TASK_NOT_FOUND', `Task "${taskId}" was not found.`)], warnings };
    const taskRevision = Number(task.__mcpRevision || 0);
    if (task.archived === true) blockers.push(issue('TASK_ARCHIVED', 'This task is archived. Bring it back before you start work.'));

    const context = resolveTaskContext(store, taskId);
    if (!context.canStart) blockers.push(issue(context.error || 'TASK_CONTEXT_UNAVAILABLE', context.message || 'Omvra couldn’t read this task. Try again.'));
    else if (!context.ok) warnings.push(issue(context.error || 'TASK_CONTEXT_FALLBACK', context.message || 'The agent’s profile isn’t available, so it will work without its own instructions.'));

    if (context.workspaceResolution?.status === 'link-again') {
      blockers.push(issue('PROJECT_FOLDER_NOT_LINKED', 'This folder was chosen on another computer. Edit the project or task and choose the folder on this one.'));
    }

    const allTasks = listTasks(store);
    const taskById = new Map(allTasks.map(item => [item.id, item]));
    const dependencies = (Array.isArray(task.dependencyIds) ? task.dependencyIds : []).map((dependencyId) => {
      const dependency = taskById.get(dependencyId);
      const eligible = dependency?.status === 'done';
      if (!eligible) {
        const dependencyTitle = normalizeString(dependency?.title);
        const message = !dependency
          ? 'A dependency task no longer exists. Remove it from this task\'s dependencies.'
          : `This task waits for “${dependencyTitle || 'Untitled task'}”, which isn’t done yet.`;
        blockers.push(issue('TASK_DEPENDENCY_INELIGIBLE', message, { dependencyId, ...(dependencyTitle ? { dependencyTitle } : {}) }));
      }
      return { taskId: dependencyId, status: dependency?.status || 'missing', eligible };
    });

    let contribution = null;
    if (contributionId) {
      contribution = task.collaboration?.contributions?.find(item => item.id === contributionId) || null;
      if (!contribution) blockers.push(issue('CONTRIBUTION_NOT_FOUND', `Contribution "${contributionId}" was not found on this task.`));
      else if (!['pending', 'revision-requested'].includes(contribution.state)) {
        blockers.push(issue('CONTRIBUTION_NOT_STARTABLE', `Contribution "${contributionId}" is ${contribution.state}.`));
      }
    }

    const activeAttempt = contributionId
      ? readAttempts(store).find(item => item?.taskId === taskId && item.contributionId === contributionId && !TERMINAL_ATTEMPT_STATES.has(item.state))
      : null;
    if (activeAttempt) blockers.push(issue('ACP_EXECUTION_ALREADY_ACTIVE', 'An agent is already working on this.', { executionAttemptId: activeAttempt.id }));

    const projectId = normalizeString(input.projectId)
      || (Array.isArray(task.projectIds) ? normalizeString(task.projectIds[0]) : '')
      || normalizeString(task.swimlaneId);
    const runtime = resolveRuntimeProfile(store, {
      executionProfileId: normalizeString(input.executionProfileId) || undefined,
      projectId: projectId || undefined,
    });
    if (!runtime.ok) blockers.push(issue(
      runtime.state === 'missing' ? 'ACP_RUNTIME_NOT_CONFIGURED' : runtime.state === 'incompatible' ? 'ACP_PROTOCOL_INCOMPATIBLE' : 'ACP_RUNTIME_UNAVAILABLE',
      runtime.error || 'The chosen agent app isn’t available. Check it in Settings → Agent apps.'
    ));

    const profile = runtime.profile || null;
    if (profile?.integrationMode === 'external-handoff') {
      blockers.push(issue('ACP_CAPABILITY_UNSUPPORTED', 'This agent app opens outside Omvra, so Omvra can’t start it here.'));
    }
    const observation = profile ? readObservations(store)[profile.id] || null : null;
    if (profile && !observation && input.deferConnection !== true) blockers.push(issue('ACP_RUNTIME_UNVERIFIED', 'Check the agent app in Settings → Agent apps before you start.'));
    if (input.deferConnection !== true && observation && observation.availability !== 'available') {
      blockers.push(issue('ACP_RUNTIME_UNAVAILABLE', 'The agent app isn’t available right now. Check it in Settings → Agent apps.'));
    }
    if (input.deferConnection !== true && observation?.authentication === 'required') {
      blockers.push(issue('ACP_AUTHENTICATION_REQUIRED', 'You need to sign in to the agent app first.'));
    }

    const requiredCapabilities = Array.from(new Set((Array.isArray(input.requiredCapabilities) ? input.requiredCapabilities : [])
      .map(normalizeString).filter(Boolean))).slice(0, MAX_REQUIRED_CAPABILITIES);
    for (const capability of requiredCapabilities) {
      if (input.deferConnection !== true && observation?.agentCapabilities?.[capability] !== true) {
        blockers.push(issue('ACP_CAPABILITY_UNSUPPORTED', `This agent app can’t do something the task needs: ${capability}.`, { capability }));
      }
    }
    if (input.budgetAllowed === false) blockers.push(issue('ACP_BUDGET_EXCEEDED', 'The limits in Settings → Workflows don’t allow this start.'));
    if (input.permissionsAllowed === false) blockers.push(issue('ACP_PERMISSION_DENIED', 'The permission settings don’t allow this start.'));

    const model = chooseModel({
      requestedModel: input.requestedModel,
      assignee: context.assignee,
      profile,
      observation,
      connectionChecked: input.deferConnection !== true,
    });
    blockers.push(...model.blockers);
    warnings.push(...model.warnings);

    const description = splitTaskDescription(task.notes);
    if (description.rest) {
      const count = value => value.toLocaleString('en-US');
      warnings.push(issue('TASK_DESCRIPTION_CUT', `It has ${count(description.length)} characters, and only the first ${count(description.sent.length)} are sent with the task. The agent is told to read the rest before it starts. To be sure nothing is missed, shorten the description.`));
    }

    const snapshot = {
      schemaVersion: 1,
      taskId,
      taskRevision,
      taskTitle: normalizeString(task.title).slice(0, 500),
      taskDescription: description.sent,
      ...(description.rest ? { taskDescriptionLength: description.length } : {}),
      taskStatus: normalizeString(task.status) || null,
      contributionId: contribution?.id || null,
      contributorPersonId: contribution?.personId || null,
      contributionRole: contribution?.role || (task.collaboration ? 'orchestrator' : 'direct-assignee'),
      contributionScope: contribution?.scope || null,
      assigneeId: task.assigneeId || null,
      projectId: projectId || null,
      dependencyRevisions: dependencies.map(item => ({ taskId: item.taskId, status: item.status })),
      runtimeProfileId: profile?.id || null,
      runtimeResolutionSource: runtime.source || null,
      integrationMode: profile?.integrationMode || null,
      requestedModel: model.requested,
      personaModelPreference: model.preferred,
      effectiveModel: model.effective,
      requiredCapabilities,
      runtimeObservation: observation ? {
        observedAt: observation.observedAt || null,
        authentication: observation.authentication || 'unknown',
        capabilityIds: Object.entries(observation.agentCapabilities || {}).filter(([, supported]) => supported === true).map(([id]) => id).sort(),
      } : null,
      policyRevision: Number.isFinite(Number(input.policyRevision)) ? Math.max(0, Math.floor(Number(input.policyRevision))) : null,
      budgetAllowed: input.budgetAllowed !== false,
      permissionsAllowed: input.permissionsAllowed !== false,
      contextEntryIds: [context.taskContext?.latestCheckpoint, ...(context.taskContext?.entriesSinceCheckpoint || []), ...(context.taskContext?.recentHistory || [])]
        .filter(Boolean).map(entry => entry.id).slice(0, 12),
    };
    return {
      ok: blockers.length === 0,
      canStart: blockers.length === 0,
      phases: { preparation: 'complete', connection: observation ? 'observed' : 'required', negotiation: observation ? 'observed' : 'required', firstTurn: 'not-started' },
      blockers,
      warnings,
      runtime: profile ? { profileId: profile.id, name: profile.name, source: runtime.source, integrationMode: profile.integrationMode } : null,
      model: { requested: model.requested, effective: model.effective, source: model.source, selected: model.selected },
      context,
      contractSnapshot: snapshot,
      contractDigest: hash(snapshot),
    };
  }

  function confirmStart(store, input = {}) {
    if (input.confirmed !== true) {
      return { ok: false, canStart: false, blockers: [issue('ACP_START_CONFIRMATION_REQUIRED', 'Confirm first that you want to start.')], warnings: [] };
    }
    const expectedRevision = Number(input.expectedRevision);
    if (!Number.isFinite(expectedRevision)) {
      return { ok: false, canStart: false, blockers: [issue('EXPECTED_REVISION_REQUIRED', 'expectedRevision is required.')], warnings: [] };
    }
    const prepared = prepare(store, input);
    if (!prepared.canStart) return prepared;
    if (prepared.contractSnapshot.taskRevision !== Math.max(0, Math.floor(expectedRevision))) {
      return { ...prepared, ok: false, canStart: false, blockers: [issue('REVISION_MISMATCH', 'The task changed in the meantime. Try again.')], stale: true };
    }
    if (input.expectedContractDigest && input.expectedContractDigest !== prepared.contractDigest) {
      return { ...prepared, ok: false, canStart: false, blockers: [issue('ACP_PREFLIGHT_STALE', 'Something changed in the meantime. Try again.')], stale: true };
    }
    if (!prepared.contractSnapshot.contributionId) {
      return { ...prepared, ok: true, canStart: true, directExecution: true, attempt: null };
    }
    const started = startContributionAttempt(store, {
      taskId: prepared.contractSnapshot.taskId,
      contributionId: prepared.contractSnapshot.contributionId,
      actorPersonId: normalizeString(input.actorPersonId),
      expectedRevision: prepared.contractSnapshot.taskRevision,
      idempotencyKey: normalizeString(input.idempotencyKey),
      command: 'handoff',
      executionContract: prepared.contractSnapshot,
      executionContractDigest: prepared.contractDigest,
    });
    if (!started.ok) return { ...prepared, ok: false, canStart: false, blockers: [issue(started.error, started.message || 'Omvra couldn’t start the work. Try again.')], startResult: started };
    return { ...prepared, ok: true, canStart: true, attempt: started.attempt, task: started.task, idempotent: started.idempotent };
  }

  // A continued session follows the agent's current settings, not those it started with.
  function resolveSessionModel(store, { taskId, executionProfileId } = {}) {
    const profile = resolveRuntimeProfile(store, { executionProfileId }).profile || null;
    return chooseModel({
      assignee: resolveTaskContext(store, taskId)?.assignee,
      profile,
      observation: profile ? readObservations(store)[profile.id] : null,
    }).selected;
  }

  return { prepare, confirmStart, resolveSessionModel };
}

module.exports = { createAgentExecutionPreflightService };
