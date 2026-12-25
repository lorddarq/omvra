import { getJSON, setJSON } from './storage.ts';

export const ONBOARDING_VERSION = 2;
const ONBOARDING_KEY = 'omvra.onboarding.v1';
/** Changes when What's new has something new to tell, so everyone sees it once more. It is not the version number of the app. */
export const WHATS_NEW_RELEASE = '2.2';
const WHATS_NEW_KEY = 'omvra.whatsNew.v1';

export type OnboardingStatus = 'completed' | 'dismissed';
export interface OnboardingRecord { version: number; status: OnboardingStatus; }
export interface WhatsNewRecord { release: string; }

/**
 * The window to open when Omvra starts. Someone without an onboarding record is new and gets the tour.
 * What's new comes after it, once: right away, or the next time when the tour led somewhere else.
 */
export async function getFirstWindow(): Promise<'onboarding' | 'whats-new' | null> {
  const onboarding = await getJSON<OnboardingRecord>(ONBOARDING_KEY, null);
  if (onboarding?.status !== 'completed' && onboarding?.status !== 'dismissed') return 'onboarding';
  return await isWhatsNewSeen() ? null : 'whats-new';
}

export async function isWhatsNewSeen(): Promise<boolean> {
  return (await getJSON<WhatsNewRecord>(WHATS_NEW_KEY, null))?.release === WHATS_NEW_RELEASE;
}

export function persistOnboardingStatus(status: OnboardingStatus): Promise<void> {
  return setJSON(ONBOARDING_KEY, { version: ONBOARDING_VERSION, status });
}

export function persistWhatsNewSeen(): Promise<void> {
  return setJSON(WHATS_NEW_KEY, { release: WHATS_NEW_RELEASE });
}
