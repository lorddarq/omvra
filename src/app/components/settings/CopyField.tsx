import { FilesCopyIcon } from '../icons/FilesCopyIcon';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { useCopy } from './useCopy';

interface CopyFieldProps {
  id: string;
  label: string;
  value: string;
  /** What to copy, when the field shows it on one line. */
  copyValue?: string;
  /** Without it, the text can only be read and copied. */
  onChange?: (value: string) => void;
}

export function CopyField({ id, label, value, copyValue = value, onChange }: CopyFieldProps) {
  const [copied, copy] = useCopy();
  return (
    <div className="relative">
      <Input id={id} value={value} readOnly={!onChange} spellCheck={false} className="settings-copy-field" onChange={event => onChange?.(event.target.value)} />
      <Button type="button" variant="ghost" size="icon" className="settings-copy-button" aria-label={copied ? 'Copied' : `Copy ${label}`} title={copied ? 'Copied' : 'Copy'} onClick={() => { void copy(copyValue); }}>
        <FilesCopyIcon className="size-4" />
      </Button>
    </div>
  );
}
