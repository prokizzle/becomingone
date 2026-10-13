import { BECOMINGONE_LOG_PREFIX } from '../practiceLog/becomingOneLog';
import { ONBOARDING_COMPLETE_KEY } from '../state/onboardingGate';
import { deletionCopy } from './deletionCopy';

/**
 * BecomingOne's "Delete my data" (BOI-42): the shared anonymous-account deletion (deletion.ts) plus
 * what BecomingOne keeps on the phone. The confirm is built from WIPED_ON_PHONE, which the test
 * holds to the device log's keys and the playback resume positions (cleared by deletionClient.ts).
 */
export const WIPED_ON_PHONE = [
  { source: `${BECOMINGONE_LOG_PREFIX}reflection:`, said: 'reflections' },
  { source: `${BECOMINGONE_LOG_PREFIX}session:`, said: 'session history' },
  { source: 'playback:lastProgressByLesson', said: 'where you stopped in a meditation' },
] as const;

function listed(items: readonly string[]): string {
  return `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`;
}

export const BECOMINGONE_DELETION_COPY = deletionCopy({
  appName: 'BecomingOne',
  deviceData: `your ${listed(WIPED_ON_PHONE.map((w) => w.said))}`,
});

/**
 * Clears the practice log and the onboarding flag, so the app starts again at onboarding. Runs both
 * steps even if the first fails, then throws the first failure.
 */
export async function clearBecomingOneDevice(deps: {
  clearLog: () => Promise<void>;
  removeItem: (key: string) => Promise<void>;
}): Promise<void> {
  const results = await Promise.allSettled([deps.clearLog(), deps.removeItem(ONBOARDING_COMPLETE_KEY)]);
  const failed = results.find((r): r is PromiseRejectedResult => r.status === 'rejected');
  if (failed) throw failed.reason;
}
