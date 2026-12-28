import { playbackManager } from './manager';
import { usePlaybackStore } from './store';

/**
 * Forget everything playback holds: stop what is playing, clear the store, and drop where each
 * meditation was stopped. Start fresh on this phone (device/reset.ts) calls it, so a fresh start
 * begins every lesson anew. A failed stop is reported, never thrown, and the store is cleared all
 * the same.
 */
export async function forgetPlayback(report: (event: string, error: unknown) => void): Promise<void> {
  await playbackManager.stop().catch((err: unknown) => report('stop_playback_after_delete_failed', err));
  usePlaybackStore.getState().clear();
  usePlaybackStore.setState({ lastProgress: 0, lastProgressByLesson: {} });
}
