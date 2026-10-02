/**
 * The anonymous-account retention rule (BOI-32). The shared Feeling Mindful Supabase project
 * deletes an anonymous account after 12 months without use, through the same path as a self-serve
 * account deletion (GOO-898's sweep; the GoodParts copy is GOO-934). An app that signs users in
 * anonymously there must say so where they choose to continue without signing in.
 */
export const ANONYMOUS_RETENTION_NOTE =
  "If you continue without signing in, your account is anonymous. We delete an anonymous account and everything saved to it after 12 months without use, the same way as deleting your account yourself, including asking our service providers to delete their copies. Opening the app, or signing in, keeps it.";

/**
 * The notice, or null where it does not apply. The sweep covers Supabase anonymous accounts only:
 * BecomingOne without EXPO_PUBLIC_USE_SUPABASE signs in anonymously to Firebase instead.
 */
export function anonymousRetentionNote(usesSupabaseAuth: boolean): string | null {
  return usesSupabaseAuth ? ANONYMOUS_RETENTION_NOTE : null;
}
