// The docked bar root the native player hosts. Tapping it opens the full player; its button plays,
// pauses, or (after a relaunch) loads the saved session and resumes it.
import { MeditationPlayer } from '@prokizzle/expo-meditation-player';
import {
  selectIsPlaying,
  selectNowPlaying,
  selectPlaybackState,
  selectSessionMeta,
} from '@prokizzle/meditation-playback';
import { MiniPlayer } from '../theme/primitives';
import { playbackStore } from '../wiring';
import { sessionControls } from './controls';
import { togglePlayFor } from './miniPlayer';

export function MiniPlayerBar() {
  const nowPlaying = playbackStore(selectNowPlaying);
  const isPlaying = playbackStore(selectIsPlaying);
  const playbackState = playbackStore(selectPlaybackState);
  const meta = playbackStore(selectSessionMeta);
  if (!nowPlaying) return null;
  return (
    <MiniPlayer
      title={nowPlaying.title}
      meta={meta}
      coverKey={nowPlaying.coverKey}
      isPlaying={isPlaying}
      onPress={() => MeditationPlayer.open()}
      onTogglePlay={() => void togglePlayFor(nowPlaying.lessonId, playbackState, sessionControls)}
    />
  );
}
