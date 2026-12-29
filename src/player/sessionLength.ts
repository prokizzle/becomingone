// The length a session opens at when the listener picked none (Today's Begin, the mini player
// after a relaunch): the length it is playing at, else the saved session's, else the listener's
// default when the recording is shorter than it.
import {
  initialSessionMinutes,
  type PlaybackState,
  type SessionLengthPreference,
  sessionMinutesOnOpen,
} from '@prokizzle/meditation-playback';

export interface SessionLengthState {
  nowPlaying: { lessonId: string; sessionMinutes?: number } | null;
  playbackState: PlaybackState;
}

/**
 * The length `lessonId` opens at, given the listener's stored default: the length it is playing
 * at, else the saved session's (it resumes at a fraction of its own length), else the default
 * when the recording is shorter than it.
 */
export function openingSessionMinutes(
  state: SessionLengthState,
  lessonId: string,
  stored: number | null,
  recordedMinutes: number,
): number | null {
  const inProgress = sessionMinutesOnOpen(state, lessonId);
  if (inProgress !== undefined) return inProgress;
  if (state.nowPlaying?.lessonId === lessonId) return state.nowPlaying.sessionMinutes ?? null;
  return initialSessionMinutes(stored, recordedMinutes);
}

export interface DefaultSessionMinutesDeps {
  getState: () => SessionLengthState;
  preference: Pick<SessionLengthPreference, 'load'>;
  listenerId: string;
}

export function createDefaultSessionMinutes(
  deps: DefaultSessionMinutesDeps,
): (lessonId: string, recordedMinutes: number) => Promise<number | null> {
  return async (lessonId, recordedMinutes) => {
    const state = deps.getState();
    // The stored default is read only when neither the session in progress nor the saved one decides.
    const decided = state.nowPlaying?.lessonId === lessonId;
    const stored = decided ? null : await deps.preference.load(deps.listenerId);
    return openingSessionMinutes(state, lessonId, stored, recordedMinutes);
  };
}
