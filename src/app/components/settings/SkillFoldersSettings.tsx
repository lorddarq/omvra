import { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp } from 'lucide-react';
import { folderName, moveSkillRoot, sanitizeSkillRoots, SKILL_ROOT_ERROR_LABELS, SKILL_STATE_LABELS, type SkillFallback, type SkillRoot, type SkillRootReport } from '../../utils/skillRoots';
import { FolderIcon } from '../icons/FolderIcon';
import { TrashIcon } from '../icons/TrashIcon';
import { Button } from '../ui/button';
import { Label } from '../ui/label';
import { NativeSelect } from '../ui/native-select';
import { Switch } from '../ui/switch';

interface SkillFoldersSettingsProps {
  skillRoots: SkillRoot[];
  skillFallback: SkillFallback;
  onSkillRootsChange: (roots: SkillRoot[]) => void;
  onSkillFallbackChange: (fallback: SkillFallback) => void;
}

function summarize(report: SkillRootReport | undefined, enabled: boolean) {
  if (!report) return enabled ? 'Checking…' : 'Off';
  const problems = report.skills.filter(skill => skill.state !== 'ready' && skill.state !== 'overridden').length;
  const found = report.error ? SKILL_ROOT_ERROR_LABELS[report.error.code] ?? 'Omvra can’t use this folder'
    : report.skills.length === 0 ? 'No skills found'
    : `${report.skills.length} ${report.skills.length === 1 ? 'skill' : 'skills'}${problems ? `, ${problems} can’t be used` : ''}`;
  return enabled ? found : `Off · ${found}`;
}

export function SkillFoldersSettings({ skillRoots, skillFallback, onSkillRootsChange, onSkillFallbackChange }: SkillFoldersSettingsProps) {
  const [reports, setReports] = useState<SkillRootReport[]>([]);
  const [checks, setChecks] = useState(0);
  const [message, setMessage] = useState('');
  const list = useRef<HTMLUListElement | null>(null);
  const addButton = useRef<HTMLButtonElement | null>(null);
  const focusAfterMove = useRef<{ root: string; direction: 'up' | 'down' } | null>(null);
  const rootsKey = JSON.stringify(skillRoots);

  useEffect(() => {
    let cancelled = false;
    void window.electron?.skills?.inspectRoots?.(JSON.parse(rootsKey)).then(result => {
      if (cancelled) return;
      setReports(result);
      if (checks > 0) setMessage('Folders checked');
    }).catch(() => {
      if (!cancelled) setMessage('Omvra couldn’t check the folders. Try again.');
    });
    return () => { cancelled = true; };
  }, [rootsKey, checks]);

  // Moving a row takes it out of the page for a moment, so the pressed button gets its focus back.
  useEffect(() => {
    const target = focusAfterMove.current;
    if (!target) return;
    focusAfterMove.current = null;
    const row = Array.from(list.current?.querySelectorAll<HTMLElement>('[data-root]') ?? []).find(item => item.dataset.root === target.root);
    const button = row?.querySelector<HTMLButtonElement>(`[data-move=${target.direction}]:not(:disabled)`) ?? row?.querySelector<HTMLButtonElement>('[data-move]:not(:disabled)');
    button?.focus();
  }, [rootsKey]);

  const addFolder = async () => {
    const root = await window.electron?.skills?.pickDirectory?.();
    if (!root) return;
    if (skillRoots.some(item => item.root === root)) {
      setMessage(`“${folderName(root)}” is already in the list`);
      return;
    }
    onSkillRootsChange(sanitizeSkillRoots([...skillRoots, { root }]));
    setMessage(`Added “${folderName(root)}”`);
  };
  const move = (index: number, step: -1 | 1) => {
    const { root } = skillRoots[index];
    focusAfterMove.current = { root, direction: step < 0 ? 'up' : 'down' };
    onSkillRootsChange(moveSkillRoot(skillRoots, index, step));
    setMessage(`“${folderName(root)}” is now number ${index + step + 1} of ${skillRoots.length}`);
  };
  const remove = (root: string) => {
    onSkillRootsChange(skillRoots.filter(item => item.root !== root));
    setMessage(`Removed “${folderName(root)}” from the list. Its files are untouched.`);
    addButton.current?.focus();
  };
  const setEnabled = (root: string, enabled: boolean) => onSkillRootsChange(skillRoots.map(item => {
    if (item.root !== root) return item;
    const { enabled: _enabled, ...rest } = item;
    return enabled ? rest : { ...rest, enabled: false };
  }));
  const anyEnabled = skillRoots.some(item => item.enabled !== false);

  return (
    <section aria-labelledby="skill-folders-heading">
      <h3 id="skill-folders-heading" className="text-sm font-semibold leading-5 text-[var(--omvra-color-text-secondary)]">Skill folders</h3>
      <p className="mt-1 max-w-[40rem] text-xs leading-4 text-[var(--omvra-color-text-secondary)]">
        Folders with your own skills. Omvra looks through them from top to bottom, and only reads the files. Add folders you trust: agents follow the skills in them.
      </p>

      {skillRoots.length > 0 && (
        <ul ref={list} aria-label="Skill folders, in the order Omvra looks" className="mt-3 divide-y divide-[var(--omvra-color-border-subtle)] rounded-lg border border-[var(--omvra-color-border-subtle)]">
          {skillRoots.map((item, index) => {
            const name = folderName(item.root);
            const enabled = item.enabled !== false;
            const report = reports.find(candidate => candidate.root === item.root);
            return (
              <li key={item.root} data-root={item.root} className="p-3">
                <div className="flex items-center gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium text-[var(--omvra-color-text-body)]">{name}</div>
                    <div className="truncate text-xs text-[var(--omvra-color-text-secondary)]" title={item.root}>{item.root}</div>
                  </div>
                  <Button type="button" variant="ghost" size="icon-sm" data-move="up" aria-label={`Move ${name} up`} disabled={index === 0} onClick={() => move(index, -1)}><ArrowUp aria-hidden="true" /></Button>
                  <Button type="button" variant="ghost" size="icon-sm" data-move="down" aria-label={`Move ${name} down`} disabled={index === skillRoots.length - 1} onClick={() => move(index, 1)}><ArrowDown aria-hidden="true" /></Button>
                  <Button type="button" variant="ghost" size="icon-sm" aria-label={`Remove ${name} from the list`} onClick={() => remove(item.root)}><TrashIcon aria-hidden="true" /></Button>
                  <Switch aria-label={`Use ${name}`} checked={enabled} onCheckedChange={checked => setEnabled(item.root, checked)} />
                </div>
                {report && report.skills.length > 0 ? (
                  <details className="mt-1 text-xs text-[var(--omvra-color-text-secondary)]">
                    <summary className="w-fit cursor-pointer rounded focus-visible:outline-2 focus-visible:outline-[var(--omvra-color-focus)]">{summarize(report, enabled)}</summary>
                    <ul tabIndex={0} aria-label={`Skills in ${name}`} className="mt-2 max-h-48 space-y-1 overflow-auto rounded focus-visible:outline-2 focus-visible:outline-[var(--omvra-color-focus)]">
                      {report.skills.map((skill, position) => (
                        <li key={`${skill.skillId}-${position}`} className="flex flex-wrap justify-between gap-x-4">
                          <span className="text-[var(--omvra-color-text-body)]">{skill.skillId}{skill.version ? ` · ${skill.version}` : ''}</span>
                          <span>{SKILL_STATE_LABELS[skill.state]}</span>
                        </li>
                      ))}
                    </ul>
                  </details>
                ) : (
                  <p className={`mt-1 text-xs ${report?.error && enabled ? 'font-medium text-red-700' : 'text-[var(--omvra-color-text-secondary)]'}`}>{summarize(report, enabled)}</p>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {!anyEnabled && (
        <p className="mt-3 text-xs text-[var(--omvra-color-text-secondary)]">
          {skillRoots.length > 0 ? 'Every folder is off.' : 'No folders yet.'} Skills come from Omvra first, then the agent, then the project’s own folder.
        </p>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Button ref={addButton} type="button" variant="outline" size="sm" onClick={() => { void addFolder(); }}><FolderIcon className="h-3.5 w-3.5" aria-hidden="true" />Add folder</Button>
        {skillRoots.length > 0 && <Button type="button" variant="ghost" size="sm" onClick={() => { setMessage(''); setChecks(count => count + 1); }}>Check again</Button>}
        <span role="status" className="text-xs text-[var(--omvra-color-text-secondary)]">{message}</span>
      </div>

      {anyEnabled && (
        <div className="mt-4 space-y-1">
          <Label htmlFor="skill-fallback">When a workflow needs a skill that isn’t in these folders</Label>
          <NativeSelect id="skill-fallback" className="w-fit" value={skillFallback} onChange={event => onSkillFallbackChange(event.target.value as SkillFallback)}>
            <option value="chain">Look in Omvra, the agent and the project</option>
            <option value="stop">Don’t start the workflow</option>
          </NativeSelect>
        </div>
      )}
    </section>
  );
}
