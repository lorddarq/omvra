import { getDefaultGoalBudgetDimension, type GoalPolicyBudgetMode, type GoalPolicyDimension, type GoalPolicyV1 } from '../../utils/goalPolicy';
import type { SkillFallback, SkillRoot } from '../../utils/skillRoots';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select';
import { FileButton, NumberField, SettingsCard, SettingsField, SettingsIntro, SettingsPage, SettingsSwitch } from './SettingsLayout';
import { SkillFoldersSettings } from './SkillFoldersSettings';

export interface WorkflowSettingsProps {
  cleanupGoalArtifacts: boolean;
  goalAuditArchiveDirectory: string;
  skillRoots: SkillRoot[];
  skillFallback: SkillFallback;
  goalPolicy: GoalPolicyV1;
  onCleanupGoalArtifactsChange: (enabled: boolean) => void;
  onGoalAuditArchiveDirectoryChange: (directory: string) => void;
  onSkillRootsChange: (roots: SkillRoot[]) => void;
  onSkillFallbackChange: (fallback: SkillFallback) => void;
  onGoalPolicyChange: (updates: {
    currency?: string;
    acceptance?: GoalPolicyV1['acceptance'];
    agentMutationConfirmation?: GoalPolicyV1['agentMutationConfirmation'];
    dimensions?: Partial<GoalPolicyV1['dimensions']>;
  }) => void;
  onResetGoalPolicy: () => void;
  onExportGoalPolicyBackup: () => Promise<boolean>;
  onImportGoalPolicyBackup: (file: File) => void;
}

const LIMITS: Array<[dimension: GoalPolicyDimension, label: string]> = [
  ['financial', 'Financial cost'],
  ['tokens', 'Token count'],
  ['concurrency', 'Concurrent loops'],
  ['attempts', 'Total loop attempts'],
  ['retries', 'Retries / rework'],
];

export function WorkflowSettings({
  cleanupGoalArtifacts, goalAuditArchiveDirectory, skillRoots, skillFallback, goalPolicy,
  onCleanupGoalArtifactsChange, onGoalAuditArchiveDirectoryChange, onSkillRootsChange, onSkillFallbackChange,
  onGoalPolicyChange, onResetGoalPolicy, onExportGoalPolicyBackup, onImportGoalPolicyBackup,
}: WorkflowSettingsProps) {
  const hasLimit = LIMITS.some(([dimension]) => goalPolicy.dimensions[dimension].constrained);
  return (
    <SettingsPage title="Workflows" description="Configure how completed Goals retain their working artefacts.">
      <SettingsCard tone="plain">
        <SettingsSwitch title="Clean up goal artefacts" description="Remove project.md and roster.md from completed goals after durable evidence is verified. Off keeps them for inspection." checked={cleanupGoalArtifacts} onChange={onCleanupGoalArtifactsChange} />
      </SettingsCard>

      <SettingsCard title="Audit history location" description="Retain Goal cleanup audit history indefinitely in an external folder.">
        <div className="settings-line">
          <Input value={goalAuditArchiveDirectory} readOnly placeholder="Not configured" title={goalAuditArchiveDirectory || undefined} aria-label="Audit history location" />
          <Button type="button" variant="tertiary" onClick={async () => {
            const directory = await window.electron?.goalAudit?.pickDirectory?.();
            if (directory) onGoalAuditArchiveDirectoryChange(directory);
          }}>Choose folder</Button>
        </div>
      </SettingsCard>

      <SkillFoldersSettings skillRoots={skillRoots} skillFallback={skillFallback} onSkillRootsChange={onSkillRootsChange} onSkillFallbackChange={onSkillFallbackChange} />

      <SettingsIntro title="Goals / Loops policy" description="Bounded execution defaults for every Goal. Goal and subgoal overrides may narrow these limits, but cannot weaken safety or required human review." />
      <SettingsCard>
        <div className="settings-fields">
          <SettingsField label="Currency" htmlFor="goal-policy-currency">
            <Select value={goalPolicy.currency} onValueChange={currency => onGoalPolicyChange({ currency })}>
              <SelectTrigger id="goal-policy-currency"><SelectValue /></SelectTrigger>
              <SelectContent>{['USD', 'EUR', 'GBP', 'RON'].map(currency => <SelectItem key={currency} value={currency}>{currency}</SelectItem>)}</SelectContent>
            </Select>
          </SettingsField>
          <SettingsField label="Default acceptance" htmlFor="goal-policy-acceptance">
            <Select value={goalPolicy.acceptance.actor} onValueChange={actor => onGoalPolicyChange({ acceptance: { actor: actor as GoalPolicyV1['acceptance']['actor'] } })}>
              <SelectTrigger id="goal-policy-acceptance"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="human">Human review</SelectItem>
                <SelectItem value="agentic">Agent evidence</SelectItem>
                <SelectItem value="both">Human + agent evidence</SelectItem>
              </SelectContent>
            </Select>
          </SettingsField>
        </div>
      </SettingsCard>

      <SettingsCard tone={hasLimit ? 'muted' : 'plain'}>
        {LIMITS.map(([dimension, label]) => {
          const limit = goalPolicy.dimensions[dimension];
          const unit = dimension === 'financial' ? goalPolicy.currency : dimension === 'tokens' ? 'tokens' : '';
          return (
            <div key={dimension} className="grid gap-2">
              <SettingsSwitch title={label} checked={limit.constrained} onChange={constrained => onGoalPolicyChange({
                dimensions: { [dimension]: constrained ? getDefaultGoalBudgetDimension(dimension) : { constrained: false } },
              })} />
              {limit.constrained && (
                <div className="settings-fields" role="group" aria-label={label}>
                  <SettingsField label={unit ? `Value (${unit})` : 'Value'} htmlFor={`goal-limit-${dimension}`}>
                    <NumberField
                      id={`goal-limit-${dimension}`}
                      min={dimension === 'financial' ? '0.01' : '1'}
                      step={dimension === 'financial' ? '0.01' : '1'}
                      value={limit.value}
                      isValid={value => Number.isFinite(value) && value > 0 && (dimension === 'financial' || Number.isInteger(value))}
                      error={dimension === 'financial' ? 'Enter a positive amount.' : 'Enter a positive whole number.'}
                      onChange={value => onGoalPolicyChange({ dimensions: { [dimension]: { ...limit, value } } })}
                    />
                  </SettingsField>
                  <SettingsField label="Allocation mode" htmlFor={`goal-mode-${dimension}`}>
                    <Select value={limit.mode} onValueChange={mode => onGoalPolicyChange({ dimensions: { [dimension]: { ...limit, mode: mode as GoalPolicyBudgetMode } } })}>
                      <SelectTrigger id={`goal-mode-${dimension}`}><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="hard-cap">Hard cap</SelectItem>
                        <SelectItem value="goal-pool">Goal pool</SelectItem>
                        <SelectItem value="approval-required">Approval required</SelectItem>
                      </SelectContent>
                    </Select>
                  </SettingsField>
                </div>
              )}
            </div>
          );
        })}
      </SettingsCard>

      <SettingsCard tone="plain" actions={(
        <>
          <Button type="button" variant="tertiary" onClick={() => { void onExportGoalPolicyBackup(); }}>Back up</Button>
          <FileButton label="Policy backup" onFile={onImportGoalPolicyBackup}>Restore</FileButton>
          <Button type="button" variant="tertiary" onClick={onResetGoalPolicy}>Reset to defaults</Button>
        </>
      )}>
        <SettingsSwitch
          title="Agent graph mutation"
          description="Require confirmation before an agent changes the Goal graph."
          checked={goalPolicy.agentMutationConfirmation === 'required'}
          onChange={required => onGoalPolicyChange({ agentMutationConfirmation: required ? 'required' : 'allowed' })}
        />
        <p className="omvra-hint">Dynamic rollover returns unused cycle budget to the parent Goal pool. The buttons below back up, restore or reset this whole policy.</p>
      </SettingsCard>
    </SettingsPage>
  );
}
