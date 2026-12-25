import { readFileSync } from 'node:fs';
import path from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import Markdown from 'react-markdown';
import type { Plugin } from 'vite';

const read = (file: string) => readFileSync(path.resolve(__dirname, file), 'utf8');
const markdown = (text: string) => renderToStaticMarkup(createElement(Markdown, null, text));
const day = new Intl.DateTimeFormat('en', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

/** Releases from CHANGELOG.md, newest first. The hand-written page covers everything older. */
function releases() {
  const [recent] = read('../CHANGELOG.md').split('The entries below describe');
  return recent.split(/^## /m).slice(1).flatMap(entry => {
    const [, version, date, body] = entry.match(/^(\d\S*) - (\d{4}-\d\d-\d\d)\n([\s\S]*)$/) ?? [];
    return version ? [{ version, date, body: body.trim() }] : [];
  });
}

function changelog() {
  return releases().map(({ version, date, body }) => {
    const title = `<h2>${version}</h2><time datetime="${date}">${day.format(new Date(date))}</time>`;
    if (!version.startsWith('0.')) {
      return `<section class="release" id="v${version}"><div class="release-name">${title}</div><div class="release-notes">${markdown(body)}</div></section>`;
    }
    // Small releases show one line. The full notes open on request.
    const [lead, ...rest] = body.split('\n\n');
    return `<section class="release release-small" id="v${version}"><div class="release-name">${title}</div><div class="release-notes">${markdown(lead)}<details><summary>All changes in ${version}</summary>${markdown(rest.join('\n\n'))}</details></div></section>`;
  }).join('\n');
}

/** Fills the shared header and footer into every page, and the releases into the changelog. */
export function sitePages(): Plugin {
  return {
    name: 'omvra-site-pages',
    transformIndexHtml: {
      order: 'pre',
      handler(html, { path: page }) {
        const current = page.match(/(changelog|roadmap)\//)?.[0];
        const shared = (file: string) => {
          const part = read(file).trim();
          return current ? part.replace(`href="%BASE_URL%${current}"`, '$& aria-current="page"') : part;
        };
        return html
          .replace('<!-- site header -->', () => shared('partials/header.html'))
          .replace('<!-- site footer -->', () => shared('partials/footer.html'))
          .replace('<!-- releases -->', () => changelog());
      },
    },
  };
}
