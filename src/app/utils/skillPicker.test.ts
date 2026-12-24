import test from 'node:test';
import assert from 'node:assert/strict';
import { describeByName, describeDropped, searchSkills, splitSkillNames } from './skillPicker.ts';

const skills = [
  { skillId: 'acceptance-criteria-writer', summary: 'Turn requirements into testable criteria' },
  { skillId: 'code-simplification', summary: 'Simplify changed code' },
  { skillId: 'frontend-testing-debugging', summary: '' },
];

test('typed names are split on commas, trimmed and not repeated', () => {
  assert.deepEqual(splitSkillNames(' code-review, Code Review ,, tone, --'), ['code-review', 'tone']);
});

test('search finds words in any order, then close matches', () => {
  assert.deepEqual(searchSkills(skills, 'webapp-testing').map(skill => skill.skillId), ['acceptance-criteria-writer', 'frontend-testing-debugging']);
  assert.deepEqual(searchSkills(skills, 'debugging frontend').map(skill => skill.skillId), ['frontend-testing-debugging']);
  assert.deepEqual(searchSkills(skills, 'zzzz'), []);
  assert.equal(searchSkills(skills, ' ').length, 3);
});

test('the text names the provider only when one is chosen', () => {
  assert.match(describeByName('Edgar', 'claude'), /from Claude if/);
  assert.match(describeByName('Edgar'), /from its provider if/);
});

test('a dropped file says what happens to it', () => {
  const file = { path: '/a', name: 'a', status: 'new' as const, from: 'a/SKILL.md', canReplace: false, overrides: false, isLong: false };
  assert.equal(describeDropped(file, false), 'From a/SKILL.md');
  assert.match(describeDropped({ ...file, status: 'saved' }, false), /is kept/);
  assert.match(describeDropped({ ...file, status: 'saved', isLong: true }, true), /^Replaces.*Too long/);
  assert.match(describeDropped({ ...file, overrides: true }, false), /^From a\/SKILL\.md\. Used instead/);
});
