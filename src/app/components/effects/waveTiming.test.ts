import assert from 'node:assert/strict';
import test from 'node:test';
import { getWaveMoment, WAVE_SECONDS } from './waveTiming.ts';

/** When a wave begins, in seconds after the work started. */
function findStarts(seconds: number): number[] {
  const starts = [0];
  let last = 0;
  for (let at = 0; at < seconds * 1000; at += 10) {
    const { time } = getWaveMoment(at);
    if (time < last) starts.push(Math.round(at / 10) / 100);
    last = time;
  }
  return starts;
}

test('Two waves in a row when work starts, then one every 10 seconds', () => {
  assert.deepEqual(findStarts(35), [0, WAVE_SECONDS, 10, 20, 30]);
});

test('The glow of the last wave does not jump when the next one begins', () => {
  for (const start of [WAVE_SECONDS, 10, 20]) {
    assert.ok(Math.abs(getWaveMoment(start * 1000 - 1).rest - getWaveMoment(start * 1000 + 1).rest) < 0.01, `at ${start} s`);
  }
  assert.equal(getWaveMoment(0).rest, 0, 'the first one starts from an empty item');
});

test('With reduced motion there is only the resting glow', () => {
  assert.deepEqual(getWaveMoment(300, true), getWaveMoment(12_345, true));
  assert.equal(getWaveMoment(300, true).rest, 1);
});
