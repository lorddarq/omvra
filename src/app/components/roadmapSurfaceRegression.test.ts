import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { EMPTY_STATES } from './emptyStates.ts';

const componentsDirectory = dirname(fileURLToPath(import.meta.url));
const readComponent = (name: string) => readFileSync(resolve(componentsDirectory, name), 'utf8');

test('[Roadmap] an empty roadmap explains the cause and offers the matching next action', () => {
  const source = readComponent('views/RoadmapView.tsx');
  assert.match(source, /milestones\.length === 0 \? \(\s*<div[^>]*><EmptyStateCard \{\.\.\.EMPTY_STATES\.milestones\} onAction=\{onAddMilestone\} \/>/, 'A workspace with zero milestones must offer to create one');
  assert.match(source, /filteredMilestones\.length === 0 \? \(\s*<div[^>]*><EmptyStateCard \{\.\.\.EMPTY_STATES\.milestonesFiltered\} onAction=\{resetFilters\} \/>/, 'When filters hide every milestone, the action must reset them');
  assert.equal(EMPTY_STATES.milestones.actionLabel, 'Create milestone');
  assert.match(EMPTY_STATES.milestonesFiltered.description, /filters/, 'The message must name filtering as the cause');
});

test('[Roadmap] a milestone row with no linked tasks says so and offers to link them', () => {
  const source = readComponent('views/RoadmapView.tsx');
  assert.match(source, /sortedTasks\.length === 0 \? \(\s*<EmptyStateCard compact [^>]*\{\.\.\.EMPTY_STATES\.milestoneRow\} onAction=\{\(\) => onLinkTasks\(row\.milestone\)\}/);
  assert.equal(EMPTY_STATES.milestoneRow.title, 'No linked tasks');
});

test('[Roadmap] milestone start-work rows keep blocked tasks visible and disabled, naming the block explicitly', () => {
  const source = readComponent('MilestoneExecutionAction.tsx');
  assert.match(
    source,
    /disabled=\{row\.attention\.kind === 'blocked'\}/,
    'Blocked milestone task rows must disable their action rather than removing it, so the user still sees the task and knows work is blocked',
  );
  assert.match(
    source,
    /aria-label=\{row\.active \? `Open supervision for \$\{row\.task\.title\}` : row\.attention\.kind === 'blocked' \? `Work blocked for \$\{row\.task\.title\}` : `\$\{row\.attention\.nextStep\} for \$\{row\.task\.title\}`\}/,
    'The accessible label for a blocked row must explicitly say the task is blocked (not just show a generic disabled button) and otherwise names the concrete next step',
  );
  assert.match(
    source,
    /\{row\.blockers\.length > 0 && <ul className="mt-2 space-y-1 text-xs text-amber-800">\{row\.blockers\.map\(blocker => <li key=\{blocker\}>• \{blocker\}<\/li>\)\}<\/ul>\}/,
    'Each concrete blocking reason (missing assignee, pending dependency, unresolved runtime, etc.) must be listed on the row, not summarized away',
  );
});
