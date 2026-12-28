import { useAuthUser } from './auth';

/**
 * The key the played-lesson list subscribes with: the signed-in uid, so the list re-seeds when the
 * user changes. Null while there is no user, which holds the list at loading.
 */
export function useAccountKey(): string | null {
  return useAuthUser()?.uid ?? null;
}
