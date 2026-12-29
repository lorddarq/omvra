import { NumberField, SettingsCard, SettingsField, SettingsIntro, SettingsSwitch } from '../../../src/app/components/settings/SettingsLayout';
import { StoryCursor, useStoryClock } from '../../../src/app/components/onboarding/story';
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '../../../src/app/components/ui/select';
import { getDefaultGoalBudgetDimension, type GoalPolicyDimension } from '../../../src/app/utils/goalPolicy.ts';
import { noop, type SceneProps, type SceneSpec } from './parts';

/* ───────────── Limits: a workflow gets a budget before its agents start ───────────── */

// The app's own limits, with the values it starts with.
const LIMITS: Array<[GoalPolicyDimension, string, string]> = [['financial', 'Cost', 'Limit (USD)'], ['tokens', 'Tokens', 'Limit (tokens)'], ['retries', 'Retries', 'Limit']];
const SWITCH = 1500;

function LimitsScene({ playKey, freezeAt, narrow }: SceneProps) {
  const t = useStoryClock(playKey, 3000, freezeAt);
  const width = narrow ? 340 : 540, height = narrow ? 430 : 412;
  return (
    <div className="omvra-site-stage">
      <div className="omvra-scene-surface omvra-site-lift absolute flex flex-col gap-4 p-4" style={{ left: 0, top: 0, width, height }}>
        <SettingsIntro title="Limits for every workflow" description="A workflow can set stricter limits of its own, but never looser ones." />
        <SettingsCard>
          {LIMITS.map(([dimension, title, label]) => {
            const limit = getDefaultGoalBudgetDimension(dimension);
            const isOn = dimension !== 'retries' || t >= SWITCH;
            return (
              <div key={dimension} className="grid gap-2">
                <SettingsSwitch title={title} checked={isOn} onChange={noop} />
                {isOn && limit.constrained && (
                  <div className="settings-fields" style={narrow ? { gridTemplateColumns: '2fr 3fr' } : undefined}>
                    <SettingsField label={label} htmlFor={`site-limit-${dimension}`}><NumberField id={`site-limit-${dimension}`} value={limit.value} isValid={() => true} error="" onChange={noop} /></SettingsField>
                    <SettingsField label="When it’s reached" htmlFor={`site-mode-${dimension}`}>
                      <Select value={limit.mode}><SelectTrigger id={`site-mode-${dimension}`}><SelectValue /></SelectTrigger><SelectContent><SelectItem value="hard-cap">Stop at the limit</SelectItem></SelectContent></Select>
                    </SettingsField>
                  </div>
                )}
              </div>
            );
          })}
        </SettingsCard>
      </div>
      <StoryCursor t={t} keys={[[400, width / 2, 380], [SWITCH - 60, width - 49, 306, true], [SWITCH + 400, width - 49, 306]]} />
    </div>
  );
}
export const limits: SceneSpec = { Scene: LimitsScene, wide: [540, 412], narrow: [340, 430], maxScale: 1.1 };
