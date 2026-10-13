/**
 * "Delete my data" wired to Supabase (SAT-139): account/deletion.ts's steps for an anonymous-only
 * app. The app passes what to clear from the phone, because only it knows what it keeps there.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Sentry from '@sentry/react-native';

import { deleteAnonymousAccount, type DeletionResult } from '../account/deletion';
import { playbackManager } from '../playback/manager';
import { usePlaybackStore } from '../playback/store';
import { EXPECTED_CALLER_HEADER } from './accountLinkClient';
import { AUTH_STORAGE_KEY, ensureSupabaseAuth, supabase } from './config';

/** The live user, re-checked with the server; null without a session or when it cannot be reached. */
async function currentUser(): Promise<{ uid: string } | null> {
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return null;
  return { uid: data.user.id };
}

function report(event: string, error: unknown): void {
  Sentry.captureException(error, { tags: { area: 'deletion', event } });
}

/**
 * Deletes the confirmed anonymous account and everything saved to it, clears the app's data from the
 * phone, and leaves the app on a fresh anonymous account. See account/deletion.ts.
 */
export async function deleteMyData(
  confirmedUid: string,
  clearDeviceData: () => Promise<void>,
): Promise<DeletionResult> {
  const result = await deleteAnonymousAccount(
    {
      currentUser,
      deleteAccount: async () => {
        // The expected caller pins the deletion to the account the person confirmed (20260913000001).
        const { error } = await supabase.rpc('delete_account').setHeader(EXPECTED_CALLER_HEADER, confirmedUid);
        if (error) throw error;
      },
      clearDeviceData,
      signOutLocal: async () => {
        const { error } = await supabase.auth.signOut({ scope: 'local' });
        if (error) throw error;
      },
      // supabase-js reads the session from storage on every call, so removing it ends the session.
      clearLocalSession: () => AsyncStorage.removeItem(AUTH_STORAGE_KEY),
      startAnonymousSession: () => ensureSupabaseAuth(),
      report,
    },
    confirmedUid,
  );
  // Whatever was playing belongs to data that is gone: stop it and forget it, as an account change does.
  await playbackManager.stop().catch((err: unknown) => report('stop_playback_after_delete_failed', err));
  usePlaybackStore.getState().clear();
  // Where each meditation was stopped is practice data too: a fresh start begins every lesson anew.
  usePlaybackStore.setState({ lastProgress: 0, lastProgressByLesson: {} });
  return result;
}
