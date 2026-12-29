// Keeps the native bar in step with the playback store, from the root layout: it docks the bar
// once a saved or live session should show (after hydration, so a relaunch restores it), takes it
// away when the session finishes, fails or ends, and forwards progress to the bar's line.
import { MeditationPlayer } from '@prokizzle/expo-meditation-player';
import type { PlaybackStoreState } from '@prokizzle/meditation-playback';
import { useEffect } from 'react';
import type { StoreApi } from 'zustand';
import { playbackStore } from '../wiring';
import { type PlayerDock, playerDock } from './dock';
import { selectMiniPlayerVisible } from './miniPlayer';

export interface NativePlayerDockDeps {
  store: Pick<StoreApi<PlaybackStoreState>, 'getState' | 'subscribe'>;
  dock: PlayerDock;
  player: { setProgress(fraction: number): void };
}

export function useNativePlayerDock(deps?: NativePlayerDockDeps): void {
  useEffect(() => {
    const { store, dock, player } = deps ?? { store: playbackStore, dock: playerDock, player: MeditationPlayer };
    let shown = false;
    const sync = (state: PlaybackStoreState) => {
      const visible = selectMiniPlayerVisible(state);
      if (visible === shown) return;
      shown = visible;
      if (visible) {
        dock.mount().catch((err: unknown) => {
          shown = false;
          console.warn('[player] mount_failed', err);
        });
      } else {
        dock.dismiss();
      }
    };
    sync(store.getState());
    return store.subscribe((state, prev) => {
      sync(state);
      if (state.progress !== prev.progress) player.setProgress(state.progress);
    });
    // biome-ignore lint/correctness/useExhaustiveDependencies: deps is fixed for the app's life.
  }, []);
}
