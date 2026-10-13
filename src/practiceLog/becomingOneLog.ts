import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Sentry from '@sentry/react-native';
import { randomUUID } from 'expo-crypto';

import { createDevicePracticeLog } from './deviceLog';

/**
 * BecomingOne's device practice log (BOI-42), registered with the practice-log switch in
 * app/_layout.tsx before any provider mounts. Reflections and session history stay on this phone,
 * on either backend. Plain AsyncStorage: iOS Data Protection encrypts app files at rest. An
 * unreadable record reaches Sentry by its generic message only, never its content.
 */
export const BECOMINGONE_LOG_PREFIX = 'becomingone-log-v1:';

export const becomingOnePracticeLog = createDevicePracticeLog({
  storage: AsyncStorage,
  newId: randomUUID,
  now: () => new Date(),
  report: (error) => Sentry.captureException(error, { tags: { area: 'practiceLog' } }),
  logPrefix: BECOMINGONE_LOG_PREFIX,
  clearPrefixes: [BECOMINGONE_LOG_PREFIX],
  appName: 'BecomingOne',
});
