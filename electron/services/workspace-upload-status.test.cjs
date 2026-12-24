const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { createUploadStatus } = require('./workspace-upload-status.cjs');
const { createEditingQuestion } = require('./workspace-editing.cjs');

const answering = (answers, error = null) => createUploadStatus({
  helper: '/helper', run: (_file, _paths, _options, done) => done(error, answers.map(answer => JSON.stringify(answer)).join('\n')),
});

test('uploaded is said only when the system confirms every file', async () => {
  const done = { synced: true, uploaded: true, uploading: false };
  assert.equal(await answering([done, done])(['a', 'b']), 'uploaded');
  assert.equal(await answering([done, { ...done, uploaded: false }])(['a', 'b']), 'uploading');
  assert.equal(await answering([{ ...done, uploading: true }])(['a']), 'uploading');
  assert.equal(await answering([{ synced: false, uploaded: false }])(['a']), 'not-synced');
  assert.equal(await answering([done])(['a', 'b']), 'unknown', 'a missing answer is not a yes');
  assert.equal(await answering([{ error: 'x' }])(['a']), 'unknown');
  assert.equal(await answering([done], new Error('timeout'))(['a']), 'unknown');
  assert.equal(await createUploadStatus({ helper: null })(['a']), 'unknown');
});

test('a window that does not answer counts as being edited', async () => {
  const ipcMain = new EventEmitter();
  const windowThat = reply => ({ isDestroyed: () => false, webContents: { send: (_channel, requestId) => { if (reply !== undefined) setImmediate(() => ipcMain.emit('workspace-folder/editing', {}, { requestId, editing: reply })); } } });
  let windows = [];
  const isEditing = createEditingQuestion({ ipcMain, listWindows: () => windows, timeoutMs: 20 });
  assert.equal(await isEditing(), false);
  windows = [windowThat(false)];
  assert.equal(await isEditing(), false);
  windows = [windowThat(false), windowThat(true)];
  assert.equal(await isEditing(), true);
  windows = [windowThat(undefined)];
  assert.equal(await isEditing(), true);
});
