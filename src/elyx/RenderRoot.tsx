import type { ReactNode } from 'react';
// The app's styles, compiled by Tailwind, which Elyx doesn't run. `npm run build` makes this file and
// renames it when the styles change: dist/index.html has the new name to put here.
import builtStyles from '../../dist/assets/index-DVuSITpQ.css?raw';
import './app.css';

const textSizes = new Map(
  [...builtStyles.matchAll(/--omvra-text-([\w-]+):\s*([\d.]+rem\/[\d.]+rem)/g)].map(match => [match[1], match[2]]),
);
const fontWeights: Record<string, string> = { regular: '400', medium: '500', semibold: '600' };

/** The same styles, with what Elyx can't read yet written another way. */
const styles = builtStyles
  // `font` made of tokens: the weight and size are written out.
  .replace(
    /font:\s*var\(--omvra-font-weight-(\w+)\)\s*var\(--omvra-text-([\w-]+)\)\s*var\(--omvra-font-family(-mono)?\)/g,
    (declaration, weight: string, size: string, mono?: string) => {
      const [fontSize, lineHeight] = textSizes.get(size)?.split('/') ?? [];
      if (!fontSize || !fontWeights[weight]) return declaration;
      return `font-family:var(--omvra-font-family${mono ?? ''});font-weight:${fontWeights[weight]};font-size:${fontSize};line-height:${lineHeight}`;
    },
  )
  // The sheen over a fill, as two declarations.
  .replace(/background:\s*var\(--omvra-sheen\)\s*var\((--[\w-]+)\)/g, 'background-color:var($1);background-image:var(--omvra-sheen)')
  // Elyx draws round corners, not squircles, so they keep the size design-tokens.css gives round ones.
  .concat(':root{--omvra-corner-shape:round;--omvra-corner-scale:1;--omvra-corner-shape-tight:round;--omvra-corner-scale-tight:1}');

// A closed Select keeps its options in a DocumentFragment, which Elyx has no working version of, so
// they go in an element. app.css hides them.
globalThis.DocumentFragment = function OptionsHolder() {
  return document.createElement('div');
} as unknown as typeof DocumentFragment;

interface RenderRootProps {
  children: ReactNode;
  contexts: { appearance: 'light' | 'dark'; [axis: string]: string | undefined };
}

/** Wraps every component Elyx renders. The app never loads it. */
export function RenderRoot({ children, contexts }: RenderRootProps) {
  // The app's dark look is a class on the page: see followWindowAppearance in utils/appearance.ts.
  document.documentElement.classList.toggle('dark', contexts.appearance === 'dark');
  return (
    <>
      <style>{styles}</style>
      {children}
    </>
  );
}
