import { shouldConfirmReplace } from '@prokizzle/meditation-playback';
import { Alert } from 'react-native';
import { playbackStore } from '../wiring';
import { type StartSessionOptions, startSession } from './startSession';

export const START_FAILED_COPY = {
  title: 'Couldn’t start this meditation',
  message: 'Check your connection and try again.',
} as const;

export const REPLACE_COPY = {
  title: 'Start this meditation?',
  message: 'The session you’re in will stop.',
  cancel: 'Keep listening',
  confirm: 'Start',
} as const;

/** Asks before a different session replaces the one in progress. Dismissing it keeps the session. */
function confirmReplace(): Promise<boolean> {
  return new Promise((resolve) => {
    Alert.alert(
      REPLACE_COPY.title,
      REPLACE_COPY.message,
      [
        { text: REPLACE_COPY.cancel, style: 'cancel', onPress: () => resolve(false) },
        { text: REPLACE_COPY.confirm, onPress: () => resolve(true) },
      ],
      // Android closes the dialog on a tap outside it; that keeps the session too.
      { cancelable: true, onDismiss: () => resolve(false) },
    );
  });
}

/**
 * startSession for a tap. A different session that is loading, ready, playing or paused is
 * replaced only once the listener says so; the session in progress just resumes. A failure is
 * logged and shown, never thrown.
 */
export async function beginSession(meditationId: string, options?: StartSessionOptions): Promise<void> {
  if (shouldConfirmReplace(playbackStore.getState(), meditationId) && !(await confirmReplace())) return;
  try {
    await startSession(meditationId, options);
  } catch (err) {
    console.warn('[player] start_session_failed', err);
    Alert.alert(START_FAILED_COPY.title, START_FAILED_COPY.message);
  }
}
