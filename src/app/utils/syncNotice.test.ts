import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { createSyncNotices, DONE_MS, NOTICE_DELAY_MS, readSyncNotice, WORKING_LIMIT_MS } from './syncNotice.ts';

const path = '/Users/me/Library/Mobile Documents/com~apple~CloudDocs/Omvra';
const status = (sync: Record<string, unknown>, state = 'linked') => ({
  enabled: true, state, message: '', path, sync: { choices: 0, lastSavedAt: '2026-12-25T10:00:00.000Z', ...sync },
}) as unknown as WorkspaceFolderStatus;
const saving = status({ state: 'saving' });
const uploading = status({ state: 'saved', upload: 'uploading' });
const synced = status({ state: 'uploaded', upload: 'uploaded', safeToSwitch: true });
const missing = status({ state: 'saved' }, 'not-found');

function setup(t: TestContext) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const log: string[] = [];
  const notices = createSyncNotices({
    show: (notice, duration) => log.push(`${notice.title}${duration === DONE_MS ? ' (closes)' : ''}`),
    hide: () => log.push('hidden'),
  });
  return { log, notices, wait: (ms: number) => t.mock.timers.tick(ms) };
}

test('a sync shows while it runs, then says it is done and closes', t => {
  const { log, notices, wait } = setup(t);
  notices.update(synced);
  notices.update(saving);
  assert.deepEqual(log, [], 'nothing shows at the start of the app or at once');
  wait(NOTICE_DELAY_MS);
  notices.update(uploading);
  notices.update(synced);
  assert.deepEqual(log, ['Saving to iCloud folder', 'Uploading to iCloud', 'Synced with iCloud (closes)']);
  wait(WORKING_LIMIT_MS);
  assert.equal(log.length, 3);
});

test('a quick save shows nothing', t => {
  const { log, notices, wait } = setup(t);
  notices.update(saving);
  wait(NOTICE_DELAY_MS - 1);
  notices.update(synced);
  wait(WORKING_LIMIT_MS);
  assert.deepEqual(log, []);
});

test('a long upload leaves the screen and only comes back when it is done', t => {
  const { log, notices, wait } = setup(t);
  notices.update(uploading);
  wait(NOTICE_DELAY_MS);
  wait(WORKING_LIMIT_MS);
  notices.update(saving);
  notices.update(uploading);
  wait(WORKING_LIMIT_MS);
  assert.deepEqual(log, ['Uploading to iCloud', 'hidden']);
  notices.update(synced);
  assert.equal(log.at(-1), 'Synced with iCloud (closes)');
});

test('a closed notice stays away for that sync, and the next sync shows again', t => {
  const { log, notices, wait } = setup(t);
  notices.update(saving);
  wait(NOTICE_DELAY_MS);
  notices.close();
  notices.update(uploading);
  wait(WORKING_LIMIT_MS);
  notices.update(synced);
  assert.deepEqual(log, ['Saving to iCloud folder']);
  notices.update(saving);
  wait(NOTICE_DELAY_MS);
  assert.equal(log.length, 2);
});

test('a problem stays until it is solved, also when saving was closed', t => {
  const { log, notices, wait } = setup(t);
  notices.update(saving);
  wait(NOTICE_DELAY_MS);
  notices.close();
  notices.update(missing);
  wait(WORKING_LIMIT_MS * 10);
  assert.deepEqual(log, ['Saving to iCloud folder', 'Folder not found']);
  notices.update(synced);
  assert.equal(log.at(-1), 'Synced with iCloud (closes)');
});

test('texts to choose come first, and unlinking removes the notice', t => {
  const { log, notices, wait } = setup(t);
  assert.equal(readSyncNotice(status({ state: 'saving', choices: 2 }))?.title, '2 texts need your choice');
  notices.update(status({ state: 'saving', choices: 1 }));
  wait(NOTICE_DELAY_MS);
  notices.update(null);
  assert.deepEqual(log, ['1 text needs your choice', 'hidden']);
});
