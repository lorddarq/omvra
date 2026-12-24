import { APPEARANCE_OPTIONS, type Appearance } from '../../utils/appearance';
import type { MarkdownAppearance } from '../../utils/markdownAppearance';
import { useWorkspaceSelector } from '../../store/workspaceStore.tsx';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { NativeSelect } from '../ui/native-select';
import { SettingsCard, SettingsField, SettingsPage, SettingsSwitch } from './SettingsLayout';

interface GeneralSettingsProps {
  appearance: Appearance;
  condensedUI: boolean;
  customScrollbarsEnabled: boolean;
  markdownAppearance: MarkdownAppearance;
  onAppearanceChange: (appearance: Appearance) => void;
  onCondensedUIChange: (enabled: boolean) => void;
  onCustomScrollbarsEnabledChange: (enabled: boolean) => void;
  onMarkdownAppearanceChange: (updates: Partial<MarkdownAppearance>) => void;
}

type MarkdownField = [key: keyof MarkdownAppearance, label: string];

/** One row of fields per list. */
const MARKDOWN_GROUPS: Array<{ title: string; rows: MarkdownField[][] }> = [
  { title: 'Spacing', rows: [
    [['blockSpacing', 'Block spacing'], ['listBlockSpacing', 'List block spacing']],
    [['listItemSpacing', 'List item spacing'], ['codeBlockSpacing', 'Code spacing']],
  ] },
  { title: 'Indentation', rows: [[['listIndent', 'List indent'], ['taskIndent', 'Checklist indent']]] },
  { title: 'Code - Inline', rows: [
    [['inlineCodePaddingX', 'Padding - X'], ['inlineCodePaddingY', 'Padding - Y']],
    [['inlineCodeMarginX', 'Margin - X'], ['inlineCodeMarginY', 'Margin - Y']],
    [['inlineCodeRadius', 'Radius'], ['inlineCodeBg', 'Background'], ['inlineCodeColor', 'Code text']],
  ] },
  { title: 'Code - Block', rows: [
    [['preformattedPaddingX', 'Padding - X'], ['preformattedPaddingY', 'Padding - Y']],
    [['preformattedRadius', 'Radius'], ['preformattedBg', 'Background'], ['preformattedColor', 'Code text']],
  ] },
];
const COLOR_FIELDS = new Set<keyof MarkdownAppearance>(['inlineCodeBg', 'inlineCodeColor', 'preformattedBg', 'preformattedColor']);

export function GeneralSettings({
  appearance, condensedUI, customScrollbarsEnabled, markdownAppearance,
  onAppearanceChange, onCondensedUIChange, onCustomScrollbarsEnabledChange, onMarkdownAppearanceChange,
}: GeneralSettingsProps) {
  const performanceLoggingEnabled = useWorkspaceSelector(state => state.preferences.performanceLoggingEnabled);
  const setPerformanceLoggingEnabled = useWorkspaceSelector(state => state.setPerformanceLoggingEnabled);
  return (
    <SettingsPage title="General preferences" description="Workspace-wide appearance and behavior preferences">
      <SettingsCard tone="plain" actions={(
        <>
          <Button type="button" variant="tertiary" onClick={() => { void window.electron?.performance?.openLogsFolder(); }}>Open logs</Button>
          <Button type="button" variant="destructive-subtle" onClick={() => { void window.electron?.performance?.clearLogs(); }}>Clear logs</Button>
        </>
      )}>
        <div className="settings-switches">
          <div className="settings-card-heading">
            <div className="min-w-0 flex-1">
              <label htmlFor="appearance">Appearance</label>
              <p>Choose light or dark colors, or follow this computer&apos;s setting.</p>
            </div>
            <NativeSelect id="appearance" className="w-fit" value={appearance} onChange={event => onAppearanceChange(event.target.value as Appearance)}>
              {APPEARANCE_OPTIONS.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
            </NativeSelect>
          </div>
          <SettingsSwitch title="Condensed UI" description="Use icon-only navigation and shorter filter controls across the workspace." checked={condensedUI} onChange={onCondensedUIChange} />
          <SettingsSwitch title="Custom horizontal scrollbars" description="Use Omvra’s persistent scrollbar in Timeline and Milestones. Disable to use Chromium’s standard scrollbar." checked={customScrollbarsEnabled} onChange={onCustomScrollbarsEnabledChange} />
          <SettingsSwitch title="Performance logging" description="Write private timing-only diagnostics to a local file for this and future app runs." checked={performanceLoggingEnabled} onChange={setPerformanceLoggingEnabled} />
        </div>
      </SettingsCard>

      <SettingsCard title="Markdown appearance" description="Control how markdown content renders in task descriptions. These settings persist with your workspace backup.">
        {MARKDOWN_GROUPS.map(group => (
          <div key={group.title} role="group" aria-label={group.title} className="grid gap-3">
            <h5>{group.title}</h5>
            {group.rows.map(row => (
              <div key={row[0][0]} className="settings-fields" style={{ '--settings-columns': row.length } as React.CSSProperties}>
                {row.map(([key, label]) => {
                  const id = `markdown-${key}`;
                  const change = (value: string) => onMarkdownAppearanceChange({ [key]: value });
                  return (
                    <SettingsField key={key} label={label} htmlFor={id}>
                      {COLOR_FIELDS.has(key)
                        ? <ColorField id={id} label={label} value={markdownAppearance[key]} onChange={change} />
                        : <Input id={id} value={markdownAppearance[key]} onChange={event => change(event.target.value)} />}
                    </SettingsField>
                  );
                })}
              </div>
            ))}
          </div>
        ))}
      </SettingsCard>
    </SettingsPage>
  );
}

function ColorField({ id, label, value, onChange }: { id: string; label: string; value: string; onChange: (value: string) => void }) {
  const hex = /^#[0-9a-f]{6}/i.exec(value.trim())?.[0] ?? '#000000';
  return (
    <div className="omvra-field settings-color">
      <input type="color" aria-label={`Pick a color for ${label}`} value={hex} onChange={event => onChange(event.target.value)} />
      <input id={id} type="text" spellCheck={false} value={value} onChange={event => onChange(event.target.value)} />
    </div>
  );
}
