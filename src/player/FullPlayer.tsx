// The full player root the native player expands into. It has no router: it renders the Player
// screen from the playback store, and reads the mantra, credits and ambient label from the catalog.
import { MeditationPlayer } from '@prokizzle/expo-meditation-player';
import {
  selectAmbientAvailable,
  selectAmbientOn,
  selectIsPlaying,
  selectNowPlaying,
  selectPlaybackState,
  selectProgress,
} from '@prokizzle/meditation-playback';
import { useMemo } from 'react';
import config from '../../meditation.config';
import { useMeditationDetail } from '../data/catalogHooks';
import { type LessonContent, Player, type PlayerAmbientController } from '../screens/Player';
import { playbackManager, playbackStore } from '../wiring';
import { sessionControls } from './controls';
import { playerDock } from './dock';
import { togglePlayFor } from './miniPlayer';
import { ambientFor, sessionCredits } from './startSession';

async function endSession(): Promise<void> {
  await playbackManager.stop();
  playerDock.dismiss();
}

export function FullPlayer() {
  const nowPlaying = playbackStore(selectNowPlaying);
  const playbackState = playbackStore(selectPlaybackState);
  const isPlaying = playbackStore(selectIsPlaying);
  const progress = playbackStore(selectProgress);
  const ambientAvailable = playbackStore(selectAmbientAvailable);
  const ambientOn = playbackStore(selectAmbientOn);
  const detail = useMeditationDetail(nowPlaying?.lessonId);
  const meditation =
    detail.status === 'ready' && detail.data.meditation.id === nowPlaying?.lessonId ? detail.data.meditation : null;

  const lesson = useMemo<LessonContent | undefined>(() => {
    if (!nowPlaying) return undefined;
    // Until the catalog answers, the snapshot's own line stands in for the credits.
    const credits = meditation ? sessionCredits(meditation) : { author: nowPlaying.meta, course: '' };
    return {
      id: nowPlaying.lessonId,
      eyebrow: 'Now Playing',
      title: nowPlaying.title,
      author: credits.author,
      course: credits.course,
      coverKind: nowPlaying.coverKey ?? config.defaultCover,
      mantra: meditation?.mantra ?? '',
      elapsedSeconds: 0,
      totalSeconds: nowPlaying.totalSeconds,
    };
  }, [nowPlaying, meditation]);

  const ambient: PlayerAmbientController | undefined =
    ambientAvailable && meditation
      ? { isOn: ambientOn, label: ambientFor(meditation).label, onToggle: () => void playbackManager.ambientToggle() }
      : undefined;

  return (
    <Player
      lessonId={nowPlaying?.lessonId}
      lesson={lesson}
      playback={{
        isPlaying,
        progress,
        onTogglePlay: () => void togglePlayFor(nowPlaying?.lessonId, playbackState, sessionControls),
        onSeek: (fraction) => playbackManager.seek(fraction),
      }}
      ambient={ambient}
      onClose={() => MeditationPlayer.close()}
      onEndSession={() => void endSession()}
    />
  );
}
