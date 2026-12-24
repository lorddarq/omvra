import { useCallback, useEffect, useId, useRef, useState, type DragEvent, type KeyboardEvent, type ReactNode } from 'react';
import { CircleAlert, FileText, Plus } from 'lucide-react';
import { countOf } from '../../domain/allocationReport';
import { useWorkspaceSelector } from '../../store/workspaceStore';
import type { AgentProvider } from '../../types';
import { MAX_SKILLS, skillKey } from '../../utils/agentPreferences';
import { describeAddedByName, describeByName, describeDropped, searchSkills, splitSkillNames, type CatalogSkill, type DroppedSkill, type SkillCatalog } from '../../utils/skillPicker';
import { describeSkillProblem } from '../../utils/skillRoots';
import { SkillProviderIcon, SkillTag } from '../SkillTag';
import { Button } from '../ui/button';
import { Dialog } from '../ui/dialog';
import { NativeCheckbox } from '../ui/native-checkbox';
import { SearchInput } from '../ui/search-input';
import { DialogHint, DialogSurface, DialogSurfaceBody, DialogSurfaceFooter, DialogSurfaceHeader } from './DialogSurface';

const SHORT_LIST = 4;

interface AddSkillsDialogProps {
  agentName?: string;
  provider?: AgentProvider;
  /** What the agent has now. */
  skills: string[];
  onAdd: (names: string[]) => void;
  onClose: () => void;
}

export function AddSkillsDialog({ agentName, provider, skills, onAdd, onClose }: AddSkillsDialogProps) {
  const [catalog, setCatalog] = useState<SkillCatalog | null>(null);
  const [hasFailed, setHasFailed] = useState(false);
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  const [dropped, setDropped] = useState<DroppedSkill[]>([]);
  const [replacing, setReplacing] = useState<ReadonlySet<string>>(new Set());
  const [openGroups, setOpenGroups] = useState<ReadonlySet<string>>(new Set());
  const [isOver, setIsOver] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const search = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const hintId = useId();
  const skillRoots = useWorkspaceSelector(state => state.preferences.skillRoots);
  const setSkillRoots = useWorkspaceSelector(state => state.setSkillRoots);

  const load = useCallback(async () => {
    try {
      const result = await window.electron?.skills?.catalog?.();
      if (!result) throw new Error('No catalog');
      setCatalog(result);
      setHasFailed(false);
    } catch {
      setHasFailed(true);
    }
  }, []);

  // Read again when someone comes back from putting a skill in the folder by hand.
  useEffect(() => {
    const refresh = () => { void load(); };
    refresh();
    window.addEventListener('focus', refresh);
    return () => window.removeEventListener('focus', refresh);
  }, [load]);

  // A file that misses the dialog would otherwise open in place of the app.
  useEffect(() => {
    const block = (event: Event) => event.preventDefault();
    window.addEventListener('dragover', block);
    window.addEventListener('drop', block);
    return () => { window.removeEventListener('dragover', block); window.removeEventListener('drop', block); };
  }, []);

  const agent = agentName || 'This agent';
  const known = new Map((catalog?.skills ?? []).map(skill => [skill.skillId, skill]));
  const current = new Set(skills.map(skillKey));
  const isPicked = (name: string) => picked.some(item => skillKey(item) === skillKey(name));
  const usable = dropped.flatMap(item => item.status === 'refused' ? [] : [item]);
  const isDropped = (name: string) => usable.some(item => item.name === skillKey(name));
  const isByName = (name: string) => Boolean(catalog) && !known.has(skillKey(name)) && !isDropped(name);

  const pick = (names: string[]) => setPicked(previous => [
    ...previous,
    ...names.map(name => known.has(skillKey(name)) ? skillKey(name) : name)
      .filter(name => !current.has(skillKey(name)) && !previous.some(item => skillKey(item) === skillKey(name))),
  ]);
  const unpick = (name: string) => setPicked(previous => previous.filter(item => skillKey(item) !== skillKey(name)));
  const toggle = (name: string) => isPicked(name) ? unpick(name) : pick([name]);

  const typed = splitSkillNames(query);
  const exact = typed.length === 1 ? known.get(skillKey(typed[0])) : undefined;
  const newNames = typed.filter(name => !current.has(skillKey(name)) && !isPicked(name) && !known.get(skillKey(name))?.problem);
  const isSearching = query.trim() !== '';
  const showsAddRow = !exact && newNames.length > 0;
  const addTyped = () => {
    if (newNames.length === 0) return;
    pick(newNames);
    setQuery('');
    setStatus(`${newNames.join(', ')} will be added`);
    search.current?.focus();
  };
  const onSearchKey = (event: KeyboardEvent) => {
    if (event.key !== 'Enter' || event.nativeEvent.isComposing) return;
    event.preventDefault();
    addTyped();
  };

  const inspect = async (paths: string[]) => {
    if (paths.length === 0) return;
    setError('');
    try {
      // Checked together with the earlier files, so two with the same name are noticed.
      const all = [...new Set([...dropped.map(item => item.path).filter(Boolean), ...paths])];
      const result = await window.electron!.skills.inspectFiles(all);
      const before = new Set(dropped.map(item => item.path));
      const added = result.filter(item => !before.has(item.path));
      setDropped(result);
      pick(added.flatMap(item => item.status === 'refused' ? [] : [item.name]));
      setQuery('');
      const refused = added.filter(item => item.status === 'refused').length;
      setStatus(`${countOf(added.length - refused, 'skill')} ready to add${refused ? `, ${refused} can’t be used` : ''}`);
      list.current?.scrollTo({ top: 0 });
    } catch {
      setError('Omvra couldn’t read these files. Try again.');
    }
  };
  const choose = async (kind: 'files' | 'folders') => {
    try { await inspect(await window.electron!.skills.pickFiles(kind)); } catch { setError('Omvra couldn’t open the file window. Try again.'); }
  };
  const holdsFiles = (event: DragEvent) => event.dataTransfer.types.includes('Files');
  const drop = (event: DragEvent) => {
    if (!holdsFiles(event)) return;
    event.preventDefault();
    setIsOver(false);
    if (!isSaving) void inspect(Array.from(event.dataTransfer.files).map(file => window.electron!.skills.pathOf(file)).filter(Boolean));
  };
  const dismiss = (path: string) => {
    setDropped(previous => previous.filter(item => item.path !== path));
    search.current?.focus();
  };

  const wanted = usable.filter(item => isPicked(item.name) || current.has(item.name));
  const copies = wanted.filter(item => item.status === 'new' || replacing.has(item.path));
  const free = Math.max(0, MAX_SKILLS - skills.length);
  const tooMany = picked.length - free;
  const save = async () => {
    setError('');
    if (copies.length > 0) {
      setIsSaving(true);
      try {
        const result = await window.electron!.skills.importFiles(copies.map(item => ({ path: item.path, replace: replacing.has(item.path) })));
        if ('message' in result) {
          setError(result.message);
          return;
        }
        if (catalog?.folder.isNew) setSkillRoots([...(skillRoots ?? []), { root: result.root }]);
      } catch {
        setError('Omvra couldn’t save the files. Try again.');
        return;
      } finally {
        setIsSaving(false);
      }
    }
    onAdd(picked);
  };

  const row = (name: string, detail: string, options: { problem?: string; byName?: boolean; isShort?: boolean; extra?: ReactNode } = {}) => {
    const isAdded = current.has(skillKey(name));
    return (
      <li key={name} className="skill-row" data-added={isAdded || undefined}>
        <label>
          <NativeCheckbox checked={isAdded || isPicked(name)} disabled={isAdded || Boolean(options.problem) || isSaving} onChange={() => toggle(name)} />
          <span className="min-w-0 flex-1">
            <span className="skill-row-name">{name}</span>
            {(options.problem || detail) && <span className="skill-row-detail" data-problem={options.problem ? true : undefined} title={options.isShort && !options.problem ? detail : undefined}>{options.problem || detail}</span>}
          </span>
        </label>
        {options.extra}
        {isAdded && <span className="skill-row-state">{options.byName && <SkillProviderIcon provider={provider} />}Added</span>}
      </li>
    );
  };
  const catalogRow = (skill: CatalogSkill) => row(skill.skillId, skill.summary, { isShort: true, problem: skill.problem ? describeSkillProblem(skill.problem) : undefined });

  const matches = searchSkills([
    ...skills.filter(isByName).map(name => ({ skillId: name, summary: describeAddedByName(provider), byName: true })),
    ...known.values(),
  ], typed.join(' '));
  const groups = [
    { id: 'library', title: 'Omvra library', items: [...known.values()].filter(skill => skill.source === 'omvra-bundled') },
    { id: 'folder', title: (skillRoots?.length ?? 0) > 1 ? 'Your skill folders' : 'Your skills folder', items: [...known.values()].filter(skill => skill.source !== 'omvra-bundled') },
  ].filter(group => group.items.length > 0);
  const folder = catalog?.folder;
  const picksBoth = window.electron?.skills?.picksFoldersWithFiles;

  return (
    <Dialog open onOpenChange={open => { if (!open && !isSaving) onClose(); }}>
      <DialogSurface
        nested
        className="w-[36.25rem]"
        aria-describedby={undefined}
        onOpenAutoFocus={event => { event.preventDefault(); search.current?.focus(); }}
        onDragOver={event => { if (holdsFiles(event)) { event.preventDefault(); setIsOver(true); } }}
        onDragLeave={event => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setIsOver(false); }}
        onDrop={drop}
      >
        <DialogSurfaceHeader title={`Add skills to ${agentName || 'this agent'}`} onClose={onClose} closeDisabled={isSaving} />
        <DialogSurfaceBody className="pt-4">
          <div className="space-y-2">
            <SearchInput ref={search} aria-label="Search or type a skill name" aria-describedby={hintId} placeholder="Search or type a skill name" value={query} disabled={isSaving} onChange={event => setQuery(event.target.value)} onKeyDown={onSearchKey} />
            <DialogHint id={hintId}>{dropped.length > 0 ? 'Agents follow the instructions in a skill, so only add files you trust.' : 'Type any name to use a skill from Claude or Codex. Separate several with commas.'}</DialogHint>
          </div>
          <div ref={list} className="skill-list">
            {isSearching ? (
              <>
                {showsAddRow && (
                  <button type="button" className="skill-add-row" onClick={addTyped}>
                    <Plus className="size-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />
                    <span className="min-w-0 flex-1">
                      <span className="skill-row-name">{newNames.length === 1 ? `Add “${newNames[0]}”` : `Add ${newNames.length} skills`}</span>
                      <span className="skill-row-detail">{newNames.length > 1 ? newNames.join(', ') : catalog ? describeByName(agent, provider) : 'Omvra can’t check this name now.'}</span>
                    </span>
                    <kbd>Enter</kbd>
                  </button>
                )}
                {matches.length > 0 && (
                  <section aria-label={exact ? 'Matches' : 'Close matches'}>
                    <div className="skill-group-heading"><h3>{exact ? 'Matches' : 'Close matches'}</h3></div>
                    <ul>{matches.map(skill => 'byName' in skill ? row(skill.skillId, skill.summary, { byName: true }) : catalogRow(skill as CatalogSkill))}</ul>
                  </section>
                )}
                {matches.length === 0 && !showsAddRow && <p className="skill-empty">{typed.length === 0 ? 'Type a name with letters or numbers.' : 'Already chosen.'}</p>}
              </>
            ) : (
              <>
                {dropped.length > 0 && (
                  <section aria-label="Dropped files">
                    <div className="skill-group-heading"><h3>Dropped files</h3></div>
                    <ul>
                      {dropped.map(item => item.status === 'refused' ? (
                        <li key={item.path} className="skill-row">
                          <CircleAlert className="size-4 shrink-0 text-[var(--omvra-color-feedback-danger)]" strokeWidth={1.5} aria-hidden="true" />
                          <span className="min-w-0 flex-1"><span className="skill-row-name">{item.name}</span><span className="skill-row-detail" data-problem>{item.message}</span></span>
                          <Button type="button" variant="link" aria-label={`Dismiss ${item.name}`} onClick={() => dismiss(item.path)}>Dismiss</Button>
                        </li>
                      ) : row(item.name, describeDropped(item, replacing.has(item.path), provider), {
                        extra: item.status === 'new' ? <span className="omvra-pill omvra-tone-positive">New</span> : item.canReplace && (
                          <Button
                            type="button"
                            variant="link"
                            disabled={isSaving}
                            aria-label={replacing.has(item.path) ? `Keep the saved ${item.name}` : `Replace the saved ${item.name}`}
                            onClick={() => {
                              const next = new Set(replacing);
                              if (!next.delete(item.path)) { next.add(item.path); pick([item.name]); }
                              setReplacing(next);
                            }}
                          >
                            {replacing.has(item.path) ? 'Keep saved' : 'Replace'}
                          </Button>
                        ),
                      }))}
                    </ul>
                  </section>
                )}
                {groups.map(group => (
                  <section key={group.id} aria-label={group.title}>
                    <div className="skill-group-heading">
                      <h3>{group.title}</h3>
                      {group.items.length > SHORT_LIST && (
                        <Button
                          type="button"
                          variant="link"
                          aria-expanded={openGroups.has(group.id)}
                          onClick={() => setOpenGroups(previous => {
                            const next = new Set(previous);
                            if (!next.delete(group.id)) next.add(group.id);
                            return next;
                          })}
                        >
                          {openGroups.has(group.id) ? 'Show fewer' : `Show all ${group.items.length}`}
                        </Button>
                      )}
                    </div>
                    <ul>{(openGroups.has(group.id) ? group.items : group.items.slice(0, SHORT_LIST)).map(catalogRow)}</ul>
                  </section>
                ))}
                {!catalog && !hasFailed && <p className="skill-empty" role="status">Loading skills…</p>}
                {hasFailed && !catalog && (
                  <div className="skill-empty" role="alert">
                    Omvra couldn’t read its skills. You can still type a name.
                    <Button type="button" variant="link" onClick={() => { setHasFailed(false); void load(); }}>Try again</Button>
                  </div>
                )}
                {catalog && groups.length === 0 && dropped.length === 0 && <p className="skill-empty">No skills yet. Type a name, or drop a file.</p>}
              </>
            )}
          </div>
          {folder && (
            <div className="skill-drop">
              <FileText className="size-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />
              <p>{folder.problem ?? 'Drop skill files or folders here'}</p>
              {!folder.problem && <Button type="button" variant="link" disabled={isSaving} onClick={() => { void choose('files'); }}>Choose files</Button>}
              {!folder.problem && !picksBoth && <Button type="button" variant="link" disabled={isSaving} onClick={() => { void choose('folders'); }}>Choose folders</Button>}
            </div>
          )}
        </DialogSurfaceBody>
        <div className="skill-summary">
          {picked.length > 0 && (
            <div className="skill-adding">
              <p id={`${hintId}-adding`}>Adding</p>
              <ul aria-labelledby={`${hintId}-adding`}>
                {picked.map(name => <SkillTag key={name} name={name} provider={provider} isByName={isByName(name)} disabled={isSaving} onRemove={() => { unpick(name); search.current?.focus(); }} />)}
              </ul>
            </div>
          )}
          {error && <p role="alert" className="omvra-notice omvra-notice--sm omvra-tone-danger">{error}</p>}
          <span role="status" className="sr-only">{status}</span>
        </div>
        <DialogSurfaceFooter className="items-center pt-3">
          <p className="skill-count" data-problem={tooMany > 0 || undefined} role="status">
            {tooMany > 0 ? `An agent can have ${MAX_SKILLS} skills. Remove ${tooMany} to continue.`
              : copies.length > 0 ? `Copies ${countOf(copies.length, 'skill')} to ${folder?.label}`
              : `${agent} has ${countOf(skills.length, 'skill')} now`}
          </p>
          <Button type="button" variant="tertiary" disabled={isSaving} onClick={onClose}>Cancel</Button>
          <Button type="button" variant="primary" disabled={isSaving || tooMany > 0 || (picked.length === 0 && copies.length === 0)} onClick={() => { void save(); }}>
            {isSaving ? 'Saving…' : picked.length > 0 ? `Add ${countOf(picked.length, 'skill')}` : copies.length > 0 ? `Save ${countOf(copies.length, 'skill')}` : 'Add skills'}
          </Button>
        </DialogSurfaceFooter>
        {isOver && (
          <div className="skill-drop-over" aria-hidden="true">
            <FileText className="size-5" strokeWidth={1.5} />
            <p>{folder?.problem ? 'Files can’t be saved now' : 'Drop to add skills'}</p>
            <span>{folder?.problem ?? `Saved in ${folder?.label ?? 'your skills folder'} when you press Add`}</span>
          </div>
        )}
      </DialogSurface>
    </Dialog>
  );
}
