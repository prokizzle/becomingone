import * as Sentry from '@sentry/react-native';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { Alert, Platform } from 'react-native';
import {
  signInWithApple,
  signInWithGoogle,
  signOutAccount,
  useAccountState,
} from '../src/firebase/auth';
import { signOutHoldingPlayback } from '../src/account/playbackHold';
import { anonymousSignInPrompt } from '../src/account/signInPrompt';
import { attemptSignIn } from '../src/navigation/signInErrors';
import { signInFeedback } from '../src/navigation/signInFeedback';
import { playbackManager } from '../src/playback/manager';
import { usePlaybackStore } from '../src/playback/store';
import { anonymousRetentionNote } from '../src/privacy/anonymousRetention';
import { Account } from '../src/screens/Account';
import { ClaimSettlementError } from '../src/supabase/accountLink';
import { USE_SUPABASE } from '../src/supabase/config';

/**
 * The account surface (BOI-33), opened from Home's account button and Settings' Account row.
 * Anonymous: Continue with Apple / Google, which link the anonymous account or, when the identity
 * already owns one, switch to it; on Supabase the switch carries this device's history over
 * (BOI-21), on Firebase it does not, and the copy says which (signInPrompt.ts). Signed in: the
 * provider and Sign out, which leaves the person on a fresh anonymous account.
 */
export default function AccountRoute() {
  const { account, refresh, retry } = useAccountState();
  const [busy, setBusy] = useState(false);
  // A ref as well as state: a second tap in the same frame must not start a second auth flow.
  const running = useRef(false);

  const run = async (task: () => Promise<void>) => {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    try {
      await task();
    } finally {
      running.current = false;
      setBusy(false);
    }
  };

  const signIn = (fn: () => Promise<unknown>, provider: string) => () =>
    run(async () => {
      if ((await attemptSignIn(fn, provider, signInFeedback(Alert))) === 'signed-in') refresh();
    });

  const signOut = async () => {
    let result: Awaited<ReturnType<typeof signOutAccount>>;
    try {
      // Playback paused and completion suspended for the whole change, so a lesson finishing now is
      // never recorded under the next account; resumed if the sign-out fails (playbackHold.ts).
      result = await signOutHoldingPlayback(
        () =>
          signOutAccount((err) => {
            // Signed out, but the fresh anonymous session did not start; retried below.
            Sentry.captureException(err, { tags: { area: 'auth', stage: 'anonymousAfterSignOut' } });
          }),
        {
          isPlaying: () => usePlaybackStore.getState().isPlaying,
          pause: () => playbackManager.pause(),
          resume: () => playbackManager.play(),
          stop: () => playbackManager.stop(),
          clear: () => usePlaybackStore.getState().clear(),
        },
      );
    } catch (err) {
      Sentry.captureException(err, { tags: { area: 'auth', stage: 'signOut' } });
      if (err instanceof ClaimSettlementError) {
        // History from this device is still waiting to move into this account (BOI-21): signing out
        // now could send it to whichever account signs in next, so the sign-out did not happen.
        Alert.alert(
          'Sign-out paused',
          'You’re still signed in. We couldn’t finish saving this device’s reflections to your account yet. Check your connection and try again.',
        );
      } else {
        Alert.alert('Sign-out failed', 'Something went wrong signing you out. Please try again.');
      }
      return;
    }
    // No fresh anonymous session (offline): try once more, and if that fails too the screen offers
    // Try again and the sign-in buttons rather than waiting on a session nothing else would start.
    if (result === 'signed-out') await retry();
    else refresh();
  };

  const confirmSignOut = () =>
    Alert.alert(
      'Sign out?',
      'You’ll keep using BecomingOne on this device without an account. Sign in again to get your reflections and progress back.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Sign out', style: 'destructive', onPress: () => void run(signOut) },
      ],
    );

  return (
    <Account
      account={account}
      busy={busy}
      showApple={Platform.OS === 'ios'}
      retentionNote={anonymousRetentionNote(USE_SUPABASE)}
      signInPrompt={anonymousSignInPrompt(USE_SUPABASE)}
      onApple={signIn(signInWithApple, 'apple')}
      onGoogle={signIn(signInWithGoogle, 'google')}
      onSignOut={confirmSignOut}
      onRetry={() => void run(retry)}
      onClose={() => router.back()}
    />
  );
}
