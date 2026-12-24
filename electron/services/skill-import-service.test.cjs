const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { importSkillFiles, inspectSkillFiles, readSaveFolder } = require('./skill-import-service.cjs');
const { listSkillCatalog } = require('./skill-service.cjs');

function setup(t) {
  const home = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'omvra-skill-import-')));
  t.after(() => fs.rmSync(home, { recursive: true, force: true }));
  const write = (file, text = '# Skill\nDo the thing.') => {
    const target = path.join(home, file);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, text);
    return target;
  };
  const root = path.join(home, 'Documents', 'skills');
  fs.mkdirSync(root, { recursive: true });
  const options = {
    skillsRoot: path.join(home, 'bundled'),
    userDataPath: path.join(home, 'data'),
    documentsPath: path.join(home, 'Documents'),
    homePath: home,
    skillRoots: [{ root, enabled: true, trustStatus: 'trusted', sourceLabel: 'user-installed' }],
  };
  return { home, root, options, write };
}
const read = (...parts) => fs.readFileSync(path.join(...parts), 'utf8');

test('a Markdown file and a skill folder are copied as skills', async t => {
  const { home, root, options, write } = setup(t);
  const file = write('drop/Release Checklist.md', '---\ndescription: Checks a release. Then more.\n---\nSteps');
  write('drop/audit/SKILL.md', 'Audit');
  write('drop/audit/scripts/run.sh', 'echo hi');
  write('drop/audit/.git/config', 'x');
  const folder = path.join(home, 'drop/audit');
  assert.deepEqual(inspectSkillFiles([file, folder], options).map(item => [item.name, item.status, item.from]), [
    ['release-checklist', 'new', 'Release Checklist.md'], ['audit', 'new', 'audit/SKILL.md'],
  ]);
  const result = await importSkillFiles([{ path: file }, { path: folder }], options);
  assert.deepEqual(result, { ok: true, root, saved: ['release-checklist', 'audit'] });
  assert.equal(read(root, 'audit/scripts/run.sh'), 'echo hi');
  assert.deepEqual(fs.readdirSync(root).sort(), ['audit', 'release-checklist']);
  assert.equal(fs.existsSync(path.join(root, 'audit/.git')), false);
  assert.equal(listSkillCatalog(options).find(item => item.skillId === 'release-checklist').summary, 'Checks a release');
});

test('a folder that holds skill folders gives one skill for each', t => {
  const { home, options, write } = setup(t);
  write('drop/one/SKILL.md'); write('drop/two/SKILL.md'); write('drop/readme.txt');
  assert.deepEqual(inspectSkillFiles([path.join(home, 'drop')], options).map(item => item.name), ['one', 'two']);
});

test('a lone SKILL.md takes its name from inside, or from its folder', t => {
  const { options, write } = setup(t);
  const named = write('x/SKILL.md', '---\nname: "Pretty Name"\n---\nBody');
  const plain = write('from-folder/SKILL.md');
  assert.deepEqual(inspectSkillFiles([named, plain], options).map(item => item.name), ['pretty-name', 'from-folder']);
});

test('files that are not usable skills are refused with a reason', t => {
  const { home, options, write } = setup(t);
  const cases = [
    [write('a.pdf'), /Not a skill/],
    [write('empty.md', '  \n'), /empty/],
    [write('binary.md', Buffer.from([0xff, 0xfe, 0x00, 0x41])), /not plain text/],
    [write('nul.md', 'a\0b'), /not plain text/],
    [write('big.md', 'x'.repeat(1024 * 1024 + 1)), /larger than 1 MB/],
    [write('con.md'), /Windows/],
    [write('???.md'), /letters/],
    [path.join(home, 'missing.md'), /find or read/],
    [path.dirname(write('plain/notes.txt')), /Not a skill/],
  ];
  for (const [file, message] of cases) {
    const [item] = inspectSkillFiles([file], options);
    assert.equal(item.status, 'refused', file);
    assert.match(item.message, message);
  }
});

test('links that lead outside a folder, folder links and dropped links are refused', { skip: process.platform === 'win32' }, t => {
  const { home, options, write } = setup(t);
  const secret = write('secret.txt', 'private');
  write('leaky/SKILL.md'); fs.symlinkSync(secret, path.join(home, 'leaky/notes.txt'));
  write('looped/SKILL.md'); fs.symlinkSync(path.join(home, 'looped'), path.join(home, 'looped/again'));
  write('real/SKILL.md'); fs.symlinkSync(path.join(home, 'real'), path.join(home, 'linked'));
  const items = inspectSkillFiles(['leaky', 'looped', 'linked'].map(name => path.join(home, name)), options);
  assert.deepEqual(items.map(item => item.status), ['refused', 'refused', 'refused']);
  assert.match(items[0].message, /outside the folder/);
  assert.match(items[2].message, /link/);
});

test('folders with too many files are refused', t => {
  const { home, options, write } = setup(t);
  write('many/SKILL.md');
  for (let index = 0; index < 500; index += 1) write(`many/${index}.txt`, 'x');
  assert.match(inspectSkillFiles([path.join(home, 'many')], options)[0].message, /more than 500/);
});

test('the same name twice in one drop is refused the second time', t => {
  const { options, write } = setup(t);
  assert.deepEqual(inspectSkillFiles([write('a/tone.md'), write('b/tone.md')], options).map(item => item.status), ['new', 'refused']);
});

test('a saved skill is kept unless it is replaced, and the old one is discarded', async t => {
  const { root, options, write } = setup(t);
  write('Documents/skills/tone.md', 'Old');
  const file = write('drop/tone.md', 'New');
  assert.equal(inspectSkillFiles([file], options)[0].status, 'saved');
  assert.deepEqual((await importSkillFiles([{ path: file }], options)).saved, []);
  assert.equal(read(root, 'tone.md'), 'Old');

  const discarded = [];
  const result = await importSkillFiles([{ path: file, replace: true }], { ...options, discard: async old => { discarded.push(fs.readFileSync(old, 'utf8')); } });
  assert.deepEqual(result.saved, ['tone']);
  assert.deepEqual(discarded, ['Old']);
  assert.equal(read(root, 'tone/SKILL.md'), 'New');
  assert.deepEqual(fs.readdirSync(root), ['tone']);
});

test('a skill from the skills folder itself cannot replace itself', t => {
  const { options, write } = setup(t);
  const file = write('Documents/skills/tone/SKILL.md');
  const [item] = inspectSkillFiles([path.dirname(file)], options);
  assert.deepEqual([item.status, item.canReplace], ['saved', false]);
});

test('a folder that holds the skills folder is refused', t => {
  const { home, options, write } = setup(t);
  write('Documents/SKILL.md');
  assert.match(inspectSkillFiles([path.join(home, 'Documents')], options)[0].message, /holds your skills folder/);
});

test('an unrelated folder with the same name is never overwritten', t => {
  const { root, options, write } = setup(t);
  write('Documents/skills/tone/photo.txt', 'mine');
  assert.match(inspectSkillFiles([write('drop/tone.md')], options)[0].message, /without a skill/);
  assert.equal(read(root, 'tone/photo.txt'), 'mine');
});

test('one bad file means nothing is saved', async t => {
  const { root, options, write } = setup(t);
  const result = await importSkillFiles([{ path: write('drop/good.md') }, { path: write('drop/bad.pdf') }], options);
  assert.equal(result.ok, false);
  assert.match(result.message, /bad\.pdf.*Nothing was saved/);
  assert.deepEqual(fs.readdirSync(root), []);
});

test('a failure halfway puts every earlier skill back', async t => {
  const { root, options, write } = setup(t);
  write('Documents/skills/one/SKILL.md', 'Old one');
  write('Documents/skills/two/SKILL.md', 'Old two');
  const items = [write('drop/one.md', 'New'), write('drop/two.md', 'New')].map(file => ({ path: file, replace: true }));
  const rename = fs.renameSync;
  t.mock.method(fs, 'renameSync', (from, to) => {
    if (to === path.join(root, 'two') && from.includes(`${path.sep}new${path.sep}`)) throw Object.assign(new Error('no'), { code: 'EIO' });
    rename(from, to);
  });
  const result = await importSkillFiles(items, options);
  assert.equal(result.ok, false);
  assert.match(result.message, /Nothing was saved/);
  assert.deepEqual([read(root, 'one/SKILL.md'), read(root, 'two/SKILL.md')], ['Old one', 'Old two']);
  assert.deepEqual(fs.readdirSync(root).sort(), ['one', 'two']);
});

test('the save folder is the first one that is on, or Documents/skills', async t => {
  const { home, root, options, write } = setup(t);
  assert.deepEqual(readSaveFolder(options), { root, label: 'Documents/skills', isNew: false, problem: null });
  const [first] = options.skillRoots;
  assert.match(readSaveFolder({ ...options, skillRoots: [{ ...first, enabled: false }] }).problem, /turned off/);
  assert.match(readSaveFolder({ ...options, skillRoots: [{ ...first, trustStatus: 'untrusted' }] }).problem, /not trusted/);
  assert.match(readSaveFolder({ ...options, skillRoots: [{ ...first, root: path.join(home, 'gone') }] }).problem, /not found/);

  fs.rmSync(root, { recursive: true });
  const fresh = { ...options, skillRoots: [] };
  assert.equal(readSaveFolder(fresh).isNew, true);
  assert.deepEqual((await importSkillFiles([{ path: write('drop/tone.md') }], fresh)).saved, ['tone']);
  assert.equal(fs.existsSync(path.join(root, 'tone/SKILL.md')), true);
});

test('a folder with its own skill list cannot be added to', t => {
  const { options, write } = setup(t);
  write('Documents/skills/manifest.json', '{"skills":[]}');
  assert.match(inspectSkillFiles([write('drop/tone.md')], options)[0].message, /its own list/);
});
