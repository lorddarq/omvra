// The app's rainbow, dressed up for the website: it starts as a clear shape, and its front ends in particles.
import { measureAgentPulse, playAgentPulseInside } from '../../../src/app/components/effects/agentPulse';
import { MAP_REACH } from '../../../src/app/components/effects/ringMap';

/** The opening shape, in flat steps from the outside in. The gradient starts at blue, so its other colors unfold from here. */
const STEPS: Array<[size: number, color: string]> = [[0.6, '#a5dcff'], [0.47, '#6fbcff'], [0.33, '#2f8dff']];
/** The colors at the front of the wave, which the particles come from. */
const PARTICLES = ['#ff6a5c', '#ff8a4c', '#ffa63d', '#ffc93d'];

/** A square with the smooth corners of the logo and of the app's cards. */
function smoothSquare(size: number): string {
  const points = Array.from({ length: 96 }, (_, index) => {
    const angle = index / 96 * 2 * Math.PI;
    const side = (value: number) => (Math.sign(value) * Math.abs(value) ** 0.5 * size).toFixed(4);
    return `${side(Math.cos(angle))} ${side(Math.sin(angle))}`;
  });
  return `M${points.join('L')}Z`;
}

const paths = STEPS.map(([size, color]) => `<path d="${smoothSquare(size)}" fill="${color}"/>`).join('');
const particleShape = `path("${smoothSquare(5).replace(/-?[\d.]+/g, value => (Number(value) + 5).toFixed(2))}")`;

function createOpening(): SVGElement {
  const holder = document.createElement('div');
  holder.innerHTML = `<svg viewBox="${-MAP_REACH} ${-MAP_REACH} ${MAP_REACH * 2} ${MAP_REACH * 2}" aria-hidden="true">${paths}</svg>`;
  return holder.firstElementChild as SVGElement;
}

/** When the front has covered a share of its way, as a share of the time. This is the curve in `SPREAD`, read the other way. */
function timeAt(share: number): number {
  const curve = (s: number, first: number, second: number) => 3 * (1 - s) ** 2 * s * first + 3 * (1 - s) * s ** 2 * second + s ** 3;
  let s = 0;
  while (s < 1 && curve(s, 0.3, 0.85) < share) s += 0.02;
  return curve(s, 0.2, 0.7);
}

/** Small pieces come off the front as it reaches the top of the item. They keep its direction, and shrink away. */
function addParticles(layer: HTMLElement): () => void {
  const width = layer.offsetWidth, height = layer.offsetHeight;
  const { duration, reach } = measureAgentPulse(width, height);
  const count = Math.round(Math.min(44, Math.max(22, width / 11)));
  const particles = Array.from({ length: count }, (_, index) => {
    const x = (index + 0.15 + Math.random() * 0.7) / count * width;
    const y = height * 0.3 * Math.random() ** 1.8;
    const distance = Math.hypot(x - width / 2, height - y);
    const travel = 26 + Math.random() * 48;
    const [dx, dy] = [(x - width / 2) / distance * travel, (y - height) / distance * travel];
    const size = 0.45 + Math.random() ** 2 * 0.75;
    const particle = document.createElement('div');
    Object.assign(particle.style, {
      position: 'absolute', left: `${x - 5}px`, top: `${y - 5}px`, width: '10px', height: '10px', opacity: '0',
      background: PARTICLES[Math.floor(Math.random() * PARTICLES.length)], clipPath: particleShape,
    });
    layer.append(particle);
    const turn = (Math.random() - 0.5) * 120;
    particle.animate([
      { transform: `scale(${size * 0.5})`, opacity: 0 },
      { transform: `translate(${dx * 0.45}px, ${dy * 0.45}px) rotate(${turn * 0.45}deg) scale(${size})`, opacity: 1, offset: 0.2 },
      { transform: `translate(${dx}px, ${dy}px) rotate(${turn}deg) scale(${size * 0.15})`, opacity: 0.6 },
    ], { delay: timeAt(distance / reach) * duration, duration: 700 + Math.random() * 500, easing: 'cubic-bezier(0.25, 0.6, 0.45, 0.95)' }).onfinish = () => particle.remove();
    return particle;
  });
  return () => particles.forEach(particle => particle.remove());
}

/** Plays once in two empty layers over the item. The first is grouped with the item, the second lies outside that group. */
export function playSitePulse(light: HTMLElement, lens: HTMLElement): () => void {
  const stopPulse = playAgentPulseInside(light, lens, createOpening());
  const stopParticles = addParticles(lens);
  return () => { stopPulse(); stopParticles(); };
}
