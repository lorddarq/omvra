import test from 'node:test';
import assert from 'node:assert/strict';
import { getAttachmentPlace, pickAttachments } from './taskAttachments.ts';
import { sanitizeTasks } from '../utils/workspaceSanitizers.ts';

const copied = `attachments/${'a'.repeat(64)}.pdf`;

test('picked files are copied, or linked when they cannot be', async () => {
  const results: Record<string, unknown> = {
    '/a/Brief.pdf': { success: true, path: copied, size: 9 },
    '/a/Same.pdf': { success: true, path: copied, size: 9 },
    '/a/Film.mov': { success: false, linked: true },
    '/a/Skipped.mov': { success: false, canceled: true },
    '/a/Broken.txt': { success: false, error: 'disk full' },
  };
  const bridge = {
    pick: async () => ['/a/Known.txt', ...Object.keys(results)],
    embed: async (path: string) => results[path],
    verify: async () => ({ exists: true, size: 50 }),
  } as unknown as typeof window.electron.attachments;
  const { added, linkedInstead } = await pickAttachments([{ id: 'k', name: 'Known.txt', path: '/a/Known.txt', uri: '', addedAt: '' }], bridge);
  assert.deepEqual(added.map(({ name, path, uri, size }) => ({ name, path, uri, size })), [
    { name: 'Brief.pdf', path: copied, uri: copied, size: 9 },
    { name: 'Film.mov', path: '/a/Film.mov', uri: 'file:///a/Film.mov', size: 50 },
    { name: 'Broken.txt', path: '/a/Broken.txt', uri: 'file:///a/Broken.txt', size: 50 },
  ]);
  assert.deepEqual(linkedInstead, ['Broken.txt']);
  const [task] = sanitizeTasks([{ id: 't', title: 'T', status: 'open', attachments: added }] as never, [] as never);
  assert.deepEqual(task.attachments?.map(item => item.path), added.map(item => item.path));
});

test('only links are marked as being on one computer', () => {
  assert.equal(getAttachmentPlace(copied, false), '');
  assert.equal(getAttachmentPlace('/a/Film.mov', false), 'On this computer only');
  assert.equal(getAttachmentPlace('/a/Film.mov', true), 'Not on this computer');
});
