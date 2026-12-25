import assert from 'node:assert/strict';
import test from 'node:test';
import { countsLabel, describeFolder, folderLabel } from './dataFolder.ts';

const now = new Date(2026, 11, 24, 15, 0);
const today = new Date(2026, 11, 24, 14, 32).toISOString();
const linked = (sync: Record<string, unknown> = {}, more: Record<string, unknown> = {}) => ({
  enabled: true, state: 'linked', message: '', path: '/Users/x/Library/Mobile Documents/com~apple~CloudDocs/Omvra',
  sync: { state: 'saved', choices: 0, lastSavedAt: today, ...sync }, ...more,
}) as unknown as WorkspaceFolderStatus;
const title = (status: WorkspaceFolderStatus) => describeFolder(status, now)?.title;

test('every state of the folder has its own words', () => {
  assert.equal(describeFolder(null), null);
  assert.equal(describeFolder({ enabled: true, state: 'not-linked', message: '' }), null);
  assert.equal(title(linked()), 'Saved to folder');
  assert.equal(title(linked({ state: 'saving' })), 'Saving to folder');
  assert.equal(title(linked({ state: 'saved', upload: 'uploading' })), 'Waiting for iCloud');
  assert.equal(title(linked({ state: 'waiting' })), 'Waiting for iCloud');
  assert.equal(title(linked({ state: 'waiting' }, { path: '/Volumes/Work/Omvra' })), 'Waiting for the folder');
  assert.equal(title(linked({ state: 'full' })), 'No space left in the folder');
  assert.equal(title(linked({ state: 'read-only' })), 'Omvra cannot save to this folder');
  assert.equal(title(linked({}, { state: 'not-found' })), 'Folder not found');
  assert.equal(title(linked({ state: 'newer' }, { state: 'newer' })), 'Update Omvra to use this folder');
  assert.equal(title(linked({ state: 'failed' })), 'Omvra cannot use this folder now');
  assert.match(describeFolder(linked({ state: 'ready', hold: 'agent' }), now)!.detail, /agent/);
});

test('"safe to switch" needs the system\'s confirmation in every combination', () => {
  for (const state of ['saving', 'saved', 'uploaded', 'waiting', 'ready', 'newer', 'full', 'read-only', 'failed']) {
    for (const upload of ['unknown', 'not-synced', 'uploading', 'uploaded']) {
      const view = describeFolder(linked({ state, upload, safeToSwitch: false }), now)!;
      assert.doesNotMatch(`${view.title} ${view.short}`, /safe to switch|synced/i, `${state} ${upload}`);
    }
  }
  assert.equal(title(linked({ state: 'uploaded', upload: 'uploaded', safeToSwitch: true })), 'Uploaded, safe to switch');
  assert.equal(title(linked({ state: 'uploaded', upload: 'uploaded', safeToSwitch: true }, { state: 'not-found' })), 'Folder not found');
});

test('the status bar says what was saved and where, and "synced" only when iCloud confirms it', () => {
  const short = (sync: Record<string, unknown>, more = {}) => describeFolder(linked(sync, more), now)!.short;
  assert.equal(short({ state: 'uploaded', upload: 'uploaded', safeToSwitch: true }), 'Synced with iCloud');
  assert.equal(short({ upload: 'uploading' }), 'Uploading to iCloud');
  assert.equal(short({ upload: 'unknown' }), 'Saved to iCloud folder');
  assert.equal(short({}, { path: '/Volumes/Work/Omvra' }), 'Saved to shared folder');
  assert.equal(short({ state: 'saving' }), 'Saving to iCloud folder');
});

test('paths and counts read like words', () => {
  assert.equal(folderLabel('/Users/x/Library/Mobile Documents/com~apple~CloudDocs/Work/Omvra'), 'iCloud Drive / Work / Omvra');
  assert.equal(folderLabel('/Users/x/Library/CloudStorage/Dropbox-Home/Omvra'), 'Dropbox / Omvra');
  assert.equal(folderLabel('C:\\Shared\\Omvra'), 'Shared / Omvra');
  assert.equal(countsLabel({ tasks: 1, projects: 2, milestones: 0 }), '1 task, 2 projects');
});
