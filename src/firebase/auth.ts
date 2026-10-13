// Anonymous-auth bootstrap for BO Expo.
//
// Calls into @react-native-firebase/auth on the Firebase path. Matches the SimpleRituals
// pattern: anonymous sign-in on first launch, uid persists across
// relaunches via the SDK's keychain-backed token storage.

import { useEffect, useState } from 'react';
import { getAuth, signInAnonymously, onAuthStateChanged } from '@react-native-firebase/auth';
import { USE_SUPABASE, supabase } from '../supabase/config';
import { ensureSupabaseAuth } from '../supabase/auth';

type User = NonNullable<ReturnType<typeof getAuth>['currentUser']>;

// Both meditation apps are anonymous-only (SAT-139, BOI-42): there is no Apple or Google sign-in.
//
// Each public entry point below branches on USE_SUPABASE. When the flag is off the Firebase
// implementation runs. The only field the rest of the app ever reads off the returned user is
// `.uid`, so the Supabase branches return a minimal `{ uid }` cast to the Firebase user type.

let signInPromise: Promise<User> | null = null;

/**
 * Ensures the app has a Firebase user. Returns the existing user if
 * already signed in, otherwise creates an anonymous one. Subsequent
 * calls during the same launch return the same in-flight promise so
 * we never trigger two concurrent sign-ins.
 */
export function ensureAnonymousAuth(): Promise<User> {
  if (USE_SUPABASE) {
    // The only consumer (app/_layout.tsx) ignores the return value, but keep
    // the type correct: every reader downstream uses only `.uid`.
    return ensureSupabaseAuth().then(
      (uid) => ({ uid }) as unknown as User,
    );
  }

  const current = getAuth().currentUser;
  if (current) return Promise.resolve(current);

  if (!signInPromise) {
    signInPromise = signInAnonymously(getAuth())
      .then((cred) => cred.user)
      .catch((err) => {
        // Reset the promise on failure so the next call can retry
        // instead of permanently re-throwing the cached rejection.
        signInPromise = null;
        throw err;
      });
    // Successful resolves intentionally keep the promise cached for
    // the session — `getAuth().currentUser` is updated asynchronously
    // after sign-in resolves, so clearing the cache too early lets a
    // concurrent caller observe `currentUser === null` + cleared
    // promise and trigger a second signInAnonymously.
  }

  return signInPromise;
}

/**
 * Subscribes to auth state changes and returns the current user (or
 * null while sign-in is in flight / has failed). Triggers the
 * anonymous bootstrap on first mount.
 */
export function useAuthUser(): User | null {
  const [user, setUser] = useState<User | null>(() =>
    USE_SUPABASE ? null : getAuth().currentUser,
  );

  useEffect(() => {
    let cancelled = false;

    // Trigger the anonymous bootstrap on first mount (routes to Supabase or
    // Firebase via the ensureAnonymousAuth branch above).
    ensureAnonymousAuth().catch(() => {
      // Surface as null user; callers fall back to a signed-out UI.
    });

    if (USE_SUPABASE) {
      const {
        data: { subscription },
      } = supabase.auth.onAuthStateChange((_event, session) => {
        if (cancelled) return;
        const uid = session?.user?.id;
        setUser(uid ? (({ uid }) as unknown as User) : null);
      });
      return () => {
        cancelled = true;
        subscription.unsubscribe();
      };
    }

    const unsubscribe = onAuthStateChanged(getAuth(), (next) => {
      if (!cancelled) setUser(next);
    });

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, []);

  return user;
}

/**
 * True when the live session belongs to a permanent account rather than an anonymous one (BOI-33:
 * such a user is never forced through onboarding). The apps no longer sign anyone in (BOI-42), so
 * only an account from an earlier test build can be permanent. Reads local state only; no network.
 */
export async function hasPermanentAccount(): Promise<boolean> {
  if (USE_SUPABASE) {
    const { data, error } = await supabase.auth.getSession();
    if (error) throw error;
    return data.session?.user.is_anonymous === false;
  }
  const current = getAuth().currentUser;
  return current != null && !current.isAnonymous;
}
