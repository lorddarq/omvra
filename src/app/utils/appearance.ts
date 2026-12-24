export type Appearance = 'light' | 'dark' | 'system';

export const APPEARANCE_OPTIONS: Array<{ value: Appearance; label: string }> = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
  { value: 'system', label: 'Same as this computer' },
];

export function sanitizeAppearance(value: unknown): Appearance {
  return value === 'dark' || value === 'system' ? value : 'light';
}

/**
 * Electron turns the saved choice into the window's color scheme before the page loads
 * (see electron/services/appearance.cjs). This keeps the `dark` class in step with it.
 */
export function followWindowAppearance(): () => void {
  // A plain browser tab has no saved choice, so it stays light.
  if (!window.electron) return () => {};
  const scheme = window.matchMedia('(prefers-color-scheme: dark)');
  const apply = () => document.documentElement.classList.toggle('dark', scheme.matches);
  apply();
  scheme.addEventListener('change', apply);
  return () => scheme.removeEventListener('change', apply);
}
