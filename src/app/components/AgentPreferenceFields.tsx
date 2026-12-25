import { useEffect, useRef, useState } from 'react';
import type { AgentProvider } from '../types';
import { AGENT_PROVIDER_LABELS, sanitizePreferredSkills, skillKey, type AgentPreferences } from '../utils/agentPreferences';
import { AddSkillsDialog } from './dialogs/AddSkillsDialog';
import { SkillTag } from './SkillTag';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Label } from './ui/label';
import { NativeSelect } from './ui/native-select';

interface AgentPreferenceFieldsProps {
  idPrefix: string;
  /** Left out while a new agent has no name yet. */
  agentName?: string;
  value: AgentPreferences;
  operationalInstructions: string;
  onChange: (value: AgentPreferences) => void;
}

const PROVIDER_MODES: Record<AgentProvider, AgentRuntimeProfile['integrationMode']> = {
  claude: 'claude-stream-json-stdio',
  codex: 'codex-app-server-stdio',
  acp: 'acp-local-stdio',
};

export function AgentPreferenceFields({ idPrefix, agentName, value, operationalInstructions, onChange }: AgentPreferenceFieldsProps) {
  const [runtimeState, setRuntimeState] = useState<AgentRuntimeState | null>(null);
  const [skillInfo, setSkillInfo] = useState<{ known: string[]; named: string[] }>({ known: [], named: [] });
  const [isChecked, setIsChecked] = useState(false);
  const [checks, setChecks] = useState(0);
  const [isAdding, setIsAdding] = useState(false);
  const addButton = useRef<HTMLButtonElement>(null);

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
        if (cancelled || !result) return;
        setSkillInfo(result);
        setIsChecked(true);
      }).catch(() => {});
    }, 200);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [operationalInstructions, checks]);

  const provider = value.providerPreference;
  const models = [...new Set((runtimeState?.profiles || [])
    .filter(profile => !provider || profile.integrationMode === PROVIDER_MODES[provider])
    .flatMap(profile => runtimeState?.observations?.[profile.id]?.models?.map(model => model.id) || []))];
  // Until someone edits the list, it shows what the instructions already ask for.
  const fromInstructions = value.preferredSkills === undefined;
  const skills = value.preferredSkills ?? skillInfo.named;
  const setSkills = (next: string[]) => onChange({ ...value, preferredSkills: sanitizePreferredSkills(next) });
  const hasByName = isChecked && skills.some(skill => !skillInfo.known.includes(skillKey(skill)));

  return (
    <div className="space-y-4">
      <div className="space-y-1">
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1">
            <Label htmlFor={`${idPrefix}-provider`}>Agent app</Label>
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
              placeholder="The app’s usual model"
              aria-describedby={`${idPrefix}-model-hint`}
              onChange={event => onChange({ ...value, modelPreference: event.target.value || undefined })}
            />
            <datalist id={`${idPrefix}-models`}>{models.map(model => <option key={model} value={model} />)}</datalist>
          </div>
        </div>
        <p id={`${idPrefix}-model-hint`} className="omvra-hint">
          If a project uses another agent app, that app’s usual model is used and Omvra tells you before starting.
        </p>
      </div>

      <div className="space-y-1" role="group" aria-labelledby={`${idPrefix}-skills`}>
        <p id={`${idPrefix}-skills`} className="omvra-label">Preferred skills</p>
        <ul className="flex flex-wrap items-center gap-1.5 py-1">
          <li><Button ref={addButton} type="button" variant="link" onClick={() => setIsAdding(true)}>Add skill</Button></li>
          {skills.map(skill => (
            <SkillTag
              key={skill}
              name={skill}
              provider={provider}
              isByName={isChecked && !skillInfo.known.includes(skillKey(skill))}
              onRemove={() => {
                setSkills(skills.filter(item => item !== skill));
                addButton.current?.focus();
              }}
            />
          ))}
        </ul>
        <p className="omvra-hint">
          {fromInstructions && skills.length > 0 ? 'Named in the operational instructions. ' : 'Skills named in the instructions are used too. '}
          {hasByName && `Skills with an icon come from ${provider && provider !== 'acp' ? AGENT_PROVIDER_LABELS[provider] : 'the agent app'}, if it has them.`}
        </p>
      </div>
      {isAdding && (
        <AddSkillsDialog
          agentName={agentName}
          provider={provider}
          skills={skills}
          onAdd={names => { setSkills([...skills, ...names]); setIsAdding(false); setChecks(count => count + 1); }}
          onClose={() => setIsAdding(false)}
        />
      )}
    </div>
  );
}
