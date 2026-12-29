import { NumberField, SettingsCard, SettingsField, SettingsIntro, SettingsSwitch } from '../../../src/app/components/settings/SettingsLayout';
import { StoryCursor, useStoryClock } from '../../../src/app/components/onboarding/story';
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '../../../src/app/components/ui/select';
import { getDefaultGoalBudgetDimension, type GoalPolicyDimension } from '../../../src/app/utils/goalPolicy.ts';
import { noop, type SceneProps, type SceneSpec } from './parts';

/* ───────────── Limits: a workflow gets a budget before its agents start ───────────── */

// The app's own limits, with the values it starts with.
const GROUPS: Array<{ title: string; description: string; limits: Array<[GoalPolicyDimension, string, string]> }> = [
  { title: 'Omvra stops these', description: 'Omvra refuses anything over these limits. To go on, raise the limit or reset the run.', limits: [['retries', 'Retries', 'Limit']] },
  { title: 'The agent keeps to these', description: 'Omvra gives the agent these limits with the work. It doesn’t measure them, so it can’t stop an agent that goes over.', limits: [['financial', 'Cost', 'Limit (USD)'], ['tokens', 'Tokens', 'Limit (tokens)']] },
];
const SWITCH = 1500;

function LimitsScene({ playKey, freezeAt, narrow }: SceneProps) {
  const t = useStoryClock(playKey, 3000, freezeAt);
  const width = narrow ? 340 : 540, height = narrow ? 676 : 620, switchY = narrow ? 215 : 189;
  return (
    <div className="omvra-site-stage">
      <div className="omvra-scene-surface omvra-site-lift omvra-site-limits absolute flex flex-col gap-2 p-2 pt-4" style={{ left: 0, top: 0, width, height }}>
        <SettingsIntro title="Limits for every workflow" description="A workflow can set stricter limits of its own, but never looser ones." />
        {GROUPS.map(group => (
          <SettingsCard key={group.title} title={group.title} description={group.description}>
            {group.limits.map(([dimension, title, label]) => {
              const limit = getDefaultGoalBudgetDimension(dimension);
              const isOn = dimension !== 'retries' || t >= SWITCH;
              return (
                <div key={dimension} className="grid gap-2">
                  <SettingsSwitch title={title} description={dimension === 'retries' ? 'Starting again after a failed run counts too.' : undefined} checked={isOn} onChange={noop} />
                  {limit.constrained && (
                    <div className="settings-fields" style={{ ...(narrow ? { gridTemplateColumns: '2fr 3fr' } : {}), visibility: isOn ? undefined : 'hidden' }}>
                      <SettingsField label={label} htmlFor={`site-limit-${dimension}`}><NumberField id={`site-limit-${dimension}`} value={limit.value} isValid={() => true} error="" onChange={noop} /></SettingsField>
                      {dimension !== 'retries' && (
                        <SettingsField label="When it’s reached" htmlFor={`site-mode-${dimension}`}>
                          <Select value={limit.mode}><SelectTrigger id={`site-mode-${dimension}`}><SelectValue /></SelectTrigger><SelectContent><SelectItem value="hard-cap">Stop at the limit</SelectItem></SelectContent></Select>
                        </SettingsField>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </SettingsCard>
        ))}
      </div>
      <StoryCursor t={t} keys={[[400, width / 2, 380], [SWITCH - 60, width - 41, switchY, true], [SWITCH + 400, width - 41, switchY]]} />
    </div>
  );
}
export const limits: SceneSpec = { Scene: LimitsScene, wide: [540, 620], narrow: [340, 676], maxScale: 1.1 };
