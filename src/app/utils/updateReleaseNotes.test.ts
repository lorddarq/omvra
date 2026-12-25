import test from 'node:test';
import assert from 'node:assert/strict';
import { parseReleaseNotes, pickHighlights, releasePageUrl } from './updateReleaseNotes.ts';

const texts = (source: string) => parseReleaseNotes(source).flatMap(section => section.notes.map(note => [note.lead, note.text].filter(Boolean).join(' ')));

const GITHUB_HTML = `<h2>New look and wording</h2>
<ul>
<li><strong>What's new</strong> shows a short tour of the main 2.0 features. Open it again from Settings.</li>
<li><strong>New app icon and logo.</strong></li>
</ul>
<h2>Two computers (Data folder, Beta)</h2>
<ul>
<li><strong>Clear status:</strong> it says &quot;Synced with iCloud&quot; &amp; more.</li>
</ul>
<p><strong>Update Omvra on every linked computer.</strong> One that still runs 1.1.0 can undo changes.</p>
<h2>Fixes</h2>
<ul>
<li>Keep new tasks visible. They now get the project you filtered by.</li>
<li>Shorten long names.</li>
</ul>`;

test('the HTML that GitHub sends keeps its sections and separate notes', () => {
  assert.deepEqual(parseReleaseNotes(GITHUB_HTML), [
    { title: 'New look and wording', notes: [
      { lead: "What's new", text: 'shows a short tour of the main 2.0 features. Open it again from Settings.' },
      { lead: 'New app icon and logo.', text: '' },
    ] },
    { title: 'Two computers (Data folder, Beta)', notes: [
      { lead: 'Clear status:', text: 'it says "Synced with iCloud" & more.' },
      { lead: 'Update Omvra on every linked computer.', text: 'One that still runs 1.1.0 can undo changes.' },
    ] },
    { title: 'Fixes', notes: [
      { lead: null, text: 'Keep new tasks visible. They now get the project you filtered by.' },
      { lead: null, text: 'Shorten long names.' },
    ] },
  ]);
});

test('Markdown gives the same result as its HTML', () => {
  assert.deepEqual(
    parseReleaseNotes('## Fixes\n\n- **Sync** is `fast` & [safe](https://example.com).\n- Second\n'),
    parseReleaseNotes('<h2>Fixes</h2>\n<ul>\n<li><strong>Sync</strong> is <code>fast</code> &amp; <a href="https://example.com">safe</a>.</li>\n<li>Second</li>\n</ul>'),
  );
});

test('highlights take one note from each section first, and only its first sentence', () => {
  assert.deepEqual(pickHighlights(parseReleaseNotes(GITHUB_HTML)), [
    { lead: "What's new", text: 'shows a short tour of the main 2.0 features.' },
    { lead: 'Clear status:', text: 'it says "Synced with iCloud" & more.' },
    { lead: null, text: 'Keep new tasks visible.' },
  ]);
  assert.deepEqual(pickHighlights(parseReleaseNotes('- One\n- Two\n- Three\n- Four')).map(note => note.text), ['One', 'Two', 'Three']);
  assert.deepEqual(pickHighlights([]), []);
  assert.deepEqual(pickHighlights(parseReleaseNotes(`<p>• <strong>Short</strong> list.</p>\n<p>• Second</p>\n${GITHUB_HTML}`)), [{ lead: 'Short', text: 'list.' }, { lead: null, text: 'Second' }], 'a list above the headings wins');
});

test('repeated notes, empty titles and version lines are left out', () => {
  assert.deepEqual(texts('# What\'s New\n\nChanges:\n1. Auto-update\n1. Auto-update\nVersion 0.3.33\n    - Improved interface'), ['Auto-update', 'Improved interface']);
  assert.equal(parseReleaseNotes('# What\'s New\n- One')[0].title, null);
});

test('wrapped lines stay in one note, with or without a list', () => {
  assert.deepEqual(texts('This release improves updates\nacross packaged builds.'), ['This release improves updates across packaged builds.']);
  assert.deepEqual(texts('- Fixed update dialog\nvisibility.\n- Added parsing.'), ['Fixed update dialog visibility.', 'Added parsing.']);
  assert.deepEqual(texts('- <p>Public preview. Limited availability.\n</p>\n- <p>Goal templates. v0.33.5</p>'), ['Public preview. Limited availability.', 'Goal templates. v0.33.5']);
});

test('no notes give nothing to show', () => {
  for (const source of [null, undefined, '', '  \n']) assert.deepEqual(parseReleaseNotes(source), []);
});

test('the link opens the page of that release', () => {
  assert.equal(releasePageUrl('2.0.0'), 'https://github.com/lorddarq/omvra/releases/tag/v2.0.0');
});
