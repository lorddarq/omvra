import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { EMPTY_STATES, kanbanNoMatch, noSearchMatch, type EmptyStateMessage } from './emptyStates.ts';

const componentsDirectory = dirname(fileURLToPath(import.meta.url));
const readComponent = (name: string) => readFileSync(resolve(componentsDirectory, name), 'utf8');

test('[Shared: EmptyStateCard] every message explains the cause, and its button only shows when it works', () => {
  for (const [name, message] of [...Object.entries(EMPTY_STATES), ['kanbanNoMatch', kanbanNoMatch('launch')], ['noSearchMatch', noSearchMatch('projects', 'launch')]] as Array<[string, EmptyStateMessage]>) {
    assert.ok(message.title && message.description, `${name} needs a title and a description`);
    assert.ok(readFileSync(resolve(componentsDirectory, `../images/empty-states/${message.picture}.svg`)), `${name} needs its picture`);
  }
  assert.equal(kanbanNoMatch('  launch ').title, 'No tasks match “launch”');
  assert.equal(kanbanNoMatch('').title, 'No tasks match these filters');

  const source = readComponent('EmptyStateCard.tsx');
  assert.match(source, /\{description \? <p className="empty-state-description">\{description\}<\/p> : null\}/, 'Both variants must render the description');
  assert.match(source, /const action = actionLabel && onAction \? \(/, 'A button without a handler would be a dead end, so it must not show');
});

test('[Shared: ExecutionNotice] danger and assertive notices use alert semantics; everything else uses status semantics', () => {
  const source = readComponent('ExecutionNotice.tsx');
  assert.match(
    source,
    /role=\{assertive \|\| tone === 'danger' \? 'alert' : 'status'\} aria-live=\{assertive \|\| tone === 'danger' \? 'assertive' : 'polite'\}/,
    'A blocking or danger-tone notice must be announced immediately (role="alert", aria-live="assertive"); non-blocking notices must not interrupt (role="status", aria-live="polite")',
  );
});

test('[Shared: ExecutionNotice] a notice can always name a concrete next step and an optional recovery action', () => {
  const source = readComponent('ExecutionNotice.tsx');
  assert.match(
    source,
    /\{nextStep && <div className="[^"]*"><span className="[^"]*">Next step:<\/span> \{nextStep\}<\/div>\}/,
    'When a caller supplies nextStep, ExecutionNotice must render it as a visually distinct next-step line',
  );
  assert.match(
    source,
    /\{actionLabel && onAction && <Button [^>]*onClick=\{onAction\}/,
    'When a caller supplies both actionLabel and onAction, ExecutionNotice must render a working recovery action, not just descriptive text',
  );
});
