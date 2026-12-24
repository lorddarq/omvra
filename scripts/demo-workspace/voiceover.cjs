// Turns the voiceover lines in videoscripts/ into one text file per line, ready for a voice tool.
// It sends nothing anywhere.
//
// Lines that wait for unfinished work are left out, as each script's Recording status says.
//
//   node scripts/demo-workspace/voiceover.cjs [output folder] [--all]
const fs = require('node:fs');
const path = require('node:path');

const args = process.argv.slice(2);
const scripts = path.resolve(__dirname, '../../videoscripts');
const out = path.resolve(args.find(item => !item.startsWith('--')) || path.join(scripts, 'voiceover'));
const MANIFEST = 'voiceover.json';

const clips = fs.readdirSync(scripts).filter(name => name.endsWith('.md') && name !== 'README.md').sort();
const lines = [], held = [];
for (const name of clips) {
  const clip = name.slice(0, -3);
  const source = fs.readFileSync(path.join(scripts, name), 'utf8');
  const status = source.match(/^\*\*Recording status:\*\* (.+)$/m)?.[1];
  if (!status) throw new Error(`${name} has no Recording status.`);
  const heldShot = status.match(/except shot (\d+)/)?.[1];
  const shots = source.split(/^### (?=\d+\. )/m).slice(1);
  if (shots.length === 0) throw new Error(`${name} has no numbered shots.`);
  for (const shot of shots) {
    const [, number, heading] = shot.match(/^(\d+)\. (.+)/);
    const text = shot.match(/^\*\*Voiceover\/caption:\*\* “(.+)”\s*$/m)?.[1];
    if (!text) throw new Error(`${name}, shot ${number} has no voiceover line.`);
    if (/[*`[\]_]/.test(text)) throw new Error(`${name}, shot ${number} has formatting that a voice would read aloud: ${text}`);
    const id = `${clip}-${number.padStart(2, '0')}`;
    const waits = status.startsWith('Wait') || number === heldShot;
    if (waits) held.push(id);
    if (waits && !args.includes('--all')) continue;
    lines.push({ id, clip, shot: Number(number), heading: heading.trim(), waits, text, characters: text.length, textFile: `${clip}/${id}.txt`, audioFile: `${clip}/${id}.mp3` });
  }
}

// Removes only text files that an earlier run listed, so recorded audio stays.
const manifest = path.join(out, MANIFEST);
const previous = fs.existsSync(manifest) ? JSON.parse(fs.readFileSync(manifest, 'utf8')).lines : [];
const changed = lines.filter(line => previous.some(item => item.id === line.id && item.text !== line.text));
for (const line of previous) fs.rmSync(path.join(out, line.textFile), { force: true });
for (const line of lines) { const file = path.join(out, line.textFile); fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, `${line.text}\n`); }
fs.writeFileSync(manifest, `${JSON.stringify({ lines }, null, 2)}\n`);
console.log(`${lines.length} lines from ${new Set(lines.map(line => line.clip)).size} scripts, ${lines.reduce((sum, line) => sum + line.characters, 0)} characters. Saved in ${out}`);
if (held.length) console.log(`${held.length} lines wait for unfinished work and were ${args.includes('--all') ? 'included' : 'left out'}.`);
if (changed.length) console.log(`Changed since last time, so make these voices again:\n${changed.map(line => `  ${line.id}`).join('\n')}`);
