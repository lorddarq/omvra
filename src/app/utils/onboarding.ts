import { getJSON, setJSON } from './storage.ts';

export const ONBOARDING_VERSION = 2;
const ONBOARDING_KEY = 'omvra.onboarding.v1';
/** The release that the What's new window describes. It is not the version number of the app. */
export const WHATS_NEW_RELEASE = '2.0';
const WHATS_NEW_KEY = 'omvra.whatsNew.v1';

export type OnboardingStatus = 'completed' | 'dismissed';
export interface OnboardingRecord { version: number; status: OnboardingStatus; }
export interface WhatsNewRecord { release: string; }

/**
 * The window to open when Omvra starts. Someone without an onboarding record is new and gets the tour.
 * Anyone else has used Omvra before, so they see What's new once. Nobody gets both.
 */
export async function getFirstWindow(): Promise<'onboarding' | 'whats-new' | null> {
  const [onboarding, whatsNew] = await Promise.all([
    getJSON<OnboardingRecord>(ONBOARDING_KEY, null),
    getJSON<WhatsNewRecord>(WHATS_NEW_KEY, null),
  ]);
  if (onboarding?.status !== 'completed' && onboarding?.status !== 'dismissed') return 'onboarding';
  return whatsNew?.release === WHATS_NEW_RELEASE ? null : 'whats-new';
}

export function persistOnboardingStatus(status: OnboardingStatus): Promise<void> {
  return setJSON(ONBOARDING_KEY, { version: ONBOARDING_VERSION, status });
}

export function persistWhatsNewSeen(): Promise<void> {
  return setJSON(WHATS_NEW_KEY, { release: WHATS_NEW_RELEASE });
}
