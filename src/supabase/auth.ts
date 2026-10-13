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

import {
  linkOrSwitch,
  redeemPendingClaim,
  settlePendingClaimBeforeSignOut,
  type LinkResult,
  type MergeOutcome,
} from './accountLink';
import { accountLinkDeps } from './accountLinkClient';
import { revokeGoogleSignIn } from '../account/googleSignOut';
import { signOutToAnonymous, type SignOutResult } from '../account/signOut';
import { ACCOUNT_LINKING, USE_SUPABASE, ensureSupabaseAuth, supabase } from './config';
import { trackSignIn } from './signInActivity';

export { ensureSupabaseAuth } from './config';
export { ensureAppSessionBound } from './appSessionBind';
export type { LinkResult, MergeOutcome } from './accountLink';

/** An anonymous-only app (Shanks, SAT-139) offers no sign-in; a caller reaching one is a bug. */
function linkingUnavailable(): Error {
  return new Error('Sign-in is not available in this app');
}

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
export function signInWithAppleSupabase(): Promise<LinkResult> {
  if (!ACCOUNT_LINKING) return Promise.reject(linkingUnavailable());
  // Tracked so the launch bind and anonymous refresh stand aside while it runs (GOO-1009, BOI-24).
  return trackSignIn(signInWithAppleSupabaseUntracked);
}

async function signInWithAppleSupabaseUntracked(): Promise<LinkResult> {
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
  return upgradeAnonymousWithIdToken('apple', identityToken, rawNonce);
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
export function signInWithGoogleSupabase(): Promise<LinkResult> {
  if (!ACCOUNT_LINKING) return Promise.reject(linkingUnavailable());
  return trackSignIn(signInWithGoogleSupabaseUntracked);
}

async function signInWithGoogleSupabaseUntracked(): Promise<LinkResult> {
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

  return upgradeAnonymousWithIdToken('google', idToken);
}

// ── Anonymous-upgrade / link (the single gated extension point) ───────────────

/**
 * Attach a provider identity (Apple/Google) to the CURRENT anonymous Supabase user via the native
 * OIDC id-token flow, or, when that identity already owns an account, switch to it and carry the
 * anonymous history over with a merge claim (BOI-21). The rules live in accountLink.ts.
 *
 * `linkIdentity` (the token overload: POST /token?grant_type=id_token with the current session's
 * JWT and `link_identity: true`) is the anon→permanent upgrade, NOT `signInWithIdToken`, which would
 * mint a fresh user. Every session either path mints goes through the catalog's one bind hook
 * (signInBind.ts), with this sign-in's id_token and an Apple sign-in's RAW nonce: app=shanks in
 * the Shanks catalog (GOO-1009), app=becomingone in BecomingOne's (BOI-24). A refused bind never
 * fails the sign-in.
 */
function upgradeAnonymousWithIdToken(
  provider: 'apple' | 'google',
  idToken: string,
  rawNonce?: string,
): Promise<LinkResult> {
  return linkOrSwitch(accountLinkDeps, { provider, idToken, ...(rawNonce ? { nonce: rawNonce } : {}) });
}

/**
 * At launch: redeems a merge claim a sign-in stored but could not redeem (BOI-21). Never throws.
 * No-op on the Firebase path.
 */
export function redeemPendingMergeClaim(): Promise<MergeOutcome> {
  // An anonymous-only app (Shanks, SAT-139) never mints a claim, so there is none to redeem.
  if (!USE_SUPABASE || !ACCOUNT_LINKING) return Promise.resolve('none');
  return redeemPendingClaim(accountLinkDeps);
}

// ── Sign-out (BOI-33) ─────────────────────────────────────────────────────────

/**
 * Signs out of the linked account on this device and starts a fresh anonymous session, so the app
 * keeps working (src/account/signOut.ts). `scope: 'local'` ends only this device's session; the
 * account stays signed in elsewhere. The new anonymous session is bound to this build's app by the
 * mint listener (appSessionBind.ts), as on first launch.
 */
export async function signOutSupabase(report: (error: unknown) => void): Promise<SignOutResult> {
  // A merge claim still waiting must stay with the account being left, never follow the device to
  // the next account it signs in to (accountLink.ts). Settled durably first, before even the Google
  // revoke: if it cannot be, this throws ClaimSettlementError and nothing is signed out.
  await settlePendingClaimBeforeSignOut(accountLinkDeps);
  return signOutToAnonymous({
    revokeProvider: revokeGoogleSignIn,
    signOut: async () => {
      const { error } = await supabase.auth.signOut({ scope: 'local' });
      if (error) throw error;
    },
    startAnonymousSession: () => ensureSupabaseAuth(),
    report,
  });
}
