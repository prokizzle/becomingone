/**
 * What the account screen tells an anonymous person about signing in (BOI-33). It must match what
 * the backend does with this device's history when the identity already owns an account:
 *
 * - Supabase: linkOrSwitch (src/supabase/accountLink.ts) links a new identity in place, or switches
 *   to the existing account and moves the history there with a merge claim, refusing the sign-in
 *   rather than leave it behind. Either way the history comes along.
 * - Firebase: linkOrSignIn (src/firebase/auth.ts) links a new identity in place, but signs in to an
 *   existing account without transferring anything, so that promise cannot be made there. The
 *   anonymous user is replaced on the device and signing out starts a new, empty one, so its history
 *   is not kept here and cannot be reached again: the copy must not suggest otherwise.
 */
export function anonymousSignInPrompt(usesSupabaseAuth: boolean): string {
  if (usesSupabaseAuth) {
    return 'You’re using BecomingOne without signing in. Sign in to keep your reflections and progress with you, on this device and any other.';
  }
  return 'You’re using BecomingOne without signing in. Sign in with an Apple or Google account you haven’t used with BecomingOne to keep your reflections and progress. If you sign in to an account you already have, you’ll see that account’s history instead, and what you’ve done here without signing in won’t come with you and can’t be recovered afterwards.';
}
