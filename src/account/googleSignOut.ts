/**
 * Ends the native Google sign-in, so the next "Continue with Google" offers the account picker
 * rather than silently reusing the last account (BOI-33). Throws when there is nothing to end;
 * signOutToAnonymous treats that as the normal case. Lazy import: the native module throws at
 * module load under Jest.
 */
export async function revokeGoogleSignIn(): Promise<void> {
  const { GoogleSignin } = await import('@react-native-google-signin/google-signin');
  await GoogleSignin.signOut();
}
