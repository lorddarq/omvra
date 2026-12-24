import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type { AgentProvider } from '../types';
import { AGENT_PROVIDER_LABELS, sanitizePreferredSkills, skillKey, type AgentPreferences } from '../utils/agentPreferences';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Label } from './ui/label';
import { NativeSelect } from './ui/native-select';

interface AgentPreferenceFieldsProps {
  idPrefix: string;
  value: AgentPreferences;
  operationalInstructions: string;
  onChange: (value: AgentPreferences) => void;
}

const PROVIDER_MODES: Record<AgentProvider, AgentRuntimeProfile['integrationMode']> = {
  claude: 'claude-stream-json-stdio',
  codex: 'codex-app-server-stdio',
  acp: 'acp-local-stdio',
};

export function AgentPreferenceFields({ idPrefix, value, operationalInstructions, onChange }: AgentPreferenceFieldsProps) {
  const [runtimeState, setRuntimeState] = useState<AgentRuntimeState | null>(null);
  const [skillInfo, setSkillInfo] = useState<{ known: string[]; named: string[] }>({ known: [], named: [] });
  const [skillDraft, setSkillDraft] = useState('');

  useEffect(() => {
    let cancelled = false;
    void window.electron?.agentRuntime?.getState?.().then(result => {
      if (!cancelled && result.ok && result.value) setRuntimeState(result.value);
    }).catch(() => {}); // Without connections the model is simply typed in.
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    let cancelled = false;
    const timer = window.setTimeout(() => {
      void window.electron?.skills?.describe?.(operationalInstructions).then(result => {
        if (!cancelled && result) setSkillInfo(result);
      }).catch(() => {});
    }, 200);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [operationalInstructions]);

  const provider = value.providerPreference;
  const models = [...new Set((runtimeState?.profiles || [])
    .filter(profile => !provider || profile.integrationMode === PROVIDER_MODES[provider])
    .flatMap(profile => runtimeState?.observations?.[profile.id]?.models?.map(model => model.id) || []))];
  // Until someone edits the list, it shows what the instructions already ask for.
  const fromInstructions = value.preferredSkills === undefined;
  const skills = value.preferredSkills ?? skillInfo.named;
  const setSkills = (next: string[]) => onChange({ ...value, preferredSkills: sanitizePreferredSkills(next) });
  const addSkill = () => {
    if (!skillDraft.trim()) return;
    setSkills([...skills, skillDraft]);
    setSkillDraft('');
  };

  return (
    <div className="space-y-4">
      <div className="space-y-1">
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1">
            <Label htmlFor={`${idPrefix}-provider`}>Provider</Label>
            <NativeSelect
              id={`${idPrefix}-provider`}
              value={provider || ''}
              onChange={event => onChange({ ...value, providerPreference: (event.target.value || undefined) as AgentProvider | undefined })}
            >
              <option value="">Any</option>
              {Object.entries(AGENT_PROVIDER_LABELS).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </NativeSelect>
          </div>
          <div className="space-y-1">
            <Label htmlFor={`${idPrefix}-model`}>Model</Label>
            <Input
              id={`${idPrefix}-model`}
              list={`${idPrefix}-models`}
              value={value.modelPreference || ''}
              placeholder="Connection default"
              aria-describedby={`${idPrefix}-model-hint`}
              onChange={event => onChange({ ...value, modelPreference: event.target.value || undefined })}
            />
            <datalist id={`${idPrefix}-models`}>{models.map(model => <option key={model} value={model} />)}</datalist>
          </div>
        </div>
        <p id={`${idPrefix}-model-hint`} className="omvra-hint">
          If a project runs on another provider, its default model is used and Omvra warns you before starting.
        </p>
      </div>

      <div className="space-y-1">
        <Label htmlFor={`${idPrefix}-skill`}>Preferred skills</Label>
        {skills.length > 0 && (
          <ul className="flex flex-wrap gap-1.5 pb-1">
            {skills.map(skill => (
              <li key={skill} className="omvra-pill omvra-tone-neutral max-w-full">
                <span className="truncate">{skill}</span>
                {!skillInfo.known.includes(skillKey(skill)) && <span className="shrink-0 opacity-80">· not checked</span>}
                <button
                  type="button"
                  aria-label={`Remove ${skill}`}
                  className="-my-1 -mr-1.5 inline-flex size-6 shrink-0 items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-[var(--omvra-color-focus)]"
                  onClick={() => setSkills(skills.filter(item => item !== skill))}
                >
                  <X aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="flex items-center gap-2">
          <Input
            id={`${idPrefix}-skill`}
            value={skillDraft}
            placeholder="Skill name"
            aria-describedby={`${idPrefix}-skill-hint`}
            onChange={event => setSkillDraft(event.target.value)}
            onKeyDown={event => {
              if (event.key !== 'Enter') return;
              event.preventDefault();
              addSkill();
            }}
          />
          <Button type="button" variant="tertiary" onClick={addSkill} disabled={!skillDraft.trim()}>Add</Button>
        </div>
        <p id={`${idPrefix}-skill-hint`} className="omvra-hint">
          {fromInstructions && skills.length > 0 ? 'Found in the operational instructions. ' : 'Skills named in the instructions are used too. '}
          “Not checked” means only the provider can tell if it has the skill.
        </p>
      </div>
    </div>
  );
}
