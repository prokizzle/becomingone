import { useSyncExternalStore } from 'react';
import { getAccountDataVersion, subscribeAccountDataVersion } from '../account/accountDataVersion';
import { useAuthUser } from './auth';

/**
 * The key BecomingOne's account-scoped lists subscribe with (BOI-33): the signed-in uid, plus the
 * account data version, so a list re-seeds both when the account changes (sign-in that switches
 * accounts, sign-out) and when a merge claim moves history into the current one. Null between
 * accounts, which holds the lists at loading.
 */
export function useAccountKey(): string | null {
  const uid = useAuthUser()?.uid ?? null;
  const version = useSyncExternalStore(subscribeAccountDataVersion, getAccountDataVersion);
  return uid === null ? null : `${uid}#${version}`;
}
