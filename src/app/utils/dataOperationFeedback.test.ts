import test from 'node:test';
import assert from 'node:assert/strict';
import { toast } from 'sonner';
import { notifyDataOperation } from './dataOperationFeedback.ts';

test('data-operation results use typed toasts and keep error details available longer', () => {
  const successId = notifyDataOperation({ type: 'success', message: 'Archive exported as JSON.' });
  const errorId = notifyDataOperation({ type: 'error', message: 'Invalid backup format.' });
  const success = toast.getHistory().find(item => item.id === successId)!;
  const error = toast.getHistory().find(item => item.id === errorId)!;
  assert.ok('title' in success);
  assert.ok('title' in error);
  assert.equal(success.type, 'success');
  assert.equal(success.title, 'Data operation complete');
  assert.equal(success.description, 'Archive exported as JSON.');
  assert.equal(error.type, 'error');
  assert.equal(error.title, 'Data operation failed');
  assert.equal(error.description, 'Invalid backup format.');
  assert.equal(error.duration, 10000);
  assert.equal(error.closeButton, true);
});
