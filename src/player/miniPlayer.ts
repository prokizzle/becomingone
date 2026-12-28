// What the player's controls do with the session in the store, which after a relaunch the
// engine does not hold yet. Pure: the manager and startSession are passed in.
import {
  isMiniPlayerVisible,
  miniPlayerToggleAction,
  type PlaybackState,
  type PlaybackStoreState,
} from '@prokizzle/meditation-playback';

export interface SessionControls {
  /** The lesson the engine holds, or null (after a relaunch). */
  readonly currentLesson: string | null;
  toggle(): Promise<void>;
  /** Loads the lesson into the engine, resuming where it stopped, and opens the player. */
  startSession(lessonId: string): Promise<void>;
  /** Expands the native player. */
  open(): void;
}

/**
 * Whether the native bar shows: once the store has hydrated, for a session that is playing,
 * paused, loading, or idle with a saved position. A finished or failed session hides it.
 */
export function selectMiniPlayerVisible(s: PlaybackStoreState): boolean {
  if (!s.hasHydrated) return false;
  const { nowPlaying } = s;
  return isMiniPlayerVisible({
    nowPlaying,
    playbackState: s.playbackState,
    savedProgress: nowPlaying ? s.lastProgressByLesson[nowPlaying.lessonId] : undefined,
  });
}

/**
 * The play button on the bar and the full player: toggles the session the engine holds, loads
 * the saved one when it holds none, and does nothing while a session loads.
 */
export async function togglePlayFor(
  lessonId: string | undefined,
  playbackState: PlaybackState,
  controls: SessionControls,
): Promise<void> {
  if (!lessonId) return;
  const action = miniPlayerToggleAction({ lessonId, loadedLessonId: controls.currentLesson, playbackState });
  if (action === 'toggle') await controls.toggle();
  else if (action === 'open') await controls.startSession(lessonId);
}

/** Continue on Today: opens the player on the loaded session, or loads the saved one. */
export async function openSessionFor(lessonId: string, controls: SessionControls): Promise<void> {
  if (controls.currentLesson === lessonId) controls.open();
  else await controls.startSession(lessonId);
}
