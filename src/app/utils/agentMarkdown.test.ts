import assert from 'node:assert/strict';
import test from 'node:test';
import type { Person } from '../types.ts';
import { createImportEntries, reviewImport } from './agentImport.ts';
import { AGENT_TEMPLATE, buildAgentMarkdown, MAX_PROFILE_FILE_BYTES, parseAgentMarkdown, readProfileFile } from './agentMarkdown.ts';

const agent = (extra: Partial<Person> = {}): Person => ({ id: 'edgar', name: 'Edgar', role: 'Engineer', kind: 'agentic', availableForSubagentDelegation: false, ...extra });
const file = (name: string, content: string | Uint8Array<ArrayBuffer>) => new File([content], name);
const read = async (...files: File[]) => createImportEntries(await Promise.all(files.map(readProfileFile)));

test('exporting and importing a profile gives the same profile', async () => {
  const profiles = [
    agent(),
    agent({ providerPreference: 'acp', modelPreference: 'some/model:v1', preferredSkills: [] }),
    agent({ preferredSkills: ['none'] }),
    agent({
      name: 'Ada: the #1', role: 'Lead, platform', availableForSubagentDelegation: true, providerPreference: 'claude', modelPreference: 'claude-opus-5-6',
      preferredSkills: ['tdd', 'words, with a comma', 'back\\slash', 'ends\\'],
      agentInstructions: 'Role: not a field\n\n## Behaviour\nText\n\\## Operational instructions\n\n# Big\n```\ncode\n```',
      agentOperationalInstructions: '1. First\n   - nested\n\n## Behavior\n\n---\nEnd',
    }),
  ];
  for (const { id, kind: _kind, ...profile } of profiles) {
    const { profile: result, ignored, unclear } = parseAgentMarkdown(buildAgentMarkdown(profile), 'x.md');
    assert.deepEqual(result, profile);
    assert.deepEqual([ignored, unclear], [[], []]);
    const [review] = reviewImport(await read(file('x.md', buildAgentMarkdown(profile))), [{ ...profile, id, kind: 'agentic' }]);
    assert.equal(review.status, 'unchanged');
  }
});

test('text without headings goes into Behaviour, and the file gives the name', () => {
  assert.deepEqual(parseAgentMarkdown('Write short posts.\n\n## Tone\nWarm', 'growth-notes.md').profile, { name: 'Growth notes', agentInstructions: 'Write short posts.\n\n## Tone\nWarm' });
  assert.equal(parseAgentMarkdown(AGENT_TEMPLATE, 'x.md').profile.role, 'Senior Full-stack Engineer');
});

test('settings from other apps are named, never used', async () => {
  const parsed = parseAgentMarkdown('---\nname: reviewer\ntools: Bash, Write\npermissionMode: bypassPermissions\nmodel: opus\n---\nReview it.', 'x.md');
  assert.deepEqual(parsed.profile, { name: 'reviewer', modelPreference: 'opus', agentInstructions: 'Review it.' });
  assert.deepEqual(parsed.ignored, ['tools', 'permissionMode']);
  assert.deepEqual(parseAgentMarkdown('# A\nProvider: other', 'x.md').unclear, ['Provider “other”']);
});

test('damaged, empty, very large and wrong files are explained and change nothing', async () => {
  const reviews = reviewImport(await read(
    file('damaged.md', new Uint8Array([0xff, 0xfe, 0x00, 0xd8])), file('binary.md', 'a\u0000b'), file('empty.md', ' \n'),
    file('large.md', 'x'.repeat(MAX_PROFILE_FILE_BYTES + 1)), file('notes.pdf', 'x'),
  ), [agent()]);
  assert.ok(reviews.every(review => review.status === 'unreadable' && review.reason && !review.updates));
});

test('a second file for the same agent is skipped until it is renamed', async () => {
  const entries = await read(file('one.md', '# Nora\nRole: Writer'), file('two.md', '# nora\nRole: Editor'));
  assert.deepEqual(reviewImport(entries, []).map(review => review.status), ['new', 'duplicate']);
  entries[1].profile!.name = 'Nora B';
  assert.deepEqual(reviewImport(entries, []).map(review => review.status), ['new', 'new']);
  const forEdgar = await read(file('a.md', '# Edgar\nRole: A'), file('b.md', '# Edgar\nRole: B'));
  assert.deepEqual(reviewImport(forEdgar, [agent()]).map(review => review.status), ['update', 'duplicate']);
});

test('an update keeps what the file leaves out, and a person is never replaced', async () => {
  const current = agent({ modelPreference: 'opus', preferredSkills: ['tdd'], agentInstructions: 'Old', agentOperationalInstructions: 'Steps', availableForSubagentDelegation: true });
  const entries = await read(file('edgar.md', '# Edgar\n\n## Behaviour\nNew'));
  const [review] = reviewImport(entries, [current]);
  assert.deepEqual(review.updates, { name: 'Edgar', role: 'Engineer', kind: 'agentic', agentInstructions: 'New', agentOperationalInstructions: 'Steps', availableForSubagentDelegation: true, modelPreference: 'opus', preferredSkills: ['tdd'] });
  assert.deepEqual(review.changes.map(change => change.changed), [false, true, false]);
  assert.equal(reviewImport(entries, [{ ...current, kind: 'human' }])[0].status, 'needs-role');
  entries[0].choice = 'add';
  assert.equal(reviewImport(entries, [current])[0].status, 'needs-role');
});
