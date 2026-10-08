// Supabase auth glue — native anonymous bootstrap + Apple/Google id-token
// sign-in that upgrades the current anonymous user to a permanent identity.
//
// This file is the Supabase-mode counterpart to src/firebase/auth.ts. It is
// reached only when USE_SUPABASE is true; the Firebase path is byte-identical
// when the flag is off. It is intentionally excluded from coverage (jest.config
// collectCoverageFrom) — it is network/native glue, verified on-device.
//
// NB: expo-apple-authentication / expo-crypto / google-signin / expo-constants
// are imported LAZILY inside the sign-in functions below, mirroring the Firebase
// file. Importing them at module top level triggers a native-module require that
// throws under Jest, which would break every test that transitively imports this
// file (src/firebase/auth.ts imports it for the flag-branch).

import { supabase, ensureSupabaseAuth } from './config';
import { isIdentityAlreadyLinkedElsewhere } from './identityConflict';
import { bindShanksSignIn } from './shanksSessionBind';
import { trackSignIn } from './signInActivity';

export { ensureSupabaseAuth } from './config';
export { ensureShanksSessionBound } from './shanksSessionBind';

// ── Apple ───────────────────────────────────────────────────────────────────

/**
 * Sign in with Apple → Supabase, upgrading the current anonymous user.
 *
 * Acquires the native Apple identity token (same nonce/hashedNonce flow as the
 * Firebase file), then attaches that identity to the existing anonymous session
 * so the user's reflections/sessions are preserved.
 *
 * Throws on failure. A user dismiss surfaces as expo-apple-authentication's
 * `ERR_REQUEST_CANCELED`, which the route (app/onboarding/auth.tsx) treats as a
 * benign cancel.
 */
export function signInWithAppleSupabase(): Promise<void> {
  // Tracked so the Shanks launch bind and anonymous refresh stand aside while it runs (GOO-1009).
  return trackSignIn(signInWithAppleSupabaseUntracked);
}

async function signInWithAppleSupabaseUntracked(): Promise<void> {
  // Ensure an anonymous session exists BEFORE the upgrade attempt — the whole
  // point of the link is to carry the anonymous user's data forward.
  await ensureSupabaseAuth();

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

  // Supabase verifies the token's hashed nonce against the raw nonce we pass.
  await upgradeAnonymousWithIdToken('apple', identityToken, rawNonce);
}

// ── Google ────────────────────────────────────────────────────────────────────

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

/**
 * Sign in with Google → Supabase, upgrading the current anonymous user.
 *
 * Throws on failure. A user dismiss surfaces with code `SIGN_IN_CANCELLED`,
 * which the route treats as a benign cancel.
 */
export function signInWithGoogleSupabase(): Promise<void> {
  return trackSignIn(signInWithGoogleSupabaseUntracked);
}

async function signInWithGoogleSupabaseUntracked(): Promise<void> {
  // Ensure an anonymous session exists before the upgrade attempt.
  await ensureSupabaseAuth();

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

  await upgradeAnonymousWithIdToken('google', idToken);
}

// ── Anonymous-upgrade / link (the single gated extension point) ───────────────

/**
 * Attach a provider identity (Apple/Google) to the CURRENT anonymous Supabase
 * user via the native OIDC id-token flow — preserving that user's reflections
 * and sessions, the same goal as the Firebase `linkOrSignIn`.
 *
 * The installed @supabase/auth-js (verified in GoTrueClient.d.ts) exposes a
 * token-based `linkIdentity` overload:
 *
 *   linkIdentity(credentials: SignInWithIdTokenCredentials): Promise<AuthTokenResponse>
 *
 * Its runtime (GoTrueClient.js → linkIdentityIdToken) POSTs to
 * `/token?grant_type=id_token` with the CURRENT session's access_token as the
 * JWT and `link_identity: true`, which is exactly the anon→permanent upgrade we
 * want. So we use `linkIdentity` (NOT `signInWithIdToken`, which would mint a
 * fresh user and orphan the anonymous data) as the primary path.
 *
 * If the identity is already attached to ANOTHER account, auth-js reports the
 * documented `identity_already_exists` code and this falls back to
 * `signInWithIdToken` for that account, as the Firebase path does.
 *
 * VERIFY ON DEVICE (Task 6.3) before the flag flips: that linkIdentity LINKS
 * to the current anonymous user rather than replacing the session, and that
 * the id-token link path really reports `identity_already_exists`.
 */
async function upgradeAnonymousWithIdToken(
  provider: 'apple' | 'google',
  idToken: string,
  rawNonce?: string,
): Promise<void> {
  const { data: linked, error } = await supabase.auth.linkIdentity({
    provider,
    token: idToken,
    // Apple ID tokens carry a `nonce` claim; Supabase hashes this raw value and
    // compares it to the token. Google tokens from the native SDK do not, so
    // `nonce` stays undefined there.
    ...(rawNonce ? { nonce: rawNonce } : {}),
  });

  // linkIdentityIdToken returns { data: { user, session } | null, error }
  // rather than throwing on a server error, so surface it explicitly.
  //
  // Shanks only (no-op otherwise): bind the session the link minted to app=shanks with this
  // sign-in's id_token and RAW nonce, then refresh so the hook stamps the claim (GOO-1009). Never
  // throws, so a bind failure never fails the sign-in. Not from an auth listener.
  const evidence = { provider, idToken, ...(rawNonce ? { nonce: rawNonce } : {}) };
  if (!error) {
    await bindShanksSignIn(linked?.session, evidence, 'linkIdentity');
    return;
  }

  // The identity already belongs to another account (the "I already have an
  // account" path). Sign into that account instead, mirroring the Firebase
  // `linkOrSignIn` fallback. Anonymous-only data is not carried over, as there.
  //
  // Keyed on auth-js's documented `identity_already_exists` ErrorCode rather
  // than a message match. STILL VERIFY ON DEVICE (Task 6.3) that the id-token
  // link path reports that code; any other error is thrown unchanged, so a
  // different shape fails loudly instead of silently picking the wrong account.
  if (isIdentityAlreadyLinkedElsewhere(error)) {
    const { data: signedIn, error: signInError } = await supabase.auth.signInWithIdToken({
      provider,
      token: idToken,
      ...(rawNonce ? { nonce: rawNonce } : {}),
    });
    if (signInError) throw signInError;
    await bindShanksSignIn(signedIn.session, evidence, 'signInWithIdToken');
    return;
  }
  throw error;
}
