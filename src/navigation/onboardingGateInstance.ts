import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Sentry from '@sentry/react-native';

import { hasPermanentAccount } from '../firebase/auth';
import { createOnboardingGate } from '../state/onboardingGate';

/**
 * The app's one onboarding gate (BOI-33): the flag in AsyncStorage, the account check from the
 * flag-branched auth module, and failures reported to Sentry with fixed tags only.
 */
export const onboardingGate = createOnboardingGate({
  storage: {
    getItem: (key) => AsyncStorage.getItem(key),
    setItem: (key, value) => AsyncStorage.setItem(key, value),
  },
  hasPermanentAccount: () => hasPermanentAccount(),
  report: (error, stage) => {
    Sentry.captureException(error, { tags: { area: 'onboarding-gate', stage } });
  },
});

/** Called when onboarding ends, by signing in or by "explore first". Never throws. */
export function markOnboardingComplete(): Promise<void> {
  return onboardingGate.markComplete();
}
