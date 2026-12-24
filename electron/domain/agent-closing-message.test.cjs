const test = require('node:test');
const assert = require('node:assert/strict');
const { closingMessage, MAX_CLOSING_MESSAGE_BYTES } = require('./agent-closing-message.cjs');

test('secrets are removed and ordinary text is kept', () => {
  const secrets = ['sk-ant-api03-abcdefghijklmnop1234', `ghp_${'a'.repeat(36)}`, 'xoxb-1234567890-abcdef', 'AKIAABCDEFGHIJKLMNOP', 'eyJhbGciOiJI.eyJzdWIiOiIx.c2lnbmF0dXJl', 'hunter2-long'];
  const text = closingMessage(`Key ${secrets[0]}, ${secrets[1]}, ${secrets[2]}, ${secrets[3]}, Bearer ${secrets[4]}\nDB_PASSWORD="${secrets[5]}" postgres://me:${secrets[5]}@db/x\n-----BEGIN PRIVATE KEY-----\nabc123`);
  for (const secret of [...secrets, 'abc123']) assert.equal(text.includes(secret), false, secret);
  const ordinary = 'Changed the token count in task-list.ts.\n\n- 217 tests pass\n- Password reset is next';
  assert.equal(closingMessage(ordinary), ordinary);
  assert.equal(closingMessage(undefined), '');
});

test('a long message keeps its end, within the limit, without breaking a character', () => {
  const text = closingMessage(`${'é😀'.repeat(3000)} The end.`);
  assert.ok(Buffer.byteLength(text) <= MAX_CLOSING_MESSAGE_BYTES);
  assert.match(text, /^….* The end\.$/su);
  assert.equal(text.includes('\ufffd'), false);
});
