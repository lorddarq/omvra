import { useEffect, useState, type CSSProperties } from 'react';

/** Elapsed story time in ms. Infinity means "rest": the finished scene. */
export function useStoryClock(playKey: number, duration: number, freezeAt?: number | null): number {
  const [t, setT] = useState(Number.POSITIVE_INFINITY);
  useEffect(() => {
    if (freezeAt != null) { setT(freezeAt); return; }
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { setT(Number.POSITIVE_INFINITY); return; }
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const elapsed = now - start;
      if (elapsed >= duration) { setT(Number.POSITIVE_INFINITY); return; }
      setT(elapsed);
      raf = requestAnimationFrame(tick);
    };
    setT(0);
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playKey, duration, freezeAt]);
  return t;
}

const clamp = (v: number) => Math.min(1, Math.max(0, v));
const easeInOut = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const easeOut = (x: number) => 1 - Math.pow(1 - x, 3);

/** 0→1 progress between a and b ms, eased. */
export const prog = (t: number, a: number, b: number, ease: 'inOut' | 'out' | 'linear' = 'inOut') => {
  const x = clamp((t - a) / (b - a));
  return ease === 'linear' ? x : ease === 'out' ? easeOut(x) : easeInOut(x);
};
export const lerp = (a: number, b: number, p: number) => a + (b - a) * p;
/** Text typed between a and b ms. */
export const typed = (text: string, t: number, a: number, b: number) => text.slice(0, Math.round(text.length * prog(t, a, b, 'linear')));
/** Fade-and-rise style for something that appears at ms a. */
export const appear = (t: number, a: number, d = 320): CSSProperties => {
  const p = prog(t, a, a + d, 'out');
  return { opacity: p, transform: `translateY(${(1 - p) * 6}px)` };
};

type CursorKey = [ms: number, x: number, y: number, press?: boolean];

/** A pointer that moves through keyframes; hidden outside its first and last key unless `hold`. */
export function StoryCursor({ t, keys, hold = false }: { t: number; keys: CursorKey[]; hold?: boolean }) {
  const first = keys[0][0];
  const last = keys[keys.length - 1][0];
  const atRest = !Number.isFinite(t);
  if (atRest && !hold) return null;
  const now = atRest ? last : t;
  if (now < first - 200 || (!hold && now > last + 250)) return null;
  let x = keys[0][1], y = keys[0][2], pressed = false;
  for (let i = 0; i < keys.length - 1; i++) {
    const [a, ax, ay] = keys[i];
    const [b, bx, by, press] = keys[i + 1];
    if (now >= a && now <= b) { const p = prog(now, a, b); x = lerp(ax, bx, p); y = lerp(ay, by, p); }
    if (now > b) { x = bx; y = by; }
    if (press && Math.abs(now - b) < 110) pressed = true;
  }
  const fadeIn = prog(now, first - 200, first, 'out');
  const fadeOut = hold ? 1 : 1 - prog(now, last, last + 250);
  return (
    <svg className="omvra-story-cursor" viewBox="0 0 16 20" aria-hidden="true"
      style={{ transform: `translate(${x}px, ${y}px) scale(${pressed ? 0.86 : 1})`, opacity: Math.min(fadeIn, fadeOut) }}>
      <path d="M2 1v15l4-4 3 7 2.5-1-2.9-6.8H14z" fill="#252a35" stroke="#fff" strokeWidth="1.2" strokeLinejoin="round" />
    </svg>
  );
}

/** A dot that travels along an SVG path between a and b ms (reverse for a reply). */
export function StoryPulse({ t, d, a, b, reverse = false }: { t: number; d: string; a: number; b: number; reverse?: boolean }) {
  if (!Number.isFinite(t) || t < a || t > b) return null;
  const p = prog(t, a, b);
  return <span className="omvra-story-pulse" style={{ offsetPath: `path('${d}')`, offsetDistance: `${(reverse ? 1 - p : p) * 100}%` }} />;
}

/** An orthogonal trace: grey at rest, accent once `onAt` has passed. */
export function StoryTrace({ t, d, onAt }: { t: number; d: string; onAt?: number }) {
  const on = onAt != null && t >= onAt;
  return <path d={d} className={on ? 'is-on' : ''} />;
}
