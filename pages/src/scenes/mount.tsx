// Puts live app components on the landing page. Each picture gets a shadow root, so the app's
// stylesheet and the page's stylesheet never touch each other.
import { createRoot, type Root } from 'react-dom/client';
import geist from '../../../public/fonts/Geist-Variable.woff2?url';
import geistMono from '../../../public/fonts/GeistMono-Variable.woff2?url';
import css from './scenes.css?inline';
import type { SceneSpec } from './parts';

const SCENES: Record<string, () => Promise<SceneSpec>> = {
  flow: () => import('./HeroScenes').then(module => module.flow),
  session: () => import('./HeroScenes').then(module => module.session),
  board: () => import('./HeroScenes').then(module => module.board),
  review: () => import('./TaskScenes').then(module => module.review),
  chat: () => import('./TaskScenes').then(module => module.chat),
  notifications: () => import('./NotificationsScene').then(module => module.notifications),
  limits: () => import('./LimitsScene').then(module => module.limits),
  agents: () => import('./ViewScenes').then(module => module.agents),
  calendar: () => import('./ViewScenes').then(module => module.calendar),
  report: () => import('./ViewScenes').then(module => module.report),
  computers: () => import('./ViewScenes').then(module => module.computers),
  role: () => import('./AgentTiles').then(module => module.role),
  brief: () => import('./AgentTiles').then(module => module.brief),
  progress: () => import('./AgentTiles').then(module => module.progress),
  resume: () => import('./AgentTiles').then(module => module.resume),
  wait: () => import('./AgentTiles').then(module => module.wait),
};

let sheet: CSSStyleSheet | undefined;
function appStyles() {
  if (sheet) return sheet;
  // The page's own Geist holds only the letters its text needs, so the app's full fonts get their own names.
  document.fonts.add(new FontFace('Omvra Geist', `url(${geist})`, { weight: '100 900', display: 'swap' }));
  document.fonts.add(new FontFace('Omvra Geist Mono', `url(${geistMono})`, { weight: '100 900', display: 'swap' }));
  // Browsers read @property only from the document, not from a shadow root.
  const properties = css.match(/@property\s+--[\w-]+\s*\{[^}]*\}/g) ?? [];
  document.head.append(Object.assign(document.createElement('style'), { textContent: properties.join('') }));
  sheet = new CSSStyleSheet();
  sheet.replaceSync(css.replace(/@font-face\s*\{[^}]*\}/g, '').replace(/:root/g, ':host'));
  return sheet;
}

interface Mounted { root: Root; spec: SceneSpec; frame: HTMLElement; playKey: number }
const mounted = new WeakMap<HTMLElement, Promise<Mounted>>();

const isNarrow = (host: HTMLElement) => matchMedia(`(max-width: ${host.dataset.narrow ?? 560}px)`).matches;

function draw(host: HTMLElement, { root, spec, frame, playKey }: Mounted) {
  const narrow = isNarrow(host);
  const [width, height] = narrow ? spec.narrow : spec.wide;
  const scale = Math.min(host.clientWidth / width, spec.maxScale ?? 1.5);
  Object.assign(frame.style, { width: `${width}px`, height: `${height}px`, transform: `scale(${scale})`, left: `${(host.clientWidth - width * scale) / 2}px` });
  host.style.height = `${height * scale}px`;
  const Scene = spec.Scene;
  // Until it is played for the first time, the picture stays on its finished frame.
  root.render(<Scene playKey={playKey} freezeAt={playKey ? null : Number.POSITIVE_INFINITY} narrow={narrow} variant={host.dataset.variant ?? ''} />);
}

export function mountScene(host: HTMLElement): Promise<Mounted> {
  let scene = mounted.get(host);
  if (!scene) {
    scene = SCENES[host.dataset.scene!]().then(spec => {
      const shadow = host.attachShadow({ mode: 'open' });
      shadow.adoptedStyleSheets = [appStyles()];
      const frame = document.createElement('div');
      frame.className = 'omvra-light-surface omvra-site-frame';
      frame.setAttribute('aria-hidden', 'true');
      frame.inert = true;
      shadow.append(frame);
      const entry = { root: createRoot(frame), spec, frame, playKey: 0 };
      if (host.clientWidth) draw(host, entry);
      let width = host.clientWidth;
      new ResizeObserver(() => {
        if (host.clientWidth === width) return;
        width = host.clientWidth;
        // Drawing sets the height, so it waits for the next frame.
        if (width) requestAnimationFrame(() => draw(host, entry));
      }).observe(host);
      host.dataset.ready = '';
      return entry;
    });
    mounted.set(host, scene);
  }
  return scene;
}

/** Draws the picture again, for example after its variant changed. */
export async function updateScene(host: HTMLElement, play = true) {
  const entry = await mountScene(host);
  if (play) entry.playKey += 1;
  if (host.clientWidth) draw(host, entry);
}
