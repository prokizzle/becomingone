import AsyncStorage from '@react-native-async-storage/async-storage';
import { randomUUID } from 'expo-crypto';

import { createDevicePracticeLog } from './deviceLog';

/**
 * BecomingOne's device practice log (BOI-42), registered with the practice-log switch in
 * app/_layout.tsx before any provider mounts. Session history stays on this phone. Plain
 * AsyncStorage: iOS Data Protection encrypts app files at rest. An unreadable record is logged by
 * its generic message only, never its content.
 */
export const BECOMINGONE_LOG_PREFIX = 'becomingone-log-v1:';

export const becomingOnePracticeLog = createDevicePracticeLog({
  storage: AsyncStorage,
  newId: randomUUID,
  now: () => new Date(),
  report: (error) => console.warn('[practiceLog]', error.message),
  logPrefix: BECOMINGONE_LOG_PREFIX,
  clearPrefixes: [BECOMINGONE_LOG_PREFIX],
  appName: 'BecomingOne',
});
