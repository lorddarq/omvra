/** One wave, from the first light at the bottom edge to the resting glow. */
export const WAVE_SECONDS = 1.65;
/** Two waves in a row say that work starts. */
const FIRST_WAVES = 2;
/** Then one now and then, while the work goes on. */
const INTERVAL_SECONDS = 10;
/** The resting glow of an earlier wave gives way to the next one over this time. */
const HANDOVER_SECONDS = 0.45;

export interface WaveMoment {
  /** Seconds in this wave. At rest it is `WAVE_SECONDS` or more. */
  time: number;
  /** Seconds since the start, for the slow movements. */
  clock: number;
  /** 0 while the wave runs, 1 at rest. */
  settled: number;
  /** As `settled`, but keeps the last wave's rest while the next one begins. */
  rest: number;
}

const smooth = (x: number) => { const y = Math.min(1, Math.max(0, x)); return y * y * (3 - 2 * y); };

/**
 * What to draw this long after the work started. It depends on nothing else, so an item that comes into view later,
 * or in another view, is in step with the rest.
 */
export function getWaveMoment(milliseconds: number, isStill = false): WaveMoment {
  const clock = Math.max(0, milliseconds) / 1000;
  if (isStill) return { time: WAVE_SECONDS, clock: 0, settled: 1, rest: 1 };
  const isFirst = clock < WAVE_SECONDS;
  const time = clock < WAVE_SECONDS * FIRST_WAVES ? clock % WAVE_SECONDS : clock < INTERVAL_SECONDS ? clock - WAVE_SECONDS * (FIRST_WAVES - 1) : clock % INTERVAL_SECONDS;
  const settled = smooth((time - 0.55) / 1.1);
  return { time, clock, settled, rest: isFirst ? settled : Math.max(settled, 1 - smooth(time / HANDOVER_SECONDS)) };
}
