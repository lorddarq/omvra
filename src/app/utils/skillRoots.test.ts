import assert from 'node:assert/strict';
import test from 'node:test';
import { describeSkillSource, moveSkillRoot, sanitizeSkillFallback, sanitizeSkillRoots } from './skillRoots.ts';

test('skill folders keep their order, on/off state and refusal of trust', () => {
  assert.deepEqual(sanitizeSkillRoots([
    { root: ' /team ', source: 'omvra-bundled', enabled: true },
    { root: '/mine', enabled: false, trustStatus: 'odd' },
    { root: '/team' }, { root: '' }, null, 'text', { root: '/last', trustStatus: 'trusted' },
  ]), [
    { root: '/team', source: 'omvra-configured' },
    { root: '/mine', source: 'omvra-configured', enabled: false, trustStatus: 'untrusted' },
    { root: '/last', source: 'omvra-configured' },
  ]);
  assert.deepEqual(sanitizeSkillRoots(undefined, [{ root: '/kept' }]), [{ root: '/kept' }]);
  assert.deepEqual([sanitizeSkillFallback('stop'), sanitizeSkillFallback('other'), sanitizeSkillFallback(undefined)], ['stop', 'chain', 'chain']);
});

test('moving a folder stops at the ends of the list', () => {
  const roots = [{ root: '/a' }, { root: '/b' }, { root: '/c' }];
  assert.deepEqual(moveSkillRoot(roots, 2, -1).map(item => item.root), ['/a', '/c', '/b']);
  assert.equal(moveSkillRoot(roots, 0, -1), roots);
  assert.equal(moveSkillRoot(roots, 2, 1), roots);
});

test('a source line names the folder, the version and why another source was used', () => {
  assert.equal(describeSkillSource({ source: 'omvra-configured', root: '/Users/me/team skills/', version: '1.2.0' }), 'From your folder “team skills” · version 1.2.0');
  assert.equal(describeSkillSource({ source: 'omvra-bundled', version: null, fallback: 'configured-root-miss' }), 'From Omvra · not in your skill folders');
  assert.equal(describeSkillSource({ source: 'codebase', version: '0.0.0', fallback: 'no-configured-roots' }), 'From the project folder');
});
