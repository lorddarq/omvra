const fs = require('fs');
const path = require('path');
const { MAX_INSTRUCTION_SKILL_BYTES, MANIFEST_NAME, STAGING_PREFIX, IGNORED_FOLDERS, configuredSkillRoots, discoverUserSkills, listAvailableSkills, normalizeSkillId } = require('./skill-service.cjs');

const MAX_DROPPED = 50;
const MAX_SKILL_BYTES = 1024 * 1024;
const MAX_FOLDER_BYTES = 20 * 1024 * 1024;
const MAX_FOLDER_FILES = 500;
const MAX_NAME_LENGTH = 80;
// Windows cannot make files with these names.
const RESERVED_NAME = /^(con|prn|aux|nul|com\d|lpt\d)$/;
const NOT_A_SKILL = 'Not a skill. Use a Markdown file, or a folder with a SKILL.md file.';

class SkillFileError extends Error {}
const refuse = message => { throw new SkillFileError(message); };
const isInside = (file, folder) => file === folder || file.startsWith(folder.endsWith(path.sep) ? folder : `${folder}${path.sep}`);
const isMarkdown = name => /\.(md|markdown)$/i.test(name);
const isSkillFile = name => name.toLowerCase() === 'skill.md';

/** Where dropped skills go: the first folder from Settings that is on, or Documents/skills. */
function readSaveFolder({ skillRoots, documentsPath, homePath = '' }) {
  const all = configuredSkillRoots({ skillRoots, includeDisabled: true });
  const chosen = all.find(item => item.enabled !== false);
  const root = chosen?.root ?? path.join(documentsPath, 'skills');
  const home = path.resolve(homePath || path.sep);
  const label = homePath && isInside(root, home) ? path.relative(home, root).split(path.sep).join('/') : root;
  let problem = null;
  if (!chosen && all.some(item => item.root === root)) problem = `${label} is turned off in Settings → Workflows. Turn it on, or add another folder, to save files.`;
  else if (chosen?.trustStatus && chosen.trustStatus !== 'trusted') problem = `${label} is not trusted, so skills saved there would not be used. Put another folder first in Settings → Workflows.`;
  else if (fs.existsSync(path.join(root, MANIFEST_NAME))) problem = `${label} has its own list of skills, so Omvra can’t add to it. Put another folder first in Settings → Workflows.`;
  else if (chosen && !fs.existsSync(root)) problem = `${label} was not found. Check the folder in Settings → Workflows.`;
  return { root, label, isNew: !chosen, problem };
}

function readText(file, size) {
  if (size > MAX_SKILL_BYTES) refuse('The skill file is larger than 1 MB.');
  const bytes = fs.readFileSync(file);
  let text;
  try { text = new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { refuse('This file is not plain text.'); }
  if (text.includes('\0')) refuse('This file is not plain text.');
  if (!text.trim()) refuse('The skill file is empty.');
  return text;
}

function readFolder(folder) {
  const realFolder = fs.realpathSync(folder);
  const files = [];
  let bytes = 0;
  const walk = (directory, prefix) => {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      if (IGNORED_FOLDERS.has(entry.name) || entry.name === '.DS_Store') continue;
      const source = path.join(directory, entry.name);
      const relative = path.join(prefix, entry.name);
      if (entry.isDirectory()) { walk(source, relative); continue; }
      let file = source;
      if (entry.isSymbolicLink()) {
        try { file = fs.realpathSync(source); } catch { refuse(`“${relative}” is a link that leads nowhere.`); }
        if (!isInside(file, realFolder)) refuse(`“${relative}” is a link to something outside the folder.`);
      }
      const stats = fs.statSync(file);
      if (!stats.isFile()) refuse(`“${relative}” can’t be copied. Use only files and folders.`);
      bytes += stats.size;
      files.push({ source: file, target: !prefix && isSkillFile(entry.name) ? 'SKILL.md' : relative, size: stats.size });
      if (files.length > MAX_FOLDER_FILES) refuse(`The folder has more than ${MAX_FOLDER_FILES} files.`);
      if (bytes > MAX_FOLDER_BYTES) refuse('The folder is larger than 20 MB.');
    }
  };
  walk(folder, '');
  return files;
}

const hasSkillFile = folder => fs.readdirSync(folder, { withFileTypes: true }).some(entry => !entry.isDirectory() && isSkillFile(entry.name));

/** A folder that only holds skill folders stands for each of them. */
function expand(file) {
  try {
    if (!fs.lstatSync(file).isDirectory() || hasSkillFile(file)) return [file];
    const inner = fs.readdirSync(file, { withFileTypes: true })
      .filter(entry => entry.isDirectory() && !IGNORED_FOLDERS.has(entry.name) && hasSkillFile(path.join(file, entry.name)))
      .map(entry => path.join(file, entry.name));
    return inner.length > 0 ? inner : [file];
  } catch {
    return [file];
  }
}

function readSkill(file) {
  let stats;
  try { stats = fs.lstatSync(file); } catch { refuse('Omvra can’t find or read this file.'); }
  if (stats.isSymbolicLink()) refuse('This is a link. Add the original file or folder.');
  const name = path.basename(file);
  let skillName = name;
  let files;
  if (stats.isDirectory()) {
    if (!hasSkillFile(file)) refuse(NOT_A_SKILL);
    files = readFolder(file);
    const main = files.find(item => item.target === 'SKILL.md');
    readText(main.source, main.size);
  } else {
    if (!stats.isFile() || !isMarkdown(name)) refuse(NOT_A_SKILL);
    const text = readText(file, stats.size);
    files = [{ source: file, target: 'SKILL.md', size: stats.size }];
    // A lone SKILL.md says nothing with its own name.
    skillName = isSkillFile(name) ? /^name:[ \t]*["']?(.+?)["']?[ \t]*$/m.exec(/^---\r?\n([\s\S]*?)\r?\n---/.exec(text)?.[1] ?? '')?.[1] ?? path.basename(path.dirname(file)) : name.replace(/\.markdown$/i, '');
  }
  const skillId = normalizeSkillId(skillName);
  if (!skillId) refuse('The name needs letters A to Z or numbers. Rename it and try again.');
  if (skillId.length > MAX_NAME_LENGTH) refuse(`The name is longer than ${MAX_NAME_LENGTH} characters. Shorten it and try again.`);
  if (RESERVED_NAME.test(skillId)) refuse('This name can’t be used on Windows. Rename it and try again.');
  return { skillId, files, from: stats.isDirectory() ? `${name}/SKILL.md` : name };
}

function findSaved(root, skillId) {
  const skill = discoverUserSkills({ root }).find(item => item.skillId === skillId);
  if (!skill) return null;
  const file = path.join(root, skill.entrypoint);
  // A SKILL.md at the top of the skills folder is one file, never the whole folder.
  return isSkillFile(path.basename(file)) && path.dirname(file) !== root ? path.dirname(file) : file;
}

/** Looks at files without changing anything. One result for each skill or unusable file. */
function inspect(paths, options) {
  const folder = readSaveFolder(options);
  const available = listAvailableSkills(options);
  const seen = new Set();
  const unique = [...new Set(paths.filter(file => path.isAbsolute(file)).map(file => path.resolve(file)))].flatMap(expand);
  return [...new Set(unique)].slice(0, MAX_DROPPED).map(file => {
    const name = path.basename(file);
    try {
      if (folder.problem) refuse(folder.problem);
      const skill = readSkill(file);
      if (seen.has(skill.skillId)) refuse(`Another file here is also called ${skill.skillId}.`);
      const realRoot = fs.existsSync(folder.root) ? fs.realpathSync(folder.root) : folder.root;
      const realFile = fs.realpathSync(file);
      if (realRoot !== realFile && isInside(realRoot, realFile)) refuse('This folder holds your skills folder. Add the skills inside it.');
      seen.add(skill.skillId);
      const saved = fs.existsSync(folder.root) ? findSaved(folder.root, skill.skillId) : null;
      const target = path.join(saved ? path.dirname(saved) : folder.root, skill.skillId);
      if (target !== saved && fs.existsSync(target)) refuse(`${folder.label} already has a folder called ${skill.skillId} without a skill in it.`);
      const isOwn = isInside(realFile, realRoot);
      return {
        path: file, name: skill.skillId, from: skill.from, status: saved ? 'saved' : 'new', canReplace: Boolean(saved) && !isOwn,
        // Longer skills are saved, but only their name reaches the agent.
        isLong: skill.files.find(item => item.target === 'SKILL.md').size > MAX_INSTRUCTION_SKILL_BYTES,
        // A skill in the person's folder comes before Omvra's own with the same name.
        overrides: !saved && available.some(item => item.skillId === skill.skillId), saved, target, files: skill.files,
      };
    } catch (error) {
      return { path: file, name, status: 'refused', message: error instanceof SkillFileError ? error.message : 'Omvra can’t read this file or folder.' };
    }
  });
}

function inspectSkillFiles(paths, options) {
  if (paths.length > MAX_DROPPED) return [{ path: '', name: `${paths.length} files`, status: 'refused', message: `Add up to ${MAX_DROPPED} at a time.` }];
  return inspect(paths, options).map(({ saved: _saved, target: _target, files: _files, ...item }) => item);
}

/**
 * Copies the files into the skills folder. Everything is copied to a waiting folder first and then
 * moved into place, so a problem halfway leaves the skills folder as it was.
 */
async function importSkillFiles(items, { discard, ...options }) {
  const folder = readSaveFolder(options);
  const replace = new Set(items.filter(item => item.replace).map(item => path.resolve(item.path)));
  // Checked again: the files can have changed since they were shown.
  const skills = inspect(items.map(item => item.path), options);
  const refused = skills.find(item => item.status === 'refused');
  if (refused) return { ok: false, message: `${refused.name}: ${refused.message} Nothing was saved.` };
  const work = skills.filter(item => item.status === 'new' || (item.canReplace && replace.has(item.path)));
  if (work.length === 0) return { ok: true, root: folder.root, saved: [] };

  let staging;
  const done = [];
  try {
    fs.mkdirSync(folder.root, { recursive: true });
    staging = fs.mkdtempSync(path.join(folder.root, STAGING_PREFIX));
    for (const skill of work) {
      for (const file of skill.files) {
        const target = path.join(staging, 'new', skill.name, file.target);
        fs.mkdirSync(path.dirname(target), { recursive: true });
        fs.copyFileSync(file.source, target, fs.constants.COPYFILE_EXCL);
      }
    }
    fs.mkdirSync(path.join(staging, 'old'));
    for (const skill of work) {
      const old = skill.saved && path.join(staging, 'old', path.basename(skill.saved));
      const step = { skill, old, isPlaced: false };
      if (old) fs.renameSync(skill.saved, old);
      done.push(step);
      fs.renameSync(path.join(staging, 'new', skill.name), skill.target);
      step.isPlaced = true;
    }
  } catch (error) {
    try {
      for (const { skill, old, isPlaced } of done.reverse()) {
        if (isPlaced) fs.rmSync(skill.target, { recursive: true, force: true });
        if (old) fs.renameSync(old, skill.saved);
      }
      if (staging) fs.rmSync(staging, { recursive: true, force: true });
    } catch {
      return { ok: false, message: `The files could not be saved, and Omvra could not put everything back. Look in ${staging} for your earlier skills.` };
    }
    return { ok: false, message: `${error.code === 'ENOSPC' ? 'The disk is full.' : `Omvra can’t save to ${folder.label}.`} Nothing was saved.` };
  }

  // The skills are saved by now, so clearing up never turns this into a failure.
  for (const { old } of done) if (old) await Promise.resolve(discard?.(old)).catch(() => {});
  try { fs.rmSync(staging, { recursive: true, force: true }); } catch { /* It is skipped when skills are read. */ }
  return { ok: true, root: folder.root, saved: work.map(skill => skill.name) };
}

module.exports = { importSkillFiles, inspectSkillFiles, MAX_DROPPED, readSaveFolder };
