/**
 * "Start fresh on this phone": clears playback state, the practice log and the catalog cache.
 * There are no accounts and no server, so this is everything the app keeps about the listener's
 * practice. The closing bell and session length settings are preferences, not history, and stay.
 */

export const RESET_COPY: { title: string; message: string; confirm: string } = {
  title: 'Start fresh?',
  message:
    'This removes your session history, where you stopped in each meditation and the saved catalog from this phone. This can’t be undone.',
  confirm: 'Start fresh',
};

/** The Settings button that opens the confirm. */
export const RESET_BUTTON_LABEL = 'Start fresh on this phone';

/** Shown when a clear failed; the app stays on Settings. */
export const RESET_FAILED_COPY = {
  title: 'Couldn’t start fresh',
  message: 'Something went wrong while clearing this phone. Please try again.',
} as const;

export interface ResetDeviceDeps {
  clearPlayback(): Promise<void>;
  clearLog(): Promise<void>;
  clearCatalogCache(): Promise<void>;
}

/**
 * Runs every clear, even when one fails, so nothing resumes into data that is half gone. Rejects
 * afterwards with the first failure, and the route says so.
 */
export async function resetDevice(deps: ResetDeviceDeps): Promise<void> {
  // Async wrappers turn a clear that throws synchronously into a rejection, so it cannot stop the
  // others.
  const results = await Promise.allSettled([
    (async () => deps.clearPlayback())(),
    (async () => deps.clearLog())(),
    (async () => deps.clearCatalogCache())(),
  ]);
  const failure = results.find((r): r is PromiseRejectedResult => r.status === 'rejected');
  if (failure) throw failure.reason;
}
