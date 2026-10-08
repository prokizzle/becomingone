/**
 * Whether launch goes to onboarding or straight into the tabs (BOI-33).
 *
 * The app's start path `/` matches `app/(tabs)/index.tsx`: route groups add nothing to the URL,
 * and the root layout's `unstable_settings.initialRouteName = 'onboarding'` only places
 * onboarding beneath the matched route in the Stack history. Nothing used to send anyone to
 * onboarding, so every launch (not only a reinstall) opened Today, and the Welcome screen's
 * "I already have an account" link was unreachable. The tabs layout now asks this gate first.
 *
 * The flag lives in AsyncStorage, which iOS and Android delete on uninstall, so a reinstall shows
 * onboarding again. The Supabase session lives there too (src/supabase/config.ts), so nothing
 * survives in the Keychain on the Supabase path; Firebase's user does, and a permanent one counts
 * as onboarded below. A returning signed-in user is never forced through onboarding: a permanent
 * account with no flag counts as onboarded.
 *
 * Pure: storage, the account check and the reporter are injected.
 */

export const ONBOARDING_COMPLETE_KEY = 'becomingone.onboarding-complete.v1';

export type LaunchRoute = 'onboarding' | 'tabs';

export function decideLaunchRoute(input: { completed: boolean; hasPermanentAccount: boolean }): LaunchRoute {
  return input.completed || input.hasPermanentAccount ? 'tabs' : 'onboarding';
}

export interface FlagStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
}

export type GateFailureStage = 'read' | 'write' | 'account';

export interface OnboardingGateDeps {
  storage: FlagStorage;
  /** True when the live session belongs to an Apple or Google account rather than an anonymous one. */
  hasPermanentAccount: () => Promise<boolean>;
  report: (error: unknown, stage: GateFailureStage) => void;
}

export interface OnboardingGate {
  /** 'tabs' once this launch has let the user in, so a remounted tabs layout renders at once; else null. */
  cachedRoute(): LaunchRoute | null;
  /** Never rejects: a failed read counts as "not onboarded", a failed account check as anonymous. */
  resolveLaunchRoute(): Promise<LaunchRoute>;
  /** Records that onboarding finished. Never throws; this launch remembers it even if the write fails. */
  markComplete(): Promise<void>;
}

export function createOnboardingGate(deps: OnboardingGateDeps): OnboardingGate {
  // Remembered for this launch, so the tabs mounted right after onboarding never re-read storage
  // and a user already let in is never sent back to onboarding by a later remount.
  let enteredThisLaunch = false;

  const readFlag = async (): Promise<boolean> => {
    try {
      return (await deps.storage.getItem(ONBOARDING_COMPLETE_KEY)) !== null;
    } catch (err) {
      deps.report(err, 'read');
      return false;
    }
  };

  const readAccount = async (): Promise<boolean> => {
    try {
      return await deps.hasPermanentAccount();
    } catch (err) {
      deps.report(err, 'account');
      return false;
    }
  };

  return {
    cachedRoute() {
      return enteredThisLaunch ? 'tabs' : null;
    },
    async resolveLaunchRoute() {
      if (enteredThisLaunch) return 'tabs';
      const route = (await readFlag())
        ? 'tabs'
        : decideLaunchRoute({ completed: false, hasPermanentAccount: await readAccount() });
      if (route === 'tabs') enteredThisLaunch = true;
      return route;
    },
    async markComplete() {
      enteredThisLaunch = true;
      try {
        await deps.storage.setItem(ONBOARDING_COMPLETE_KEY, '1');
      } catch (err) {
        deps.report(err, 'write');
      }
    },
  };
}
