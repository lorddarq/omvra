const test = require('node:test');
const assert = require('node:assert/strict');
const { MAX_TASK_DESCRIPTION_LENGTH, createAgentRuntimeContextPack } = require('./agent-runtime-context-pack.cjs');

test('builds a bounded provider-neutral pack without source bodies or transcripts', () => {
  const service = createAgentRuntimeContextPack({
    getEntry: (_store, { entryId }) => entryId === 'checkpoint-1'
      ? { ok: true, entry: { id: entryId, kind: 'context-checkpoint', fromRevision: 4, toRevision: 4, summary: 'Accepted checkpoint', markers: ['handoff'], provenance: 'human-authored', createdAt: '2026-08-02T00:00:00.000Z', sourceRefs: [{ type: 'comment', id: 'comment-1' }], body: 'must not leak' } }
      : { ok: false },
  });
  const result = service.build({}, { taskId: 'task-1', taskRevision: 4, taskTitle: 'Implement supervision', taskDescription: 'Show visible execution progress.', taskStatus: 'in-progress', contributionScope: 'Update the task execution panel.', contextEntryIds: ['checkpoint-1', 'older-1'] });
  assert.equal(result.ok, true);
  assert.deepEqual(result.pack.entries[0].sourceRefs, [{ type: 'comment', id: 'comment-1' }]);
  assert.equal(Object.hasOwn(result.pack.entries[0], 'body'), false);
  assert.match(result.text, /Accepted checkpoint/);
  assert.match(result.text, /Title: Implement supervision/);
  assert.match(result.text, /Description: Show visible execution progress\./);
  assert.match(result.text, /Assigned scope: Update the task execution panel\./);
  assert.match(result.text, /before ending each work run/i);
  assert.match(result.text, /tasks\.update_description/);
  assert.match(result.text, /Leave incomplete, blocked, or unverified todos unchecked/);
  assert.match(result.text, /Checklist progress and task completion are separate/);
  assert.match(result.text, /\[missing\] older-1/);
  assert.doesNotMatch(result.text, /must not leak/i);
});

test('passes on what the person said last, so changes asked for in a review reach a new session', () => {
  const service = createAgentRuntimeContextPack({ getEntry: () => ({ ok: false }) });
  const build = comments => service.build({}, { taskId: 'task-1', taskMetadata: { comments } });
  const result = build([{ author: 'You', content: 'Old wish' }, { author: 'You', content: 'Shorten the title' }, { author: 'Ted', content: 'Finished' }]);
  assert.match(result.text, /Shorten the title/);
  assert.doesNotMatch(result.text, /Old wish|Finished/);
  assert.doesNotMatch(JSON.stringify(result.pack), /Shorten the title/);
  assert.doesNotMatch(build([]).text, /Latest comment/);
});

test('a description that is too long is cut with a note for the agent, never silently', () => {
  const service = createAgentRuntimeContextPack({ getEntry: () => ({ ok: false }) });
  const long = `${'x'.repeat(MAX_TASK_DESCRIPTION_LENGTH)}LAST CRITERION`;
  const direct = service.build({}, { taskId: 'task-1', taskDescription: long });
  assert.doesNotMatch(direct.text, /LAST CRITERION/);
  assert.match(direct.text, /first 12000 of 12014 characters\. Before you plan or change anything, call tasks\.get/);
  // The start check sends a description it has already shortened, with the full length.
  const started = service.build({}, { taskId: 'task-1', taskDescription: long.slice(0, MAX_TASK_DESCRIPTION_LENGTH), taskDescriptionLength: long.length });
  assert.equal(started.text, direct.text);
  const fits = service.build({}, { taskId: 'task-1', taskDescription: ` ${long.slice(0, MAX_TASK_DESCRIPTION_LENGTH)} ` });
  assert.doesNotMatch(fits.text, /Description cut here/);
});
