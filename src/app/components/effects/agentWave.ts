/**
 * The light behind what an agent works on: a ring rises through the item from the middle of its bottom edge and
 * leaves a glow with slow particles, in the color of the agent.
 *
 * It has to stay cheap. One WebGL picture holds every item that is drawn in a frame, and each item gets its part of
 * it. The particles move in the graphics chip. Between waves there are only a few pictures a second, and none for
 * items that are out of sight.
 */

import type { WaveAgent } from '../../domain/agentWork.ts';
import { getWaveMoment, WAVE_SECONDS, type WaveMoment } from './waveTiming';
import { RAINBOW, WAVE_PALETTES } from './wavePalettes';

/** At rest only the slow shimmer is left, and it needs few pictures. */
const REST_FRAME = 1000 / 15;
/** With reduced motion: how often to look whether the theme changed. */
const STILL_FRAME = 1000;
/** From this height on an item shows the light at its full size. */
const FULL_HEIGHT = 150;
/** Rows and bars get less than their share, or the glow would lie behind their only line of text. */
const SMALLEST_SHARE = 0.17;
const MAX_PICTURE = 4096;
const CELL = 6;
const MAX_SCALE = 2;

const SHARED = `
precision highp float;
uniform vec2 u_size;      // CSS pixels
uniform vec2 u_corner;    // where this item lies in the shared picture, in device pixels
uniform float u_share;    // smaller than 1 on low items, such as rows and bars
uniform float u_scale;    // device pixels in one CSS pixel
uniform float u_time;     // seconds in this wave
uniform float u_clock;    // seconds drawn since the start, for slow movements
uniform float u_settled;  // 0 while the wave runs, 1 at rest
uniform float u_rest;     // as u_settled, but keeps the last wave's rest while the next one begins
uniform bool u_rainbow;
uniform bool u_light;     // a light card
uniform vec4 u_hues[${RAINBOW.length}];  // colour, and where it sits across the card

float origin() { return 49.0 * u_share; }  // the wave starts this far above the bottom edge

float easeOut(float x) { x = 1.0 - clamp(x, 0.0, 1.0); return 1.0 - x * x; }
float progress() { return 1.2 * easeOut(u_time / ${WAVE_SECONDS}); }

// Keeps the text readable: the picture is strong only near the bottom edge.
float reach(float up) {
  float full = 55.0 * u_share, faint = 85.0 * u_share;
  return up < faint ? mix(1.0, 0.2, clamp((up - full) / (faint - full), 0.0, 1.0)) : mix(0.2, 0.133, (up - faint) / max(1.0, u_size.y - faint));
}

// The ring passes in a moment, so it may be much stronger behind the text.
float pulseReach(float up) { return max(reach(up), 0.72); }

vec4 paint(vec4 color, float x) {
  if (u_rainbow) {
    vec3 hue = u_hues[0].rgb;
    for (int i = 1; i < ${RAINBOW.length}; i++) {
      hue = mix(hue, u_hues[i].rgb, clamp((x / u_size.x - u_hues[i - 1].a) / (u_hues[i].a - u_hues[i - 1].a), 0.0, 1.0));
    }
    float tone = color.r * 255.0 / 128.0;
    color.rgb = tone < 1.0 ? hue * tone : mix(hue, vec3(1.0), min(1.0, tone - 1.0));
  }
  return vec4(color.rgb * color.a, color.a);
}
`;

const FIELD_VERTEX = `
attribute vec2 a_corner;
void main() { gl_Position = vec4(a_corner, 0.0, 1.0); }
`;

const FIELD_FRAGMENT = `${SHARED}
uniform vec4 u_glow[5];
uniform vec4 u_ring[2];
uniform float u_pulse;

void main() {
  vec2 at = (gl_FragCoord.xy - u_corner) / u_scale;  // from the bottom left
  float u = at.x * 2.0 / u_size.x - 1.0;
  float breath = sin(u_clock * 1.2566);

  // The glow, bent up at both ends.
  float curl = 6.0 * u * u * sin(u_clock + u * 3.0) + 3.0 * sin(u * 5.0 + u_clock);
  float rise = 23.0 * u * u + (1.0 - u_rest) * curl + u_rest * (2.0 * breath + 1.5 * sin(u * 5.0 + u_clock * 1.2566));
  float v = (at.y + 2.0 * u_share) / ((88.0 + rise) * u_share);
  vec4 glow = v < 0.055 ? mix(paint(u_glow[0], at.x), paint(u_glow[1], at.x), v / 0.055)
    : v < 0.18 ? mix(paint(u_glow[1], at.x), paint(u_glow[2], at.x), (v - 0.055) / 0.125)
    : v < 0.46 ? mix(paint(u_glow[2], at.x), paint(u_glow[3], at.x), (v - 0.18) / 0.28)
    : mix(paint(u_glow[3], at.x), paint(u_glow[4], at.x), min(1.0, (v - 0.46) / 0.54));
  float power = 0.22 + 0.18 * easeOut(u_time / 0.28) * (1.0 - u_rest) + u_rest * (0.69 + 0.07 * breath);
  if (u_light) power = min(1.0, power / 0.69);  // on white the colour has to cover more
  vec4 color = glow * power * max(u_rest, smoothstep(0.0, 0.16, u_time));

  // The ring.
  float p = progress();
  vec4 ring = vec4(0.0);
  if (p < 1.2) {
    vec2 center = vec2(u_size.x / 2.0, origin());
    float radius = length(vec2(u_size.x / 2.0, u_size.y - origin()));
    float from = distance(at, center) - p * radius;
    vec4 inner = paint(u_ring[0], at.x), front = paint(u_ring[1], at.x);
    float trail = clamp(1.0 + from / (95.0 * u_share), 0.0, 1.0);
    ring = from < 0.0 ? mix(inner * trail * trail * 0.6, front, smoothstep(-14.0, 0.0, from))
      : front * pow(clamp(1.0 - from / 16.0, 0.0, 1.0), 2.0);
    ring *= u_pulse * smoothstep(0.0, 0.2, p) * (1.0 - smoothstep(0.52, 1.19, p));
  }
  gl_FragColor = color * reach(at.y) + ring * pulseReach(at.y);
}
`;

const POINT_VERTEX = `${SHARED}
attribute vec3 a_cell;  // x, distance from the bottom, seed
uniform vec4 u_particles[3];
varying vec4 v_color;

void main() {
  vec2 cell = a_cell.xy;
  float seed = a_cell.z;
  vec2 center = vec2(u_size.x / 2.0, origin());
  float radius = length(vec2(u_size.x / 2.0, u_size.y - origin()));
  float away = distance(cell, center);
  float arrival = away / radius;
  float age = u_time - 0.2 - 0.52 * arrival;
  float p = progress();
  float wave = p >= 1.2 ? 0.0 : exp(-pow((p - arrival) / 0.115, 2.0));
  float burst = smoothstep(0.0, 1.0, (70.0 * u_share - cell.y) / (38.0 * u_share)) * easeOut(age / 0.22) * (1.0 - u_settled);
  float drift = max(0.0, age);
  vec2 at = cell + (cell - center) * wave * 17.0 * u_share / max(1.0, away);
  at += vec2((seed - 0.5) * 36.0 * u_share, -(cell.y - 12.0 * u_share) * 0.55) * burst * drift;

  float shimmer = 0.5 + 0.5 * sin(seed * 90.0 + u_clock * 2.7);
  float tail = u_rest * smoothstep(0.0, 1.0, (122.0 * u_share - cell.y) / (100.0 * u_share)) * shimmer;
  float size = 0.85 + wave * 1.65 + burst * (0.55 + 1.15 * seed) + tail * 2.0;
  float strength = (0.12 * (1.0 - u_rest) * smoothstep(0.0, 0.16, u_time) + wave * 0.63 + burst * 0.69 + tail * 0.77) * seed
    * (0.72 + 0.28 * smoothstep(0.0, 1.0, (u_size.y - cell.y - 70.0) / 65.0));

  vec4 grain = seed > 0.86 ? u_particles[0] : seed > 0.55 ? u_particles[1] : u_particles[2];
  grain = paint(grain, cell.x);
  // Ink on the white part of a light card, sparks inside the glow.
  if (u_light) grain.rgb = mix(grain.rgb, vec3(1.0), 1.0 - smoothstep(14.0 * u_share, 40.0 * u_share, at.y));
  v_color = grain * strength * mix(reach(at.y), pulseReach(at.y), wave);
  gl_Position = vec4(at / u_size * 2.0 - 1.0, 0.0, 1.0);
  gl_PointSize = size * u_scale;
}
`;

const POINT_FRAGMENT = `
precision mediump float;
varying vec4 v_color;
void main() { gl_FragColor = v_color; }
`;

/** What lies behind the light decides whether it adds light or ink. */
export type WaveSurface = 'light' | 'dark';

interface Wave {
  canvas: HTMLCanvasElement;
  context: CanvasRenderingContext2D;
  agent: WaveAgent;
  startedAt: number;
  /** For an item with a color of its own. Otherwise the theme decides. */
  surface?: WaveSurface;
  /** How high the glow is, as a share of the glow on a card. Otherwise the height of the item decides. */
  share?: number;
  isInView: boolean;
  width: number;
  height: number;
  scale: number;
  cells: Float32Array;
  buffer: WebGLBuffer | null;
  drawnAt: number;
  drawnOn?: WaveSurface;
}

interface Painter {
  /** Draws these items at once, below each other, and gives each its part. */
  paint: (waves: Wave[], now: number, isStill: boolean) => void;
}

function createPainter(onLost: () => void): Painter | null {
  const picture = new OffscreenCanvas(1, 1);
  // Without a graphics chip this would cost too much, so then there is no light.
  const gl = picture.getContext('webgl', { alpha: true, antialias: false, depth: false, powerPreference: 'low-power', failIfMajorPerformanceCaveat: true });
  if (!gl) return null;
  picture.addEventListener('webglcontextlost', onLost);

  const link = (vertex: string, fragment: string, attribute: string) => {
    const program = gl.createProgram()!;
    for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    gl.bindAttribLocation(program, 0, attribute);
    gl.linkProgram(program);
    const known = new Map<string, WebGLUniformLocation | null>();
    const uniform = (name: string) => {
      if (!known.has(name)) known.set(name, gl.getUniformLocation(program, name));
      return known.get(name)!;
    };
    return { program, uniform };
  };
  const field = link(FIELD_VERTEX, FIELD_FRAGMENT, 'a_corner');
  const points = link(POINT_VERTEX, POINT_FRAGMENT, 'a_cell');
  if (![field, points].every(({ program }) => gl.getProgramParameter(program, gl.LINK_STATUS))) return null;

  const corners = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, corners);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.enable(gl.BLEND);
  gl.enable(gl.SCISSOR_TEST);
  gl.blendFunc(gl.ONE, gl.ONE);
  const hues = new Float32Array(RAINBOW.flatMap(stop => [...stop.color.slice(0, 3), stop.at]));

  const drawWave = (wave: Wave, bottom: number, moment: WaveMoment, surface: WaveSurface) => {
    const palette = WAVE_PALETTES[wave.agent][surface];
    const { width, height } = wave.canvas;
    const use = ({ program, uniform }: typeof field) => {
      gl.useProgram(program);
      gl.uniform2f(uniform('u_size'), wave.width, wave.height);
      gl.uniform2f(uniform('u_corner'), 0, bottom);
      gl.uniform1f(uniform('u_share'), wave.share ?? Math.min(1, Math.max(SMALLEST_SHARE, (wave.height / FULL_HEIGHT) ** 2)));
      gl.uniform1f(uniform('u_scale'), wave.scale);
      gl.uniform1f(uniform('u_time'), moment.time);
      gl.uniform1f(uniform('u_clock'), moment.clock);
      gl.uniform1f(uniform('u_settled'), moment.settled);
      gl.uniform1f(uniform('u_rest'), moment.rest);
      gl.uniform1i(uniform('u_rainbow'), palette.isRainbow ? 1 : 0);
      gl.uniform4fv(uniform('u_hues'), hues);
      gl.uniform1i(uniform('u_light'), palette.isLight ? 1 : 0);
    };
    gl.viewport(0, bottom, width, height);
    gl.scissor(0, bottom, width, height);

    use(field);
    gl.uniform4fv(field.uniform('u_glow'), palette.glow.flat());
    gl.uniform4fv(field.uniform('u_ring'), palette.ring.flat());
    gl.uniform1f(field.uniform('u_pulse'), palette.pulse);
    gl.bindBuffer(gl.ARRAY_BUFFER, corners);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    use(points);
    gl.uniform4fv(points.uniform('u_particles'), palette.particles.flat());
    if (!wave.buffer) {
      wave.buffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, wave.buffer);
      gl.bufferData(gl.ARRAY_BUFFER, wave.cells, gl.STATIC_DRAW);
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, wave.buffer);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.POINTS, 0, wave.cells.length / 3);
  };

  const paintTogether = (waves: Wave[], now: number, isStill: boolean) => {
    const width = Math.max(...waves.map(({ canvas }) => canvas.width));
    const height = waves.reduce((sum, { canvas }) => sum + canvas.height, 0);
    if (picture.width !== width) picture.width = width;
    if (picture.height !== height) picture.height = height;
    gl.scissor(0, 0, width, height);
    gl.clear(gl.COLOR_BUFFER_BIT);
    let bottom = 0;
    for (const wave of waves) {
      wave.drawnAt = now;
      wave.drawnOn = getSurface(wave);
      drawWave(wave, bottom, getWaveMoment(now - wave.startedAt, isStill), wave.drawnOn);
      bottom += wave.canvas.height;
    }
    const copy = picture.transferToImageBitmap();
    let top = height;
    for (const { canvas, context } of waves) {
      top -= canvas.height;
      context.globalCompositeOperation = 'copy';
      context.drawImage(copy, 0, top, canvas.width, canvas.height, 0, 0, canvas.width, canvas.height);
    }
    copy.close();
  };

  return {
    paint(waves, now, isStill) {
      let batch: Wave[] = [];
      let height = 0;
      for (const wave of waves) {
        if (batch.length > 0 && height + wave.canvas.height > MAX_PICTURE) {
          paintTogether(batch, now, isStill);
          batch = [];
          height = 0;
        }
        batch.push(wave);
        height += wave.canvas.height;
      }
      if (batch.length > 0) paintTogether(batch, now, isStill);
    },
  };
}

const waves = new Set<Wave>();
let painter: Painter | null | undefined;
let frame = 0;
let pause = 0;

function getPainter(): Painter | null {
  painter ??= painter === null ? null : createPainter(() => {
    // The graphics chip was reset. Start over with the next picture.
    painter = undefined;
    waves.forEach(wave => { wave.buffer = null; });
  });
  return painter;
}

function getSurface({ surface }: Wave): WaveSurface {
  return surface ?? (document.documentElement.classList.contains('dark') ? 'dark' : 'light');
}

const reducedMotion = typeof window === 'undefined' ? undefined : window.matchMedia('(prefers-reduced-motion: reduce)');

function tick(now: number) {
  frame = 0;
  const isStill = reducedMotion!.matches;
  const inView = [...waves].filter(wave => wave.isInView && wave.canvas.width > 0 && wave.cells.length > 0);
  const isMoving = (wave: Wave) => !isStill && getWaveMoment(now - wave.startedAt).time < WAVE_SECONDS;
  const due = inView.filter(wave => isMoving(wave) || wave.drawnOn === undefined || (isStill ? wave.drawnOn !== getSurface(wave) : now - wave.drawnAt >= REST_FRAME * 0.9));
  if (due.length > 0) getPainter()?.paint(due, now, isStill);
  if (inView.length === 0 || painter === null) return;
  if (inView.some(isMoving)) requestTick();
  else pause = window.setTimeout(requestTick, isStill ? STILL_FRAME : REST_FRAME);
}

function requestTick() {
  window.clearTimeout(pause);
  if (!frame) frame = requestAnimationFrame(tick);
}

/** Prepares the graphics ahead of time, so the first wave is not late. */
export function prepareAgentWave() {
  getPainter();
}

/** Keeps the light in `canvas` until the returned function is called. `startedAt` is on the clock of `performance.now()`. */
export function addAgentWave(canvas: HTMLCanvasElement, { agent, startedAt, surface, share }: Pick<Wave, 'agent' | 'startedAt' | 'surface' | 'share'>): () => void {
  const context = canvas.getContext('2d');
  if (!context) return () => {};
  const wave: Wave = { canvas, context, agent, startedAt, surface, share, isInView: true, width: 0, height: 0, scale: 1, cells: new Float32Array(), buffer: null, drawnAt: 0 };
  waves.add(wave);

  const measure = () => {
    const { clientWidth: width, clientHeight: height } = canvas;
    if (!width || !height || (width === wave.width && height === wave.height)) return;
    Object.assign(wave, { width, height, scale: Math.min(devicePixelRatio, MAX_SCALE), buffer: null, drawnOn: undefined });
    canvas.width = Math.round(width * wave.scale);
    canvas.height = Math.round(height * wave.scale);
    const cells: number[] = [];
    for (let y = CELL / 2; y < height; y += CELL) for (let x = CELL / 2; x < width; x += CELL) cells.push(x, y, Math.random());
    wave.cells = new Float32Array(cells);
    requestTick();
  };
  const sizes = new ResizeObserver(measure);
  const views = new IntersectionObserver(entries => {
    wave.isInView = entries[entries.length - 1].isIntersecting;
    if (wave.isInView) requestTick();
  });
  sizes.observe(canvas);
  views.observe(canvas);
  measure();

  return () => {
    sizes.disconnect();
    views.disconnect();
    waves.delete(wave);
  };
}
