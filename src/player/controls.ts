// The live session controls for the player views: the app's manager, the native player and
// beginSession (which loads a saved session after a relaunch).
import { MeditationPlayer } from '@prokizzle/expo-meditation-player';
import { playbackManager } from '../wiring';
import { beginSession } from './beginSession';
import type { SessionControls } from './miniPlayer';

export const sessionControls: SessionControls = {
  get currentLesson() {
    return playbackManager.currentLesson;
  },
  toggle: () => playbackManager.toggle(),
  startSession: beginSession,
  open: () => MeditationPlayer.open(),
};
