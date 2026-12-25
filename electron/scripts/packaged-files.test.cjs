const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { builtinModules } = require('node:module');
const { dependencies, build } = require('../../package.json');

const electronFolder = path.join(__dirname, '..');
/** These only run while building, and are not in the installed app. */
const BUILD_ONLY = /(\.test\.cjs|[\\/]scripts[\\/](build|generate)-[^\\/]*)$/;

test('the installed app contains exactly the libraries the main process loads', () => {
  const files = fs.readdirSync(electronFolder, { recursive: true })
    .filter(name => /\.c?js$/.test(name) && !BUILD_ONLY.test(path.sep + name));
  assert.ok(files.length > 50);
  const loaded = new Set();
  for (const file of files) {
    for (const [, name] of fs.readFileSync(path.join(electronFolder, file), 'utf8').matchAll(/(?:require|import)\(\s*['"]([^'"./][^'"]*)['"]\s*\)/g)) {
      const library = name.split('/').slice(0, name.startsWith('@') ? 2 : 1).join('/');
      if (library !== 'electron' && !name.startsWith('node:') && !builtinModules.includes(library)) loaded.add(library);
    }
  }
  // The interface is bundled into dist, so its libraries belong in devDependencies.
  assert.deepEqual(Object.keys(dependencies).sort(), [...loaded].sort());
});

test('the Windows installer has a name without spaces, because GitHub changes them and updates then fail', () => {
  assert.match(build.nsis.artifactName, /^[^\s]+$/);
});
