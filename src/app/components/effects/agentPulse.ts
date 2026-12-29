/**
 * Lights up what an agent works on or has just changed: a rainbow rises through the item from the middle of its
 * bottom edge, and the item bends, softens and splits as the wave passes, its outline included.
 *
 * It has to stay cheap. The ripple and the light are pictures that are
 * made once and lie above the view. A pulse only animates scale and opacity, which the graphics chip does
 * alone: no script per frame, no layout, and no repaint of the view.
 */

import { getRingMap, MAP_REACH } from './ringMap';

/** The pulse is always laid out at this size, and scaled. That way one filter serves every pulse. */
const SIZE = 640;
/** A wave keeps going: it ends at half its average speed, and is gone before it would seem to stop. */
const SPREAD = 'cubic-bezier(0.2, 0.3, 0.7, 0.85)';
const SMALLEST_SIDE = 16;
/** Over the views and under dialogs. In a dialog it lies right above that dialog. */
const LAYER = 40;
/** How far the lens reaches past the item, so its outline bends as well. Little enough to leave its neighbors alone. */
const MARGIN = 8;
const FILTER_ID = 'omvra-agent-pulse';
/** The largest push and the blur, in px at full size. */
const PUSH = 6.5;
const SOFTNESS = 0.9;
const ABERRATION = 0.3;
/** How far red and blue are ahead of and behind green at the front of the light. */
const FRINGE = 0.016;

type Box = Pick<DOMRect, 'left' | 'top' | 'right' | 'bottom'>;

function overlap(first: Box, second: Box): Box {
  return { left: Math.max(first.left, second.left), top: Math.max(first.top, second.top), right: Math.min(first.right, second.right), bottom: Math.min(first.bottom, second.bottom) };
}

/** The part of an element a person can see now, or null if it is scrolled away or covered. */
function getVisiblePart(host: HTMLElement): Box | null {
  let part = overlap(host.getBoundingClientRect(), { left: 0, top: 0, right: window.innerWidth, bottom: window.innerHeight });
  for (let parent = host.parentElement; parent; parent = parent.parentElement) {
    if (getComputedStyle(parent).overflow !== 'visible') part = overlap(part, parent.getBoundingClientRect());
  }
  if (part.right - part.left < SMALLEST_SIDE || part.bottom - part.top < SMALLEST_SIDE) return null;
  const top = document.elementFromPoint((part.left + part.right) / 2, (part.top + part.bottom) / 2);
  return top && host.contains(top) ? part : null;
}

const smoothstep = (from: number, to: number, value: number) => {
  const x = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return x * x * (3 - 2 * x);
};

/** How much light there is at a distance from the middle, where 1 is the front of the wave. */
function lightAt(distance: number): number {
  const trail = Math.exp(-1.5 * Math.max(0, 0.92 - distance));
  const crest = Math.exp(-(((distance - 0.88) / 0.075) ** 2));
  return (1 - smoothstep(0.8, 1.06, distance)) * trail * smoothstep(-0.2, 0.4, distance) * 0.9 + crest * 0.1;
}

/** Blue where the wave starts, through the spectrum to red at its front. */
const RAINBOW: Array<[distance: number, red: number, green: number, blue: number]> = [
  [0.2, 10, 124, 255], [0.42, 16, 176, 255], [0.56, 44, 214, 214], [0.68, 88, 222, 120],
  [0.79, 255, 220, 60], [0.89, 255, 146, 50], [1, 255, 64, 48],
];

function rainbowAt(distance: number, channel: number): number {
  const next = RAINBOW.findIndex(([at]) => at > distance);
  if (next === 0) return RAINBOW[0][channel + 1] / 255;
  if (next < 0) return RAINBOW[RAINBOW.length - 1][channel + 1] / 255;
  const [from, to] = [RAINBOW[next - 1], RAINBOW[next]];
  return (from[channel + 1] + (to[channel + 1] - from[channel + 1]) * smoothstep(from[0], to[0], distance)) / 255;
}

/**
 * On a light view the rainbow is multiplied, which keeps the ink dark. On a dark view it is added as light.
 * Something with a color of its own needs both, or half of the hues would be lost in it.
 */
type Surface = 'light' | 'dark' | 'color';
const BLEND: Record<Surface, string> = { light: 'multiply', dark: 'screen', color: 'hard-light' };

function drawLight(surface: Surface): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  const size = SIZE / 2;
  canvas.width = canvas.height = size;
  const context = canvas.getContext('2d')!;
  const image = context.createImageData(size, size);
  for (let index = 0; index < size * size; index += 1) {
    const x = (index % size + 0.5) / size * 2 - 1;
    const y = (Math.floor(index / size) + 0.5) / size * 2 - 1;
    const distance = Math.hypot(x, y) * MAP_REACH;
    for (let channel = 0; channel < 3; channel += 1) {
      const light = lightAt(distance + (channel - 1) * FRINGE);
      const hue = rainbowAt(distance, channel);
      const value = surface === 'light' ? 1 - light * (1 - hue) : surface === 'dark' ? hue * light ** 1.3 * 0.9 : hue;
      image.data[index * 4 + channel] = 255 * value;
    }
    // Solid at the front: half-clear yellow on blue is grey.
    image.data[index * 4 + 3] = surface === 'color' ? 255 * Math.min(1, lightAt(distance) * 2) : 255;
  }
  context.putImageData(image, 0, 0);
  return canvas;
}

const lights = new Map<Surface, HTMLCanvasElement>();
let stopCurrent: (() => void) | undefined;

function getSurface(host?: HTMLElement): Surface {
  if (host?.dataset.agentWorkSurface === 'color') return 'color';
  return document.documentElement.classList.contains('dark') ? 'dark' : 'light';
}

function getLight(surface: Surface): HTMLCanvasElement {
  const light = lights.get(surface) ?? drawLight(surface);
  lights.set(surface, light);
  return light;
}

/** Bends the view under the ripple. Red is pushed further than green and blue, which splits edges into colors. */
function addLensFilter(root: Document | ShadowRoot) {
  if (root.getElementById(FILTER_ID)) return;
  const box = `x="0" y="0" width="${SIZE}" height="${SIZE}"`;
  // The map runs from -0.5 to 0.5, so the scale is twice the push.
  const channel = (name: string, share: number, values: string) => `
    <feDisplacementMap in="SourceGraphic" in2="map" scale="${PUSH * 2 * share}" xChannelSelector="R" yChannelSelector="G" />
    <feColorMatrix values="${values}" result="${name}" />`;
  const holder = document.createElement('div');
  holder.innerHTML = `<svg aria-hidden="true" width="0" height="0" style="position:absolute;pointer-events:none">
    <filter id="${FILTER_ID}" ${box} filterUnits="userSpaceOnUse" primitiveUnits="userSpaceOnUse" color-interpolation-filters="sRGB">
      <feImage href="${getRingMap()}" ${box} preserveAspectRatio="none" result="map" />
      <feColorMatrix in="map" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 1 0 0" result="lens" />
      ${channel('red', 1 + ABERRATION, '1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 0 1')}
      ${channel('cyan', 1 - ABERRATION / 2, '0 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 0 1')}
      <feBlend in="red" in2="cyan" mode="screen" />
      <feGaussianBlur stdDeviation="${SOFTNESS}" />
      <feComposite in2="lens" operator="in" />
    </filter></svg>`;
  (root === document ? document.body : root).append(holder.firstElementChild!);
}

/** Makes the pictures ahead of time, so the first pulse is not late. A shadow root needs a lens of its own. */
export function prepareAgentPulse(root: Document | ShadowRoot = document) {
  getLight(getSurface());
  addLensFilter(root);
}

export function stopAgentPulse() {
  stopCurrent?.();
}

interface Stage {
  parent: HTMLElement;
  /** Where the lens goes, if not with the light. */
  lensParent?: HTMLElement;
  position: 'fixed' | 'absolute';
  zIndex: string;
  left: number;
  top: number;
  width: number;
  height: number;
  /** Whose corners the light follows. */
  shape?: HTMLElement;
  surface: Surface;
  /** A picture of the wave to start from. It turns into the light as it grows. Drawn to the same measure as the light. */
  opening?: HTMLElement | SVGElement;
  reducedMotion: boolean;
  onStop?: () => void;
}

/** How long a pulse over an item takes, and how far its front travels from the middle of the bottom edge. */
export function measureAgentPulse(width: number, height: number) {
  const farthest = Math.hypot(width / 2, height);
  return { duration: Math.min(1500, Math.max(800, 700 + farthest * 0.85)), reach: farthest * 1.35 };
}

/** Draws one pulse. It starts at the middle of the bottom edge. There is one at a time, so a new one ends the last. */
function draw({ parent, lensParent = parent, position, zIndex, left, top, width, height, shape, surface, opening, reducedMotion, onStop }: Stage): () => void {
  stopAgentPulse();
  const { duration, reach } = measureAgentPulse(width, height);
  const scale = reach * MAP_REACH * 2 / SIZE;
  const grow = [`scale(${scale * 0.04})`, `scale(${scale})`];

  const place = (layer: HTMLElement | SVGElement, margin: number) => Object.assign(layer.style, {
    position: 'absolute', maxWidth: 'none', opacity: '0', transform: grow[1],
    left: `${width / 2 + margin - SIZE / 2}px`, top: `${height + margin - SIZE / 2}px`, width: `${SIZE}px`, height: `${SIZE}px`,
  });
  /** A window onto one layer, as large as the item and a margin around it. */
  const addWindow = (owner: HTMLElement, layer: HTMLElement, margin: number) => {
    const frame = document.createElement('div');
    frame.setAttribute('aria-hidden', 'true');
    frame.dataset.agentPulse = '';
    Object.assign(frame.style, {
      position, zIndex, overflow: 'hidden', pointerEvents: 'none',
      left: `${left - margin}px`, top: `${top - margin}px`, width: `${width + margin * 2}px`, height: `${height + margin * 2}px`,
    });
    place(layer, margin);
    layer.style.borderRadius = '50%';
    frame.append(layer);
    owner.append(frame);
    return frame;
  };

  const light = getLight(surface);
  const lightFrame = addWindow(parent, light, 0);
  lightFrame.style.mixBlendMode = BLEND[surface];
  if (shape) {
    const { borderRadius, cornerShape } = getComputedStyle(shape) as CSSStyleDeclaration & { cornerShape?: string };
    Object.assign(lightFrame.style, { borderRadius, cornerShape });
  }
  const frames = [lightFrame];
  // The lens lies over the light, so the edge of the light bends together with the edge of the item.
  if (!reducedMotion) {
    addLensFilter(lensParent.getRootNode() as Document | ShadowRoot);
    const lens = document.createElement('div');
    lens.style.backdropFilter = `url(#${FILTER_ID})`;
    frames.push(addWindow(lensParent, lens, MARGIN));
    lens.animate({ transform: grow }, { duration, easing: SPREAD });
    lens.animate(opening ? { opacity: [0, 0, 1, 1, 0], offset: [0, 0.14, 0.3, 0.5, 1] } : { opacity: [0, 1, 1, 0], offset: [0, 0.1, 0.5, 1] }, { duration });
    light.animate({ transform: grow }, { duration, easing: SPREAD });
  }

  if (opening) {
    place(opening, 0);
    lightFrame.append(opening);
    opening.animate({ transform: grow }, { duration, easing: SPREAD });
    opening.animate({ opacity: [1, 1, 0], offset: [0, 0.16, 0.42] }, { duration });
  }

  const stop = () => {
    if (stopCurrent !== stop) return;
    stopCurrent = undefined;
    light.getAnimations().forEach(animation => animation.cancel());
    frames.forEach(frame => frame.remove());
    onStop?.();
  };
  stopCurrent = stop;
  // The light fades early, so it never covers the item for long. With reduced motion this is all there is.
  const fade = opening ? { opacity: [0, 0, 0.9, 0.55, 0.22, 0], offset: [0, 0.12, 0.36, 0.55, 0.77, 1] } : { opacity: [0, 1, 0.85, 0.55, 0.22, 0], offset: [0, 0.08, 0.25, 0.5, 0.75, 1] };
  light.animate(fade, { duration }).onfinish = stop;
  return stop;
}

/**
 * Plays once over what can be seen of the hosts, as one item even when they are apart.
 * Returns false when none of them can be seen.
 */
export function playAgentPulse(hosts: HTMLElement[], reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches): boolean {
  const parts = hosts.map(getVisiblePart).filter(part => part !== null);
  if (parts.length === 0) return false;
  const left = Math.min(...parts.map(part => part.left));
  const top = Math.min(...parts.map(part => part.top));
  const stop = draw({
    parent: document.body, position: 'fixed', left, top,
    width: Math.max(...parts.map(part => part.right)) - left, height: Math.max(...parts.map(part => part.bottom)) - top,
    zIndex: String(Math.max(LAYER, (parseInt(getComputedStyle(hosts[0]).zIndex, 10) || 0) + 1)),
    shape: hosts.length === 1 ? hosts[0] : undefined, surface: getSurface(hosts[0]), reducedMotion,
    onStop: () => {
      window.removeEventListener('scroll', stop, true);
      window.removeEventListener('pointerdown', stop, true);
    },
  });
  // It lies above the view, so it would stay behind when the view scrolls, and be in the way of a drag or a dialog.
  window.addEventListener('scroll', stop, { capture: true, passive: true });
  window.addEventListener('pointerdown', stop, { capture: true, passive: true });
  return true;
}

/**
 * Plays once in two empty layers that cover the item. They move and scale with it, so scrolling does not end the pulse.
 * The light is blended with the item, which cuts their group off from what is behind it. The lens needs to see that,
 * so its layer lies outside the group.
 */
export function playAgentPulseInside(light: HTMLElement, lens: HTMLElement, opening?: HTMLElement | SVGElement): () => void {
  return draw({
    parent: light, lensParent: lens, position: 'absolute', zIndex: 'auto', left: 0, top: 0, width: light.offsetWidth, height: light.offsetHeight,
    shape: light, surface: getSurface(light), opening, reducedMotion: false,
  });
}
