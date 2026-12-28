import AsyncStorage from '@react-native-async-storage/async-storage';

import { createDevicePracticeLog, type DevicePracticeLog } from './deviceLog';

/**
 * The app's device practice log, registered with the practice-log store in app/_layout.tsx before
 * any provider mounts. Session history stays on this phone. Plain AsyncStorage: iOS Data Protection
 * encrypts app files at rest. An unreadable record is logged by its generic message only, never its
 * content.
 */
// Task 3 replaces this with config.storageNamespace.
const NAMESPACE = 'meditation-app';

export const APP_LOG_PREFIX = `${NAMESPACE}:log-v1:`;

export const appPracticeLog: DevicePracticeLog = createDevicePracticeLog({
  storage: AsyncStorage,
  now: () => new Date(),
  report: (error) => console.warn('[practiceLog]', error.message),
  logPrefix: APP_LOG_PREFIX,
  clearPrefixes: [APP_LOG_PREFIX],
});
