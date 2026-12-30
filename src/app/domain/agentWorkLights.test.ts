import assert from 'node:assert/strict';
import test from 'node:test';
import type { AgentWork } from './agentWork.ts';
import { createAgentWorkLights } from './agentWorkLights.ts';

const claude: AgentWork = { agent: 'claude', name: 'Claude' };
const codex: AgentWork = { agent: 'openai', name: 'Codex' };

function setup(t: { mock: { timers: { enable: (options: { apis: ['setTimeout'] }) => void; tick: (ms: number) => void } } }) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let time = 1000;
  const lights = createAgentWorkLights(() => time);
  return { lights, pass: (ms: number) => { time += ms; t.mock.timers.tick(ms); } };
}

test('A light goes on when a session starts and off when it ends', t => {
  const { lights, pass } = setup(t);
  let calls = 0;
  lights.subscribe(() => { calls += 1; });
  lights.setSessions(new Map([['task:1', claude]]));
  const light = lights.get('task:1');
  assert.deepEqual(light, { ...claude, kind: 'session', startedAt: 1000 });
  pass(3000);
  lights.setSessions(new Map([['task:1', { ...claude }], ['task:2', codex]]));
  assert.equal(lights.get('task:1'), light, 'the same light, so nothing is drawn again');
  assert.equal(lights.get('task:2')?.startedAt, 4000);
  lights.setSessions(new Map());
  assert.equal(lights.get('task:1'), undefined);
  assert.equal(calls, 3);
});

test('A short pause is not a new start', t => {
  const { lights, pass } = setup(t);
  const work = new Map([['task:1', claude]]);
  lights.setSessions(work);
  pass(2000);
  lights.setSessions(new Map());
  pass(9000);
  lights.setSessions(work);
  assert.equal(lights.get('task:1')?.startedAt, 1000);
  lights.setSessions(new Map());
  pass(11_000);
  lights.setSessions(work);
  assert.equal(lights.get('task:1')?.startedAt, 23_000);
});

test('A change by another app fades by itself, and more changes keep it lit', t => {
  const { lights, pass } = setup(t);
  lights.addChange(['task:1'], claude);
  pass(6000);
  lights.addChange(['task:1'], claude);
  pass(9000);
  assert.deepEqual(lights.get('task:1'), { ...claude, kind: 'change', startedAt: 1000 });
  pass(1100);
  assert.equal(lights.get('task:1'), undefined);
});

test('A running session goes before a change', t => {
  const { lights, pass } = setup(t);
  lights.setSessions(new Map([['project:1', codex]]));
  lights.addChange(['task:1', 'project:1'], claude);
  assert.equal(lights.get('project:1')?.agent, 'openai');
  pass(10_100);
  assert.equal(lights.get('project:1')?.agent, 'openai');
  assert.equal(lights.get('task:1'), undefined);
});

test('What starts while the window is hidden starts when it is back', t => {
  const { lights, pass } = setup(t);
  lights.setHidden(true);
  lights.setSessions(new Map([['task:1', claude]]));
  pass(60_000);
  lights.setHidden(false);
  assert.equal(lights.get('task:1')?.startedAt, 61_000);
  pass(5000);
  lights.setHidden(true);
  lights.setHidden(false);
  assert.equal(lights.get('task:1')?.startedAt, 61_000);
});
