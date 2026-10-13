/**
 * The AsyncStorage key supabase-js keeps the session under, built the way supabase-js builds its
 * default (SAT-139). config.ts passes it explicitly, so the key does not change, and "Delete my data"
 * can remove a deleted account's session directly when a local sign-out fails.
 */
export function authStorageKeyFor(url: string): string {
  return `sb-${new URL(url).hostname.split('.', 1)[0]}-auth-token`;
}
