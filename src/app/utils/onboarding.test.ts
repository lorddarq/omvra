import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { getFirstWindow, isWhatsNewSeen, persistOnboardingStatus, persistWhatsNewSeen } from './onboarding.ts';

const utilsDirectory = dirname(fileURLToPath(import.meta.url));

test('UI store exposes the first-task callback consumed by both onboarding entry points', () => {
  const store = readFileSync(resolve(utilsDirectory, '../store/uiLayoutStore.tsx'), 'utf8');
  assert.match(store, /handleAddTaskFromOnboarding:\s*dialogs\.handleAddTaskFromOnboarding/);
  const shell = readFileSync(resolve(utilsDirectory, '../hooks/useAppShell.ts'), 'utf8');
  assert.match(shell, /onAddTask:\s*handleAddTaskFromOnboarding/);
});

function useEmptyStorage(entries: Record<string, unknown> = {}) {
  const values = new Map(Object.entries(entries).map(([key, value]) => [key, JSON.stringify(value)]));
  (globalThis as any).window = {
    localStorage: {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
    },
  };
  return values;
}

test('a new user gets the tour first, and What’s new once after it', async () => {
  const values = useEmptyStorage();
  assert.equal(await getFirstWindow(), 'onboarding');
  assert.equal(await getFirstWindow(), 'onboarding', 'an unfinished tour comes back');
  await persistOnboardingStatus('dismissed');
  assert.equal(await getFirstWindow(), 'whats-new');
  assert.equal(await isWhatsNewSeen(), false);
  await persistWhatsNewSeen();
  assert.equal(await getFirstWindow(), null);
  assert.equal(await isWhatsNewSeen(), true);
  assert.deepEqual(JSON.parse(values.get('omvra.onboarding.v1')!), { version: 2, status: 'dismissed' });
});

test('someone who updates sees What’s new once, whichever tour they had', async () => {
  for (const version of [1, 2]) {
    useEmptyStorage({ 'omvra.onboarding.v1': { version, status: 'completed' } });
    assert.equal(await getFirstWindow(), 'whats-new');
    await persistWhatsNewSeen();
    assert.equal(await getFirstWindow(), null);
  }
});

test('What’s new remembers the release it described', async () => {
  useEmptyStorage({ 'omvra.onboarding.v1': { version: 2, status: 'completed' }, 'omvra.whatsNew.v1': { release: '1.0' } });
  assert.equal(await getFirstWindow(), 'whats-new');
});

test('onboarding restores focus to a stable control when its opener was removed', () => {
  const source = readFileSync(resolve(utilsDirectory, '../components/onboarding/TourDialog.tsx'), 'utf8');

  assert.match(source, /previousFocus\?\.isConnected/);
  assert.match(source, /previousFocus !== document\.body/);
  assert.match(source, /requestAnimationFrame/);
  assert.match(source, /\.app-sidebar \[aria-label="Settings"\]/);
});
