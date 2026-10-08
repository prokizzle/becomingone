import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Sentry from '@sentry/react-native';
import { Platform } from 'react-native';

import { BECOMINGONE_BIND_ENABLED, bindAppFor, catalogOf, type SignInBindSite } from './catalogBind';
import { IS_SHANKS_CATALOG, USE_SUPABASE, onAnonymousSessionMinted, supabase } from './config';
import { createLaunchBinder, type EnsureBound, type LaunchBindResult } from './launchBind';
import {
  createSessionBinder,
  type BindableSession,
  type BindApp,
  type BindEvidence,
  type BindOutcome,
  type BindReporter,
  type SessionBinder,
} from './sessionBind';
import { isSignInActive } from './signInActivity';

/**
 * The session bind's production wiring: Shanks to app=shanks (GOO-1009), BecomingOne to
 * app=becomingone (BOI-24). Rules live in sessionBind.ts and launchBind.ts, and the choice of app
 * in catalogBind.ts; this binds them to supabase-js, Sentry, AsyncStorage and Platform.OS.
 *
 * Three entry points, none of which throws and none of which may be called from an
 * onAuthStateChange callback (see sessionBind.ts):
 *   - the anonymous-mint listener registered with config.ts below: ensureSupabaseAuth calls it with
 *     the session signInAnonymously just minted (asserted bind, no token), at first launch and
 *     after a sign-out;
 *   - ensureAppSessionBound: ensure-bound on launch, from startLaunchAuth;
 *   - bindAppSignIn: after an Apple/Google linkIdentity or its signInWithIdToken switch, through
 *     signInBind.ts.
 *
 * A build that binds nothing (BecomingOne with BECOMINGONE_BIND_ENABLED off, or on the Firebase
 * path) registers no listener and answers 'not-bound' without touching supabase-js.
 *
 * Reports carry only fixed-vocabulary tags. Shanks has no Sentry.init of its own (BOI-25), so its
 * reports are no-ops there today.
 */

/** The app this build binds to, or null. */
export const BUILD_BIND_APP: BindApp | null = bindAppFor(catalogOf(IS_SHANKS_CATALOG), {
  useSupabase: USE_SUPABASE,
  becomingOneEnabled: BECOMINGONE_BIND_ENABLED,
});

export type NotBound = 'not-bound';

const reporter: BindReporter = {
  breadcrumb: (message, data, level) => Sentry.addBreadcrumb({ category: 'auth', message, level, data }),
  message: (message, level, tags) => {
    Sentry.captureMessage(message, { level, tags });
  },
  // A fresh Error: a FunctionsHttpError carries the Response, and its message could echo a request.
  exception: (message, tags) => {
    Sentry.captureException(new Error(message), { tags });
  },
};

function createBinders(app: BindApp): { binder: SessionBinder; ensureBound: EnsureBound } {
  const binder = createSessionBinder({
    app,
    platform: Platform.OS,
    client: {
      invoke: (name, options) => supabase.functions.invoke(name, options),
      getSession: async () => (await supabase.auth.getSession()).data.session,
      refreshSession: async () => ({ error: (await supabase.auth.refreshSession()).error }),
    },
    reporter,
    isSignInActive,
  });
  const ensureBound = createLaunchBinder({
    app,
    getSession: async () => (await supabase.auth.getSession()).data.session,
    isSignInActive,
    // The marker is not a secret, so it lives in AsyncStorage.
    readMarker: async (key) => {
      try {
        return (await AsyncStorage.getItem(key)) !== null;
      } catch {
        return false;
      }
    },
    writeMarker: async (key) => {
      try {
        await AsyncStorage.setItem(key, '1');
      } catch {
        reporter.breadcrumb('bind marker not saved', {}, 'warning');
      }
    },
    bind: (session, site) => binder.bindAndRefresh(session, null, site),
    breadcrumb: (message) => reporter.breadcrumb(message, {}, 'warning'),
  });
  return { binder, ensureBound };
}

const binders = BUILD_BIND_APP ? createBinders(BUILD_BIND_APP) : null;

/** Ensure-bound on launch: binds the live session if it is anonymous and unbound. Never throws. */
export function ensureAppSessionBound(): Promise<LaunchBindResult | NotBound> {
  if (!binders) return Promise.resolve('not-bound');
  return binders.ensureBound();
}

/**
 * Binds the session a sign-in just minted, with that sign-in's id_token (and an Apple sign-in's RAW
 * nonce), then starts a refresh so the next access token carries the app claim. Never throws; a
 * refusal (a 403 such as token_wrong_azp) resolves 'refused' and leaves the sign-in signed in.
 */
export function bindAppSignIn(
  session: BindableSession | null | undefined,
  evidence: BindEvidence,
  site: SignInBindSite,
): Promise<BindOutcome | NotBound> {
  if (!binders) return Promise.resolve('not-bound');
  return binders.binder.bindAndRefresh(session, evidence, site);
}

if (binders) {
  const { ensureBound } = binders;
  onAnonymousSessionMinted((session) => {
    void ensureBound(session);
  });
}
