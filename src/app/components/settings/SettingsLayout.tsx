import { useEffect, useId, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Label } from '../ui/label';
import { Switch } from '../ui/switch';

/** Title and one line of explanation, at the top of a page or of a second part of it. */
export function SettingsIntro({ title, description }: { title: string; description?: string }) {
  return (
    <header className="settings-intro">
      <h3>{title}</h3>
      {description && <p>{description}</p>}
    </header>
  );
}

export function SettingsPage({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return (
    <div className="settings-page">
      <SettingsIntro title={title} description={description} />
      {children}
    </div>
  );
}

interface SettingsCardProps {
  title?: string;
  description?: ReactNode;
  /** Plain is a white card for one switch or a row of actions. Muted groups fields and facts. */
  tone?: 'muted' | 'plain';
  /** Sits next to the title: a switch or one button. */
  control?: ReactNode;
  children?: ReactNode;
  /** A row of buttons at the bottom right. */
  actions?: ReactNode;
}

export function SettingsCard({ title, description, tone = 'muted', control, children, actions }: SettingsCardProps) {
  const titleId = useId();
  return (
    <section className="settings-card" data-tone={tone} aria-labelledby={title ? titleId : undefined}>
      {title && (
        <div className="settings-card-heading">
          <div className="min-w-0 flex-1">
            <h4 id={titleId}>{title}</h4>
            {description && <p>{description}</p>}
          </div>
          {control}
        </div>
      )}
      {children}
      {actions && <div className="settings-actions">{actions}</div>}
    </section>
  );
}

interface SettingsSwitchProps {
  title: string;
  description?: ReactNode;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
}

/** One option that is on or off. The whole title is its label. */
export function SettingsSwitch({ title, description, checked, disabled, onChange }: SettingsSwitchProps) {
  const id = useId();
  return (
    <div className="settings-card-heading">
      <div className="min-w-0 flex-1">
        <label htmlFor={id}>{title}</label>
        {description && <p id={`${id}-hint`}>{description}</p>}
      </div>
      <Switch id={id} aria-describedby={description ? `${id}-hint` : undefined} checked={checked} disabled={disabled} onCheckedChange={onChange} />
    </div>
  );
}

export function SettingsField({ label, htmlFor, hint, children }: { label: string; htmlFor: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <div className="settings-field">
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
      {hint && <p className="omvra-hint">{hint}</p>}
    </div>
  );
}

/** Facts that can only be read. */
export function SettingsFacts({ facts }: { facts: Array<[label: string, value: ReactNode]> }) {
  return (
    <dl className="settings-facts">
      {facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
    </dl>
  );
}

export function SettingsFigures({ figures }: { figures: Array<[label: string, value: ReactNode]> }) {
  return (
    <dl className="settings-figures">
      {figures.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
    </dl>
  );
}

export function SettingsEmpty({ icon, title, description }: { icon: ReactNode; title: string; description: string }) {
  return (
    <div className="settings-empty">
      {icon}
      <p>{title}</p>
      <p>{description}</p>
    </div>
  );
}

/** Keeps what is typed while it is not valid yet, and saves only valid numbers. */
export function NumberField({ value, isValid, error, onChange, ...props }: Omit<ComponentProps<'input'>, 'value' | 'onChange'> & {
  value: number;
  isValid: (value: number) => boolean;
  error: string;
  onChange: (value: number) => void;
}) {
  const [text, setText] = useState(String(value));
  const errorId = useId();
  useEffect(() => { setText(current => (Number(current) === value && current.trim() ? current : String(value))); }, [value]);
  const problem = !text.trim() || !isValid(Number(text));
  return (
    <>
      <Input
        {...props}
        type="number"
        value={text}
        aria-invalid={problem || undefined}
        aria-describedby={problem ? errorId : undefined}
        onChange={event => {
          setText(event.target.value);
          const next = event.target.valueAsNumber;
          if (isValid(next)) onChange(next);
        }}
        onBlur={() => { if (problem) setText(String(value)); }}
      />
      {problem && <p id={errorId} role="alert" className="settings-error">{error}</p>}
    </>
  );
}

/** A button that opens the file picker. */
export function FileButton({ label, onFile, children }: { label: string; onFile: (file: File) => void; children: ReactNode }) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <Button type="button" variant="tertiary" onClick={() => input.current?.click()}>{children}</Button>
      <input
        ref={input}
        type="file"
        accept=".json,application/json"
        className="hidden"
        aria-label={label}
        onChange={event => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file) onFile(file);
        }}
      />
    </>
  );
}
