/**
 * Sign-out (BOI-33), the same order on both backends. Pure: each step is injected.
 *
 * 1. Revoke the native Google session, best effort: after an Apple sign-in, or none, there is
 *    nothing to revoke, and that must not stop the sign-out.
 * 2. Sign out of the backend. A failure throws; the account is still signed in.
 * 3. Start a fresh anonymous session, so the person can keep using the app straight away, as on
 *    first launch. The signed-in account's history stays on the server and comes back with the next
 *    sign-in; nothing local is wiped. If this fails (offline), the account screen shows no-session,
 *    with Try again and the sign-in buttons; otherwise the next launch creates the session.
 */

export interface SignOutDeps {
  revokeProvider: () => Promise<void>;
  signOut: () => Promise<void>;
  startAnonymousSession: () => Promise<unknown>;
  report: (error: unknown) => void;
}

/** 'anonymous': a fresh anonymous session is live. 'signed-out': none yet (the caller retries). */
export type SignOutResult = 'anonymous' | 'signed-out';

export async function signOutToAnonymous(deps: SignOutDeps): Promise<SignOutResult> {
  // Best effort by design (step 1 above); its failure is the normal "not signed in to Google" case.
  await deps.revokeProvider().catch(() => undefined);
  await deps.signOut();
  try {
    await deps.startAnonymousSession();
    return 'anonymous';
  } catch (err) {
    deps.report(err);
    return 'signed-out';
  }
}
