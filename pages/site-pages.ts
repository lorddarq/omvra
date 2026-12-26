import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { crc32 } from 'node:zlib';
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

const SKILLS = path.resolve(__dirname, '../src/skills/omvra');
// This one is for developing Omvra itself, so it is not offered.
const INTERNAL_SKILLS = ['omvra-goals-loops'];

/** An uncompressed zip with a fixed date, so the same files always give the same download. */
function zip(files: { name: string; data: Buffer }[]) {
  const DATE = 0x5c21; // 1 January 2026
  const bodies: Buffer[] = [];
  const index: Buffer[] = [];
  let offset = 0;
  for (const { name: text, data } of files) {
    const name = Buffer.from(text);
    // The fields that both headers of a file share, from "version needed" to "extra length".
    const shared = Buffer.alloc(26);
    shared.writeUInt16LE(20, 0);
    shared.writeUInt16LE(0x0800, 2); // Names are UTF-8.
    shared.writeUInt16LE(DATE, 8);
    shared.writeUInt32LE(crc32(data), 10);
    shared.writeUInt32LE(data.length, 14);
    shared.writeUInt32LE(data.length, 18);
    shared.writeUInt16LE(name.length, 22);
    const place = Buffer.alloc(14);
    place.writeUInt32LE(offset, 10);
    const body = Buffer.concat([Buffer.from('PK\x03\x04'), shared, name, data]);
    bodies.push(body);
    index.push(Buffer.concat([Buffer.from('PK\x01\x02\x14\x00'), shared, place, name]));
    offset += body.length;
  }
  const directory = Buffer.concat(index);
  const end = Buffer.alloc(22);
  end.write('PK\x05\x06');
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...bodies, directory, end]);
}

/** One zip for each skill, and one with all of them. */
function skillZips() {
  const skills = readdirSync(SKILLS, { withFileTypes: true })
    .filter(entry => entry.isDirectory() && !INTERNAL_SKILLS.includes(entry.name))
    .map(entry => entry.name).sort();
  const filesOf = (skill: string) => readdirSync(path.join(SKILLS, skill), { recursive: true, withFileTypes: true })
    .filter(entry => entry.isFile() && !entry.name.startsWith('.'))
    .map(entry => path.join(entry.parentPath, entry.name)).sort()
    .map(file => ({ name: path.relative(SKILLS, file).split(path.sep).join('/'), data: readFileSync(file) }));
  return new Map<string, Buffer>([
    ...skills.map(skill => [`downloads/skills/${skill}.zip`, zip(filesOf(skill))] as const),
    ['downloads/skills/omvra-skills.zip', zip(skills.flatMap(filesOf))] as const,
  ]);
}

/** Offers the skills that ship with the app as downloads, made from the same files. */
export function skillDownloads(): Plugin {
  return {
    name: 'omvra-skill-downloads',
    generateBundle() {
      for (const [fileName, source] of skillZips()) this.emitFile({ type: 'asset', fileName, source });
    },
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        const file = request.url?.split('?')[0].replace(server.config.base, '');
        const source = file?.startsWith('downloads/skills/') && skillZips().get(file);
        if (!source) return next();
        response.setHeader('Content-Type', 'application/zip');
        response.end(source);
      });
    },
  };
}
