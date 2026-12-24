import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type { GoalElement } from '../../types.ts';
import { skillKey } from '../../utils/agentPreferences.ts';
import { describeSkillProblem, describeSkillSource, type SkillResolution } from '../../utils/skillRoots.ts';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Label } from '../ui/label';

interface GoalsSkillsSectionProps {
  goalId: string;
  element: GoalElement;
  /** What the running contract recorded. Shown in place of a new lookup while the node is locked. */
  recorded?: SkillResolution[];
  locked: boolean;
  /** Changes whenever Settings or the Goal's projects could change the answer. */
  lookupKey: string;
  onUpdateElement: (updates: Partial<GoalElement>) => void;
}

// Goal and Settings changes are saved a moment after they are made; the lookup reads the saved copy.
const LOOKUP_DELAY = 500;

export function GoalsSkillsSection({ goalId, element, recorded, locked, lookupKey, onUpdateElement }: GoalsSkillsSectionProps) {
  const [draft, setDraft] = useState('');
  const [known, setKnown] = useState<string[]>([]);
  const [resolutions, setResolutions] = useState<SkillResolution[]>([]);
  const required = element.requiredSkills ?? [];
  const requiredKey = JSON.stringify(required);

  useEffect(() => {
    let cancelled = false;
    void window.electron?.skills?.describe?.('').then(result => { if (!cancelled) setKnown(result.known); }).catch(() => undefined);
    return () => { cancelled = true; };
  }, [lookupKey]);

  useEffect(() => {
    setResolutions([]);
    const requirements = JSON.parse(requiredKey);
    if (requirements.length === 0 || locked) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      void window.electron?.skills?.resolveForGoal?.({ goalId, requirements })
        .then(result => { if (!cancelled) setResolutions(result); }).catch(() => undefined);
    }, LOOKUP_DELAY);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [goalId, element.id, requiredKey, lookupKey, locked]);

  const add = () => {
    const skillId = skillKey(draft);
    if (!skillId) return;
    if (!required.some(item => skillKey(item.skillId) === skillId)) onUpdateElement({ requiredSkills: [...required, { skillId }] });
    setDraft('');
  };
  const remove = (index: number) => {
    const next = required.filter((_, position) => position !== index);
    onUpdateElement({ requiredSkills: next.length > 0 ? next : undefined });
  };

  return <section className="mt-5 border-t border-slate-100 pt-4">
    <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--omvra-color-text-muted)]">Required skills</p>
    <p className="mt-1 text-[11px] text-[var(--omvra-color-text-muted)]">The workflow starts only when all of them are found.</p>
    {required.length > 0 && <ul className="mt-3 space-y-2" aria-live="polite">{required.map((requirement, index) => {
      const found = locked ? recorded?.find(item => item.skillId === skillKey(requirement.skillId)) : resolutions[index];
      const problem = !locked && found?.ok === false;
      return <li key={`${requirement.skillId}-${index}`} className={problem ? 'omvra-notice omvra-notice--sm omvra-tone-warning flex items-start gap-2' : 'flex items-start gap-2 rounded-md bg-slate-50 px-2.5 py-2'}>
        <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
          <span className="block text-xs font-medium text-[var(--omvra-color-text-body)]">{requirement.skillId}{requirement.version ? ` ${requirement.version}` : ''}</span>
          <span className="block text-[11px] text-[var(--omvra-color-text-secondary)]">{!found ? (locked ? 'Not recorded for this run' : 'Looking…') : problem ? describeSkillProblem(found.code) : describeSkillSource(found)}</span>
        </span>
        <button type="button" aria-label={`Remove ${requirement.skillId}`} onClick={() => remove(index)} className="inline-flex size-6 shrink-0 items-center justify-center rounded-full disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-[var(--omvra-color-focus)]"><X className="size-3.5" aria-hidden="true" /></button>
      </li>;
    })}</ul>}
    <div className="mt-3 space-y-1">
      <Label htmlFor={`goal-skill-${element.id}`}>Add a skill</Label>
      <div className="flex items-center gap-2">
        <Input id={`goal-skill-${element.id}`} list={`goal-skills-${element.id}`} value={draft} placeholder="Skill name" onChange={event => setDraft(event.target.value)} onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); add(); } }} />
        <Button type="button" variant="tertiary" onClick={add} disabled={!skillKey(draft)}>Add</Button>
      </div>
      <datalist id={`goal-skills-${element.id}`}>{known.map(skillId => <option key={skillId} value={skillId} />)}</datalist>
    </div>
  </section>;
}
