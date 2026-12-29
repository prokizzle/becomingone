import { Alert } from 'react-native';
import { type StartSessionOptions, startSession } from './startSession';

export const START_FAILED_COPY = {
  title: 'Couldn’t start this meditation',
  message: 'Check your connection and try again.',
} as const;

/** startSession for a tap: a failure is logged and shown, never thrown. */
export async function beginSession(meditationId: string, options?: StartSessionOptions): Promise<void> {
  try {
    await startSession(meditationId, options);
  } catch (err) {
    console.warn('[player] start_session_failed', err);
    Alert.alert(START_FAILED_COPY.title, START_FAILED_COPY.message);
  }
}
