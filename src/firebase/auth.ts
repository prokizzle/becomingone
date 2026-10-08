// Anonymous-auth bootstrap for BO Expo.
//
// Calls into @react-native-firebase/auth. Matches the SimpleRituals
// pattern: anonymous sign-in on first launch, uid persists across
// relaunches via the SDK's keychain-backed token storage.

import { useCallback, useEffect, useRef, useState } from 'react';
import { getAuth, signInAnonymously, onAuthStateChanged, onIdTokenChanged, linkWithCredential,
  signInWithCredential, signOut, AppleAuthProvider, GoogleAuthProvider } from '@react-native-firebase/auth';
import { NO_SESSION, describeFirebaseUser, describeSupabaseUser, type AccountState } from '../account/accountState';
import { revokeGoogleSignIn } from '../account/googleSignOut';
import { signOutToAnonymous, type SignOutResult } from '../account/signOut';
import { USE_SUPABASE, supabase } from '../supabase/config';
import {
  ensureSupabaseAuth,
  signInWithAppleSupabase,
  signInWithGoogleSupabase,
  signOutSupabase,
} from '../supabase/auth';

type User = NonNullable<ReturnType<typeof getAuth>['currentUser']>;
type AuthCredential = Parameters<typeof linkWithCredential>[1];

// NB: expo-apple-authentication / expo-crypto / google-signin are imported
// LAZILY inside the sign-in functions below. Importing them at module top level
// triggers a native-module require that throws under Jest, which would break
// every test that transitively imports this file.
//
// Importing ../supabase/auth at module top level is Jest-safe: its native
// modules are also lazy-imported inside its functions, so module-eval only
// pulls in ../supabase/config (which loads cleanly — see jest.setup.ts).
//
// Each public entry point below branches on USE_SUPABASE. When the flag is off
// the Firebase implementation runs. The only field the rest of
// the app ever reads off the returned user is `.uid`, so the Supabase branches
// return a minimal `{ uid }` cast to the Firebase user type.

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
 * True when the live session belongs to an Apple or Google account rather than an anonymous one
 * (BOI-33: such a user is never forced through onboarding). Reads local state only; no network.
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

// ── Account state and sign-out (BOI-33) ─────────────────────────────────────

/** The anonymous bootstrap useAccountState mounts share, and the mount that started it. */
let accountBootstrap: { promise: Promise<unknown>; startedBy: number } | null = null;
let accountMounts = 0;

/**
 * Joins the bootstrap in flight, or starts one owned by `mount`. A settled bootstrap is forgotten,
 * so a rejected one is never handed to a later mount.
 */
function joinAccountBootstrap(mount: number): { promise: Promise<unknown>; owned: boolean } {
  if (!accountBootstrap) {
    const promise = ensureAnonymousAuth().finally(() => {
      if (accountBootstrap?.promise === promise) accountBootstrap = null;
    });
    accountBootstrap = { promise, startedBy: mount };
  }
  return { promise: accountBootstrap.promise, owned: accountBootstrap.startedBy === mount };
}

/**
 * The account screen's state: loading, no-session, anonymous, or linked to Apple/Google. Follows
 * auth changes (Supabase's onAuthStateChange; Firebase's onIdTokenChanged, which also fires when a
 * credential is linked). `refresh` re-reads it, for right after a sign-in. `retry` starts an
 * anonymous session when there is none (ensureAnonymousAuth): while starting one keeps failing the
 * state is no-session, never an endless loading. Mounting tries once, which covers a launch whose
 * anonymous sign-in failed. Never calls Supabase from inside its auth callback.
 */
export function useAccountState(): { account: AccountState; refresh: () => void; retry: () => Promise<void> } {
  const [account, setAccount] = useState<AccountState>(() =>
    USE_SUPABASE ? describeSupabaseUser(null) : describeFirebaseUser(getAuth().currentUser),
  );
  // Starting a session failed and no user has arrived since. Only ever shown in place of loading.
  const [noSession, setNoSession] = useState(false);
  const mounted = useRef(true);

  const show = useCallback((next: AccountState) => {
    if (!mounted.current) return;
    setAccount(next);
    if (next.kind !== 'loading') setNoSession(false);
  }, []);

  const refresh = useCallback(() => {
    if (!USE_SUPABASE) {
      show(describeFirebaseUser(getAuth().currentUser));
      return;
    }
    supabase.auth
      .getSession()
      .then(({ data, error }) => {
        // auth-js can resolve a failed read with an error and no session: that is not "signed out".
        if (error) return;
        show(describeSupabaseUser(data.session?.user));
      })
      .catch(() => {
        // Keep the last state: the auth listener below still delivers the next change.
      });
  }, [show]);

  const retry = useCallback(async () => {
    setNoSession(false);
    try {
      await ensureAnonymousAuth();
    } catch {
      if (mounted.current) setNoSession(true);
      return;
    }
    refresh();
  }, [refresh]);

  useEffect(() => {
    mounted.current = true;
    // Scoped to this mount: a failure lands only while it is mounted, and only as no-session when this
    // mount started the attempt. One it merely joined (an earlier mount's, still in flight across a
    // remount) is retried with an attempt of its own instead.
    const mount = ++accountMounts;
    let active = true;
    const bootstrap = () => {
      const { promise, owned } = joinAccountBootstrap(mount);
      promise.catch(() => {
        if (!active) return;
        if (owned) setNoSession(true);
        else bootstrap();
      });
    };
    bootstrap();
    const stop = () => {
      active = false;
      mounted.current = false;
    };
    if (USE_SUPABASE) {
      const {
        data: { subscription },
      } = supabase.auth.onAuthStateChange((_event, session) => {
        show(describeSupabaseUser(session?.user));
      });
      return () => {
        stop();
        subscription.unsubscribe();
      };
    }
    const unsubscribe = onIdTokenChanged(getAuth(), (next) => show(describeFirebaseUser(next)));
    return () => {
      stop();
      unsubscribe();
    };
  }, [show]);

  return { account: noSession && account.kind === 'loading' ? NO_SESSION : account, refresh, retry };
}

/**
 * Signs out of the linked account and starts a fresh anonymous one, on either backend
 * (src/account/signOut.ts). Throws if the sign-out itself fails. `report` receives a failure to
 * start the new anonymous session, which the next launch retries.
 */
export function signOutAccount(report: (error: unknown) => void): Promise<SignOutResult> {
  if (USE_SUPABASE) return signOutSupabase(report);
  return signOutToAnonymous({
    revokeProvider: revokeGoogleSignIn,
    signOut: async () => {
      await signOut(getAuth());
      // The cached bootstrap promise holds the signed-out user; the next ensure must sign in afresh.
      signInPromise = null;
    },
    startAnonymousSession: () => ensureAnonymousAuth(),
    report,
  });
}

// ── Real sign-in (Apple + Google), upgrading the anonymous account ──────────
//
// Both providers build a Firebase credential and then `linkOrSignIn`, which
// links the credential to the existing anonymous user (preserving their
// reflections/progress). If that identity already owns an account, it falls
// back to signing into that account instead.

async function linkOrSignIn(
  credential: AuthCredential,
): Promise<User> {
  // Ensure the anonymous session exists before deciding link-vs-sign-in. If the
  // root-layout bootstrap is still in flight (or failed), currentUser would be
  // null and we'd create a fresh account — orphaning the anonymous user's data.
  const current = await ensureAnonymousAuth().catch(() => getAuth().currentUser);
  if (current?.isAnonymous) {
    try {
      const result = await linkWithCredential(current, credential);
      return result.user;
    } catch (err) {
      const code = (err as { code?: string }).code;
      // The identity is already attached to another account — sign into that
      // one instead (anonymous-only data is not carried over in this case).
      if (code === 'auth/credential-already-in-use' || code === 'auth/email-already-in-use') {
        const result = await signInWithCredential(getAuth(), credential);
        return result.user;
      }
      throw err;
    }
  }
  const result = await signInWithCredential(getAuth(), credential);
  return result.user;
}

/** Sign in with Apple → Firebase, linking to the anonymous user. */
export async function signInWithApple(): Promise<User> {
  if (USE_SUPABASE) {
    // handle(...) in app/onboarding/auth.tsx only awaits success/failure (and
    // reads `code` on a thrown cancel) — it never touches the returned user.
    await signInWithAppleSupabase();
    const uid = (await supabase.auth.getSession()).data.session?.user?.id ?? '';
    return { uid } as unknown as User;
  }

  const AppleAuthentication = await import('expo-apple-authentication');
  const Crypto = await import('expo-crypto');
  const rawNonceBytes = await Crypto.getRandomBytesAsync(32);
  const rawNonce = Array.from(rawNonceBytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  const hashedNonce = await Crypto.digestStringAsync(
    Crypto.CryptoDigestAlgorithm.SHA256,
    rawNonce,
  );
  const appleResult = await AppleAuthentication.signInAsync({
    requestedScopes: [
      AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
      AppleAuthentication.AppleAuthenticationScope.EMAIL,
    ],
    nonce: hashedNonce,
  });
  const identityToken = appleResult.identityToken;
  if (!identityToken) throw new Error('Apple sign-in returned no identity token');
  // Firebase verifies the token's hashed nonce against the raw nonce we pass.
  const credential = AppleAuthProvider.credential(identityToken, rawNonce);
  return linkOrSignIn(credential);
}

let googleConfigured = false;
async function ensureGoogleConfigured() {
  const { GoogleSignin } = await import('@react-native-google-signin/google-signin');
  if (!googleConfigured) {
    const Constants = (await import('expo-constants')).default;
    const webClientId = (Constants.expoConfig?.extra as { googleWebClientId?: string } | undefined)
      ?.googleWebClientId;
    if (!webClientId) {
      throw new Error(
        'Google sign-in is not configured: set expo.extra.googleWebClientId in app.json ' +
          '(the OAuth "Web client" ID from the Firebase / Google Cloud console).',
      );
    }
    GoogleSignin.configure({ webClientId });
    googleConfigured = true;
  }
  return GoogleSignin;
}

/** Sign in with Google → Firebase, linking to the anonymous user. */
export async function signInWithGoogle(): Promise<User> {
  if (USE_SUPABASE) {
    await signInWithGoogleSupabase();
    const uid = (await supabase.auth.getSession()).data.session?.user?.id ?? '';
    return { uid } as unknown as User;
  }

  const GoogleSignin = await ensureGoogleConfigured();
  await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
  const response = await GoogleSignin.signIn();
  // v13+ returns { type: 'cancelled' } on user dismiss instead of throwing —
  // surface it with a code the route treats as a benign cancel (no Sentry).
  if ((response as { type?: string }).type === 'cancelled') {
    throw Object.assign(new Error('Google sign-in cancelled'), { code: 'SIGN_IN_CANCELLED' });
  }
  // google-signin v13+ wraps the payload in `.data`; older returns it flat.
  const idToken =
    (response as { data?: { idToken?: string | null } }).data?.idToken ??
    (response as { idToken?: string | null }).idToken;
  if (!idToken) throw new Error('Google sign-in returned no idToken');
  const credential = GoogleAuthProvider.credential(idToken);
  return linkOrSignIn(credential);
}
