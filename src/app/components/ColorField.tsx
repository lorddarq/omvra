import { ChevronsUpDown } from 'lucide-react';

/** Returns a six-digit hex color, or null when the value is not one. */
export function normalizeHexColor(value: string): string | null {
  const match = /^#?([\da-f]{3}|[\da-f]{6})$/i.exec(value.trim());
  if (!match) return null;
  const digits = match[1].length === 3 ? [...match[1]].map(digit => digit + digit).join('') : match[1];
  return `#${digits.toUpperCase()}`;
}

interface ColorFieldProps {
  id?: string;
  label: string;
  value: string;
  fallback: string;
  onChange: (value: string) => void;
}

export function ColorField({ id, label, value, fallback, onChange }: ColorFieldProps) {
  const color = normalizeHexColor(value) ?? fallback;
  return (
    <span className="omvra-field relative inline-flex w-[72px] shrink-0 items-center justify-between focus-within:shadow-[var(--omvra-focus-ring)]">
      <input
        id={id}
        type="color"
        value={color}
        onChange={event => onChange(event.target.value)}
        className="absolute inset-0 size-full cursor-pointer opacity-0"
        aria-label={label}
      />
      <span aria-hidden="true" className="size-6 rounded-md" style={{ backgroundColor: color }} />
      <ChevronsUpDown className="size-3.5 text-[var(--omvra-color-icon-default)]" aria-hidden="true" />
    </span>
  );
}
