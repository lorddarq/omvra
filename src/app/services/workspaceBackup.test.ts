import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import {
  buildGoalPolicyBackupPayload,
  buildWorkspaceBackupPayload,
  buildWorkspaceBackupFileName,
  createDefaultWorkspacePreferences,
  getPortableElectronStoreSnapshotFromExport,
  getPortableStorageSnapshotFromEntries,
  parseWorkspaceBackupJson,
  repairGoalPolicyBackupPayload,
  repairWorkspaceBackupPayload,
} from './workspaceBackup.ts';
import { createDefaultGoalPolicy } from '../utils/goalPolicy.ts';

const fallbackStatusColumns = [
  { id: 'open', title: 'Open Tasks', color: '#999999' },
  { id: 'in-progress', title: 'In Progress', color: '#2563eb' },
];

test('policy-only backup round-trips the Goal policy and reports repaired fields', () => {
  const policy = createDefaultGoalPolicy('2026-07-19T00:00:00.000Z');
  policy.currency = 'EUR';
  const payload = buildGoalPolicyBackupPayload(policy, '2026-07-19T01:00:00.000Z');
  const repaired = repairGoalPolicyBackupPayload(payload, createDefaultGoalPolicy());

  assert.equal(repaired.ok, true);
  assert.equal(repaired.policy.currency, 'EUR');
  assert.equal(repaired.warnings.length, 0);

  const malformed = repairGoalPolicyBackupPayload({
    ...payload,
    goalPolicy: { ...policy, dimensions: { tokens: { constrained: true, value: -1 } } },
  }, createDefaultGoalPolicy());
  assert.equal(malformed.ok, true);
  assert.equal(malformed.policy.dimensions.tokens.constrained && malformed.policy.dimensions.tokens.value, 100000);
  assert.ok(malformed.warnings.length > 0);
});

test('full workspace backups keep Goal policy separate from general preferences', () => {
  const policy = createDefaultGoalPolicy('2026-07-19T00:00:00.000Z');
  const payload = buildWorkspaceBackupPayload({
    tasks: [],
    milestones: [],
    projects: [],
    people: [],
    statusColumns: fallbackStatusColumns,
    preferences: createDefaultWorkspacePreferences(fallbackStatusColumns),
    goalPolicy: policy,
  });

  assert.deepEqual(payload.goalPolicy, policy);
  assert.notEqual(payload.preferences, payload.goalPolicy);
});

test('workspace backup restore preserves a project repository folder', () => {
  const repaired = repairWorkspaceBackupPayload({
    version: 2,
    tasks: [],
    milestones: [],
    projects: [{ id: 'project-1', name: 'Omvra', repositoryFolder: '  /Users/example/omvra  ' }],
    people: [],
    statusColumns: fallbackStatusColumns,
    preferences: {},
  }, {
    fallbackStatusColumns,
    fallbackPreferences: createDefaultWorkspacePreferences(fallbackStatusColumns),
  });

  assert.equal(repaired.ok, true);
  assert.equal(repaired.projects[0].repositoryFolder, '/Users/example/omvra');
  assert.deepEqual(repaired.preferences.skillRoots, []);
  assert.equal(repaired.preferences.agentWorkPulseEnabled, undefined, 'An older backup leaves the choice on this computer as it is');
});

test('workspace backup preserves versioned Goal agent configuration through electron-store round trips', () => {
  const goal = {
    id: 'goal-agent-backup',
    title: 'Backup delegation',
    projectBindings: [{ id: 'binding-1', projectId: 'project-1', role: 'primary' }],
    inputs: [{ id: 'brief', kind: 'file', valueRef: 'vault://brief', sensitive: true }],
    capabilities: [{ id: 'read-files', capabilityId: 'files.read', source: 'local', version: '1.0.0', trust: 'trusted' }],
    elements: [{
      id: 'agent-node',
      type: 'agent',
      title: 'Temporary researcher',
      x: 0,
      y: 0,
      agentConfiguration: { version: 1, mode: 'ephemeral', autoGenerateName: true, requestedType: 'researcher', instructions: 'Find evidence.' },
    }],
  };
  const payload = buildWorkspaceBackupPayload({
    tasks: [], milestones: [], projects: [], people: [], statusColumns: fallbackStatusColumns,
    preferences: createDefaultWorkspacePreferences(fallbackStatusColumns),
    electronStore: { 'omvra.goals.v1': [goal] },
  });
  const repaired = repairWorkspaceBackupPayload(payload, {
    fallbackStatusColumns,
    fallbackPreferences: createDefaultWorkspacePreferences(fallbackStatusColumns),
  });

  assert.equal(repaired.ok, true);
  assert.deepEqual(repaired.electronStoreSnapshot['omvra.goals.v1'], [goal]);
});

test('workspace backup preserves immutable task context ledger records and unknown fields', () => {
  const entry = {
    schemaVersion: 1,
    id: 'task-context-1',
    taskId: 'task-1',
    kind: 'decision',
    fromRevision: 2,
    toRevision: 3,
    summary: 'Keep context separate from the task projection.',
    markers: ['architecture'],
    changedFields: ['notes'],
    provenance: 'agent-authored',
    actor: 'agent-edgar',
    sourceRefs: [{ type: 'attachment', id: 'architecture-doc', extension: { retained: true } }],
    createdAt: '2026-07-29T20:00:00.000Z',
    extension: { retained: true },
  };
  const payload = buildWorkspaceBackupPayload({
    tasks: [], milestones: [], projects: [], people: [], statusColumns: fallbackStatusColumns,
    preferences: createDefaultWorkspacePreferences(fallbackStatusColumns),
    electronStore: { 'omvra.taskContextEntries.v1': [entry] },
  });
  const repaired = repairWorkspaceBackupPayload(payload, {
    fallbackStatusColumns,
    fallbackPreferences: createDefaultWorkspacePreferences(fallbackStatusColumns),
  });

  assert.equal(repaired.ok, true);
  assert.deepEqual(repaired.electronStoreSnapshot['omvra.taskContextEntries.v1'], [entry]);
});

test('workspace JSON restore preserves runtime configuration and warns that session history stays local', () => {
  const electronStore = {
    'omvra.agentRuntimeProfiles.v1': { schemaVersion: 1, profiles: [{
      schemaVersion: 1, id: 'local', name: 'Local ACP', integrationMode: 'acp-local-stdio', executablePath: '/usr/bin/agent', fixedArgs: ['--acp'], enabled: true,
    }] },
    'omvra.agentRuntimeDefaults.v1': { schemaVersion: 1, globalProfileId: 'local', projectProfileIds: { 'project-1': 'local' } },
    'omvra.agentRuntimeObservations.v1': { schemaVersion: 1, observations: { local: { availability: 'available', observedAt: '2026-07-29T20:00:00.000Z' } } },
    'omvra.acpSessionBindings.v1': [{
      schemaVersion: 1, id: 'binding-1', runtimeProfileId: 'local', state: 'interrupted',
      scope: { kind: 'task', taskId: 'task-1', executionAttemptId: 'attempt-1', taskRevision: 4 },
      createdAt: '2026-07-29T20:00:00.000Z', updatedAt: '2026-07-29T20:01:00.000Z', extension: { retained: true },
    }],
    'omvra.acpSessionEvents.v1': [{
      schemaVersion: 1, id: 'event-1', bindingId: 'binding-1', runtimeProfileId: 'local', type: 'session-state', sourceKind: 'session', state: 'interrupted', observedAt: '2026-07-29T20:01:00.000Z',
    }],
  };
  const payload = buildWorkspaceBackupPayload({
    tasks: [], milestones: [], projects: [], people: [], statusColumns: fallbackStatusColumns,
    preferences: createDefaultWorkspacePreferences(fallbackStatusColumns), electronStore,
  });
  const repaired = repairWorkspaceBackupPayload(payload, {
    fallbackStatusColumns,
    fallbackPreferences: createDefaultWorkspacePreferences(fallbackStatusColumns),
  });

  assert.equal(repaired.ok, true);
  assert.deepEqual(repaired.electronStoreSnapshot['omvra.agentRuntimeProfiles.v1'], electronStore['omvra.agentRuntimeProfiles.v1']);
  assert.deepEqual(repaired.electronStoreSnapshot['omvra.agentRuntimeDefaults.v1'], electronStore['omvra.agentRuntimeDefaults.v1']);
  assert.deepEqual(repaired.electronStoreSnapshot['omvra.agentRuntimeObservations.v1'], electronStore['omvra.agentRuntimeObservations.v1']);
  assert.equal(repaired.electronStoreSnapshot['omvra.acpSessionBindings.v1'], undefined);
  assert.equal(repaired.electronStoreSnapshot['omvra.acpSessionEvents.v1'], undefined);
  assert.ok(repaired.warnings.some(warning => warning.includes('doesn’t include agent history')));
});

test('workspace backup preserves valid collaboration extensions and omits invalid delegation', () => {
  const people = [
    { id: 'orchestrator', name: 'Arc', role: 'Lead', kind: 'agentic' as const },
    { id: 'delegate', name: 'Edgar', role: 'Engineer', kind: 'agentic' as const, availableForSubagentDelegation: true },
  ];
  const baseTask = {
    id: 'task-collaboration', title: 'Persist collaboration', status: 'open' as const, assigneeId: 'orchestrator',
    collaboration: {
      schemaVersion: 1 as const,
      orchestratorId: 'orchestrator',
      extension: { retained: true },
      contributions: [{ id: 'contribution-1', personId: 'delegate', role: 'subagent' as const, scope: 'Persistence', state: 'pending' as const }],
    },
  };
  const options = { fallbackStatusColumns, fallbackPreferences: createDefaultWorkspacePreferences(fallbackStatusColumns) };
  const repaired = repairWorkspaceBackupPayload({
    version: 2, tasks: [baseTask], milestones: [], projects: [], people, statusColumns: fallbackStatusColumns, preferences: {},
  }, options);

  assert.equal(repaired.tasks[0].collaboration?.extension && (repaired.tasks[0].collaboration.extension as { retained: boolean }).retained, true);
  assert.equal(repaired.tasks[0].collaboration?.contributions[0].id, 'contribution-1');

  const invalid = repairWorkspaceBackupPayload({
    version: 2,
    tasks: [{ ...baseTask, collaboration: { ...baseTask.collaboration, contributions: [baseTask.collaboration.contributions[0], { ...baseTask.collaboration.contributions[0], id: 'contribution-2' }] } }],
    milestones: [], projects: [], people, statusColumns: fallbackStatusColumns, preferences: {},
  }, options);
  assert.equal(invalid.tasks[0].collaboration, undefined);
});

test('legacy Plumy backup storage keys are restored under the Omvra namespace', () => {
  const tasksJson = JSON.stringify([{ id: 'task-1', title: 'Legacy task', status: 'open' }]);
  const snapshot = getPortableStorageSnapshotFromEntries({
    'plumy.tasks.v1': tasksJson,
    'plumy_viewstate_timeline': '{"zoom":1}',
    'other.key': 'ignored',
  });

  assert.deepEqual(snapshot, {
    'omvra.tasks.v1': tasksJson,
    'omvra_viewstate_timeline': '{"zoom":1}',
  });
});

test('legacy Plumy backup payload snapshots normalize before restore', () => {
  const repaired = repairWorkspaceBackupPayload(
    {
      version: 2,
      exportedAt: '2026-06-22T00:00:00.000Z',
      tasks: [{ id: 'task-1', title: 'Legacy task', status: 'open' }],
      projects: [{ id: 'project-1', name: 'Legacy Project', color: '#80ffe5' }],
      people: [{ id: 'person-1', name: 'Legacy User', role: 'Designer' }],
      statusColumns: fallbackStatusColumns,
      preferences: {},
      storage: {
        'plumy.tasks.v1': '[{"id":"task-1"}]',
        'plumy_viewstate_kanban': '{"collapsed":[]}',
      },
      electronStore: {
        plumy: {
          preferences: {
            v1: {
              mcpAgentAccessEnabled: true,
            },
          },
        },
        plumy_viewstate_roadmap: '{"scale":"month"}',
      },
    },
    {
      fallbackStatusColumns,
      fallbackPreferences: createDefaultWorkspacePreferences(fallbackStatusColumns),
    }
  );

  assert.equal(repaired.ok, true);
  assert.deepEqual(repaired.storageSnapshot, {
    'omvra.tasks.v1': '[{"id":"task-1"}]',
    'omvra_viewstate_kanban': '{"collapsed":[]}',
  });
  assert.deepEqual(repaired.electronStoreSnapshot, {
    'omvra.preferences.v1.mcpAgentAccessEnabled': true,
    'omvra_viewstate_roadmap': '{"scale":"month"}',
  });
});

test('legacy Plumy electron-store exports normalize under Omvra keys', () => {
  const snapshot = getPortableElectronStoreSnapshotFromExport({
    plumy: {
      tasks: {
        v1: [{ id: 'task-1' }],
      },
    },
    plumy_viewstate_timeline: { scrollLeft: 120 },
  });

  assert.deepEqual(snapshot, {
    'omvra.tasks.v1': [{ id: 'task-1' }],
    'omvra_viewstate_timeline.scrollLeft': 120,
  });
});

test('workspace backup preferences preserve rc update channel and filenames use exported date', () => {
  const repaired = repairWorkspaceBackupPayload(
    {
      version: 2,
      exportedAt: '2026-07-02T12:34:56.000Z',
      tasks: [],
      projects: [],
      people: [],
      milestones: [],
      statusColumns: [],
      preferences: {
        updateChannel: 'rc',
      },
    },
    {
      fallbackStatusColumns,
      fallbackPreferences: createDefaultWorkspacePreferences(fallbackStatusColumns),
      allowFallbackForMissingArrays: true,
    }
  );

  assert.equal(repaired.preferences.updateChannel, 'rc');
  assert.equal(buildWorkspaceBackupFileName('2026-07-02T12:34:56.000Z'), 'omvra-backup-2026-07-02.json');
});

test('workspace backup preserves shared MCP and UI task relationships and agent context', () => {
  const repaired = repairWorkspaceBackupPayload(
    {
      version: 2,
      exportedAt: '2026-08-12T00:00:00.000Z',
      projects: [{ id: 'project-1', name: 'Omvra', color: '#2563eb' }],
      people: [{
        id: 'agent-1',
        name: 'Edgar',
        role: 'Quality agent',
        kind: 'agentic',
        agentInstructions: 'Protect the shared contract.',
        agentOperationalInstructions: 'Run the smallest complete verification.',
      }],
      statusColumns: fallbackStatusColumns,
      milestones: [{
        id: 'milestone-1',
        title: 'Contract release',
        projectIds: ['project-1'],
        endDate: '2026-08-30',
        linkedTaskIds: ['task-1'],
      }],
      tasks: [{
        id: 'task-1',
        title: 'Verify shared writes',
        status: 'in-progress',
        projectIds: ['project-1'],
        swimlaneId: 'project-1',
        assigneeId: 'agent-1',
        milestoneId: 'milestone-1',
        dependencyIds: ['task-2'],
        parentTaskId: 'task-2',
        timeSpentMinutes: 45,
        timeSpentNote: 'Contract pass',
        timeEntries: [{ id: 'time-1', minutes: 45, note: 'Contract pass', loggedAt: '2026-08-12T01:00:00.000Z' }],
        comments: [{ id: 'comment-1', author: 'Edgar', content: 'Ready', createdAt: '2026-08-12T01:00:00.000Z' }],
        activityLog: [{ id: 'activity-1', type: 'activity', message: 'Verified', createdAt: '2026-08-12T01:00:00.000Z' }],
        agentSummary: 'Shared contract verified.',
      }, {
        id: 'task-2',
        title: 'Provide fixture',
        status: 'open',
        projectIds: ['project-1'],
      }],
      preferences: {},
    },
    {
      fallbackStatusColumns,
      fallbackPreferences: createDefaultWorkspacePreferences(fallbackStatusColumns),
    }
  );

  assert.equal(repaired.ok, true);
  assert.deepEqual(repaired.tasks[0].dependencyIds, ['task-2']);
  assert.equal(repaired.tasks[0].parentTaskId, 'task-2');
  assert.equal(repaired.tasks[0].milestoneId, 'milestone-1');
  assert.equal(repaired.tasks[0].timeSpentMinutes, 45);
  assert.equal(repaired.tasks[0].timeEntries?.[0].minutes, 45);
  assert.equal(repaired.tasks[0].comments?.[0].content, 'Ready');
  assert.equal(Reflect.get(repaired.tasks[0], 'activityLog')?.[0].message, 'Verified');
  assert.equal(Reflect.get(repaired.tasks[0], 'agentSummary'), 'Shared contract verified.');
  assert.deepEqual(repaired.milestones[0].linkedTaskIds, ['task-1']);
  assert.equal(repaired.people[0].agentInstructions, 'Protect the shared contract.');
  assert.equal(repaired.people[0].agentOperationalInstructions, 'Run the smallest complete verification.');
});

test('workspace backup preserves Goal graphs and rejects same step twices', () => {
  const goal = {
    id: 'goal_1',
    title: 'Preserve graph',
    elements: [{ id: 'element_1', type: 'goal', title: 'Preserve graph', unknownField: { keep: true } }],
  };
  const repaired = repairWorkspaceBackupPayload(
    {
      version: 2,
      projects: [],
      people: [],
      tasks: [],
      milestones: [],
      statusColumns: fallbackStatusColumns,
      preferences: {},
      electronStore: {
        'omvra.goals.v1': [goal],
        'omvra.goalExecutions.v1': [{ id: 'execution_1', goalId: 'goal_1', status: 'completed' }],
        'omvra.goalEvidence.v1': [{ id: 'evidence_1', goalId: 'goal_1', immutable: true }],
      },
    },
    { fallbackStatusColumns, fallbackPreferences: createDefaultWorkspacePreferences(fallbackStatusColumns) }
  );

  assert.equal(repaired.ok, true);
  assert.deepEqual(repaired.electronStoreSnapshot['omvra.goals.v1'], [goal]);
  assert.deepEqual(repaired.electronStoreSnapshot['omvra.goalExecutions.v1'], [{ id: 'execution_1', goalId: 'goal_1', status: 'completed' }]);
  assert.deepEqual(repaired.electronStoreSnapshot['omvra.goalEvidence.v1'], [{ id: 'evidence_1', goalId: 'goal_1', immutable: true }]);

  const invalid = repairWorkspaceBackupPayload(
    {
      version: 2,
      projects: [],
      people: [],
      tasks: [],
      milestones: [],
      statusColumns: fallbackStatusColumns,
      preferences: {},
      electronStore: { 'omvra.goals.v1': [{ ...goal }, { ...goal }] },
    },
    { fallbackStatusColumns, fallbackPreferences: createDefaultWorkspacePreferences(fallbackStatusColumns) }
  );

  assert.equal(invalid.ok, false);
  assert.match(invalid.error || '', /same workflow twice/);
});

test('workspace backup preserves deliverable contracts and separate supporting artifact nodes', () => {
  const goal = {
    id: 'goal-deliverable-backup',
    title: 'Preserve deliverable',
    elements: [{
      id: 'deliverable-1',
      type: 'deliverable',
      title: 'Report',
      deliverySpec: { outcomeKind: 'file', instructions: 'Deliver PDF', format: 'PDF', expectedArtifactCount: 1 },
    }, {
      id: 'artifact-1',
      type: 'artifact',
      artifactRole: 'supporting',
      title: 'Research source',
      artifactReferences: [{ id: 'artifact-ref-1', artifactType: 'document', artifactId: 'source', contribution: 'supporting', label: 'Source', locator: 'file:///tmp/source.pdf' }],
    }],
  };
  const repaired = repairWorkspaceBackupPayload({ version: 2, projects: [], people: [], tasks: [], milestones: [], statusColumns: fallbackStatusColumns, preferences: {}, electronStore: { 'omvra.goals.v1': [goal] } }, { fallbackStatusColumns, fallbackPreferences: createDefaultWorkspacePreferences(fallbackStatusColumns) });
  assert.equal(repaired.ok, true);
  assert.deepEqual(repaired.electronStoreSnapshot['omvra.goals.v1'], [goal]);
});

test('workspace backup restores agent model, provider and skills', () => {
  const preferences = { modelPreference: 'claude-opus-5-6', providerPreference: 'claude' as const, preferredSkills: ['tdd', 'House style'] };
  const people = [{ id: 'agent-1', name: 'Edgar', role: 'Engineer', kind: 'agentic' as const, ...preferences }];
  const saved = JSON.parse(JSON.stringify({ version: 2, tasks: [], milestones: [], projects: [], people, statusColumns: fallbackStatusColumns, preferences: {} }));
  const { modelPreference, providerPreference, preferredSkills } = repairWorkspaceBackupPayload(saved, { fallbackStatusColumns, fallbackPreferences: createDefaultWorkspacePreferences(fallbackStatusColumns) }).people[0];
  assert.deepEqual({ modelPreference, providerPreference, preferredSkills }, preferences);
});

test('a 1.0 backup restored into the 2.0 database equals the same workspace upgraded in place', () => {
  const require = createRequire(import.meta.url);
  const Store = require('electron-store');
  const { openWorkspace } = require('../../../electron/services/workspace-open.cjs');
  const { registerStoreIpcHandlers } = require('../../../electron/ipc/store.cjs');
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'omvra-backup-'));
  const quiet = { log() {}, warn() {}, error() {} };
  const open = (name: string) => openWorkspace({ Store, directory, name, allowMove: true, logger: quiet });
  const handlersFor = (store: unknown) => {
    const handlers = new Map<string, (...args: unknown[]) => unknown>();
    registerStoreIpcHandlers({ ipcMain: { handle: (name: string, handler: (...args: unknown[]) => unknown) => handlers.set(name, handler), on: () => {} }, store, preferencesKey: 'omvra.preferences.v1' });
    return handlers;
  };
  try {
    const projects = [{ id: 'p', name: 'Project', color: '#3b82f6' }];
    const task = (id: string, extra = {}) => ({
      id, title: `Task ${id}`, status: 'open', projectIds: ['p'], project: 'Project', size: 'l', complexity: 'high', priority: 'high', blocked: false,
      dependencyIds: [], timeSpentMinutes: 45, timeEntries: [{ id: 't', minutes: 45, loggedAt: '2026-01-01T00:00:00.000Z' }],
      attachments: [{ id: 'f', name: 'a.txt', path: '/made-up/a.txt', uri: 'file:///made-up/a.txt', addedAt: '2026-01-01T00:00:00.000Z' }],
      comments: [{ id: 'c', author: 'You', content: 'Kept', createdAt: '2026-01-01T00:00:00.000Z' }],
      autoArchiveSuppressed: false, archived: false, __mcpRevision: 7, fieldFromTheFuture: { kept: true }, ...extra,
    });
    const saved = {
      'omvra.tasks.v1': [task('b', { dependencyIds: ['a'], milestoneId: 'm', assigneeId: 'person' }), task('a', { archived: true, archivedAt: '2026-02-01T00:00:00.000Z' })],
      'omvra.swimlanes.v1': projects,
      'omvra.milestones.v1': [{ id: 'm', title: 'Milestone', projectIds: ['p'], projectId: 'p', endDate: '2026-03-01', linkedTaskIds: ['b'], archived: false, __mcpRevision: 2 }],
      'omvra.people.v1': [{ id: 'person', name: 'Made up', role: 'Engineer', kind: 'human', availableForSubagentDelegation: false, color: '#ec4899' }],
      'omvra.statusColumns.v1': fallbackStatusColumns,
      'omvra.taskContributionAttempts.v1': [{ id: 'attempt', taskId: 'b' }],
      'omvra.taskContextEntries.v1': [{ id: 'entry', taskId: 'b' }],
      'omvra.goalEvidence.v1': [{ id: 'evidence' }],
    };
    const old = new Store({ name: 'upgraded', cwd: directory });
    old.set(saved);
    const electronStore = getPortableElectronStoreSnapshotFromExport(handlersFor(old).get('store/export')!());
    const backup = JSON.parse(JSON.stringify(buildWorkspaceBackupPayload({
      tasks: saved['omvra.tasks.v1'], milestones: saved['omvra.milestones.v1'], projects, people: saved['omvra.people.v1'], statusColumns: fallbackStatusColumns,
      preferences: createDefaultWorkspacePreferences(fallbackStatusColumns), storage: {}, electronStore,
    } as never)));
    const repaired = repairWorkspaceBackupPayload(backup, { fallbackStatusColumns, fallbackPreferences: createDefaultWorkspacePreferences(fallbackStatusColumns), allowFallbackForMissingArrays: false } as never);
    assert.equal(repaired.ok, true, repaired.error);

    const upgraded = open('upgraded');
    const restored = open('restored');
    // The two writes a restore makes: the saved keys, then the lists the interface holds.
    const handlers = handlersFor(restored.store);
    handlers.get('store/set-many')!(null, repaired.electronStoreSnapshot);
    const lists = { 'omvra.tasks.v1': repaired.tasks, 'omvra.milestones.v1': repaired.milestones, 'omvra.swimlanes.v1': repaired.projects, 'omvra.people.v1': repaired.people };
    handlers.get('store/apply-changes')!(null, { changes: Object.entries(lists).map(([key, value]) => ({ type: 'replace', key, value })) });
    for (const key of Object.keys(saved)) {
      assert.deepEqual(restored.store.get(key), upgraded.store.get(key), key);
      assert.deepEqual(upgraded.store.get(key), saved[key as keyof typeof saved], key);
    }
    upgraded.close();
    restored.close();
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test('workspace backup keeps the appearance, skill folders and required skill ids, never the skill files', () => {
  const skillRoots = [{ root: '/skills/team', source: 'omvra-configured', enabled: false }, { root: '/skills/mine', source: 'omvra-configured' }];
  const goals = [{ id: 'goal-1', title: 'Goal', elements: [{ id: 'agent-1', type: 'agent', title: 'Agent', requiredSkills: [{ skillId: 'house-style', version: '^1.0.0' }] }] }];
  const preferences = { ...createDefaultWorkspacePreferences(fallbackStatusColumns), skillRoots, skillFallback: 'stop' as const, appearance: 'dark' as const };
  const saved = JSON.parse(JSON.stringify(buildWorkspaceBackupPayload({ tasks: [], milestones: [], projects: [], people: [], statusColumns: fallbackStatusColumns, preferences, electronStore: { 'omvra.goals.v1': goals } })));
  const restored = repairWorkspaceBackupPayload(saved, { fallbackStatusColumns, fallbackPreferences: createDefaultWorkspacePreferences(fallbackStatusColumns) });
  assert.equal(restored.ok, true);
  assert.deepEqual([restored.preferences.skillRoots, restored.preferences.skillFallback, restored.preferences.appearance], [skillRoots, 'stop', 'dark']);
  assert.deepEqual(restored.electronStoreSnapshot['omvra.goals.v1'], goals);
  assert.doesNotMatch(JSON.stringify(saved), /SKILL\.md|content/i);
});

test('the backup made before linking a folder restores the work that was on this computer', async t => {
  const { createWorkspaceFolderService } = createRequire(import.meta.url)('../../../electron/services/workspace-folder.cjs');
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'omvra-link-backup-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const open = (name: string, values: Record<string, unknown>) => {
    fs.mkdirSync(path.join(root, name));
    return createWorkspaceFolderService({
      dataFolder: path.join(root, name),
      store: { get: (key: string) => values[key], getUsage: () => ({ workspaceBytes: 0 }), path: path.join(root, name, 'omvra-store.json') },
    });
  };
  const shared = path.join(root, 'shared');
  fs.mkdirSync(shared);
  await open('first', {}).link({ path: shared });
  const second = open('second', {
    'omvra.tasks.v1': [{ id: 't', title: 'Only here', status: 'open', projectIds: ['p'], swimlaneId: 'p', assigneeId: 'x' }],
    'omvra.swimlanes.v1': [{ id: 'p', name: 'Project', repositoryFolder: '/tmp/project' }],
    'omvra.people.v1': [{ id: 'x', name: 'Alex', role: 'Designer', kind: 'human' }],
    'omvra.statusColumns.v1': [{ id: 'open', title: 'Open', color: 'bg-blue-500' }],
  });
  const { workspaceId } = await second.check(shared);
  const { backupPath } = await second.link({ path: shared, replaceWorkspaceId: workspaceId });
  const parsed = parseWorkspaceBackupJson(fs.readFileSync(backupPath, 'utf8'));
  const restored = repairWorkspaceBackupPayload(parsed.payload!, {
    fallbackTasks: [],
    fallbackProjects: [],
    fallbackMilestones: [],
    fallbackPeople: [],
    fallbackStatusColumns,
    fallbackPreferences: createDefaultWorkspacePreferences(fallbackStatusColumns),
  });
  assert.equal(restored.ok, true);
  assert.deepEqual(restored.tasks.map(task => [task.id, task.title, task.assigneeId]), [['t', 'Only here', 'x']]);
  assert.equal(restored.projects[0].repositoryFolder, '/tmp/project');
  assert.equal(restored.people[0].name, 'Alex');
});
