// Compares two capture-app.cjs folders: controls that disappeared or appeared, and low-contrast text.
//   node scripts/design-language/compare-captures.cjs <before folder> <after folder>
// Ends with an error when a control is missing from the second capture.
const fs = require('node:fs');
const path = require('node:path');

const [before, after] = process.argv.slice(2, 4).map(folder => JSON.parse(fs.readFileSync(path.join(folder, 'report.json'), 'utf8')));
const total = report => Object.values(report).reduce((sum, screen) => sum + (screen.low?.length || 0), 0);
let lost = 0;
for (const [name, old] of Object.entries(before)) {
  if (!old.controls) continue;
  const now = after[name];
  if (!now) { console.log(`${name}: not captured`); lost += 1; continue; }
  const gone = old.controls.filter(control => !now.controls.includes(control));
  const added = now.controls.filter(control => !old.controls.includes(control));
  lost += gone.length;
  if (gone.length || added.length) console.log(`${name}: gone ${JSON.stringify(gone)}, new ${JSON.stringify(added)}`);
  if (now.overflow && !old.overflow) console.log(`${name}: now scrolls sideways`);
}
const groups = new Map();
for (const screen of Object.values(after)) for (const item of screen.low || []) {
  const key = `${item.level} ${item.color} ${item.disabled ? 'disabled ' : ''}${item.className.slice(0, 60)}`;
  const group = groups.get(key) || { count: 0, text: item.text };
  group.count += 1;
  groups.set(key, group);
}
console.log(`Low-contrast text: ${total(before)} before, ${total(after)} after`);
for (const [key, group] of [...groups].sort((a, b) => b[1].count - a[1].count)) console.log(`  ${group.count} x ${key} "${group.text}"`);
process.exitCode = lost ? 1 : 0;
