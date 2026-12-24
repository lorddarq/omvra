import assert from 'node:assert/strict';
import test from 'node:test';
import type { Person } from '../types.ts';
import { buildAgentConfigurationFile } from './agentConfiguration.ts';
import { createImportEntries, readAgentFiles, reviewImport } from './agentImport.ts';

const agent = (id: string, name: string, rest: Partial<Person> = {}) => ({ id, name, role: 'Engineer', kind: 'agentic', ...rest }) as Person;
const file = (name: string, text: string) => {
  const bytes = new TextEncoder().encode(text);
  return { name, size: bytes.length, arrayBuffer: async () => bytes.buffer as ArrayBuffer };
};

test('an export of every agent comes back as one review entry per agent', async () => {
  const exported = [agent('a', 'Ada', { agentInstructions: 'Be brief.' }), agent('b', 'Ben')];
  // Ada was renamed since, Ben was deleted.
  const now = [agent('a', 'Ada Two', { agentInstructions: 'Be long.' })];
  const files = await readAgentFiles([file('agents.json', JSON.stringify(buildAgentConfigurationFile(exported)))]);
  const reviews = reviewImport(createImportEntries(files), now);
  assert.deepEqual(reviews.map(review => [review.status, review.match?.id]), [['update', 'a'], ['new', undefined]]);
  assert.equal(reviews[0].updates?.name, 'Ada');
  assert.equal(reviews[0].updates?.agentInstructions, 'Be brief.');
});

test('a JSON file that is not an agent export is reported, and other files still import', async () => {
  const files = await readAgentFiles([
    file('broken.json', '{'),
    file('other.json', '{"kind":"something"}'),
    file('empty.json', JSON.stringify(buildAgentConfigurationFile([]))),
    file('cleo.md', '---\nname: Cleo\nrole: Writer\n---\nWrite plainly.'),
  ]);
  assert.deepEqual(files.map(item => item.ok), [false, false, false, true]);
  assert.equal(reviewImport(createImportEntries(files), [])[3].status, 'new');
});
