import type { PlaybackStoreState } from '@prokizzle/meditation-playback';
import React from 'react';
import { Text } from 'react-native';
import { act } from 'react-test-renderer';
import { createStore } from 'zustand/vanilla';

import { render } from '../testing/render.testutil';
import { useNativePlayerDock } from './useNativePlayerDock';

jest.mock('../wiring', () => ({}));

const SAVED = {
  hasHydrated: false,
  nowPlaying: { lessonId: 'l1', title: 'Arriving', meta: '', coverKey: null, totalSeconds: 300, clientSessionId: 'c1' },
  playbackState: 'idle',
  progress: 0,
  lastProgressByLesson: { l1: 0.4 },
} as unknown as PlaybackStoreState;

function setup(initial: Partial<PlaybackStoreState>) {
  const store = createStore<PlaybackStoreState>(() => ({ ...SAVED, ...initial }));
  const dock = { mount: jest.fn(async () => undefined), dismiss: jest.fn() };
  const player = { setProgress: jest.fn() };
  function Probe() {
    useNativePlayerDock({ store, dock, player });
    return <Text>probe</Text>;
  }
  return { store, dock, player, Probe };
}

describe('useNativePlayerDock', () => {
  it('a hydrated store with a saved session mounts the bar', async () => {
    const { store, dock, Probe } = setup({});
    await render(<Probe />);
    expect(dock.mount).not.toHaveBeenCalled();
    await act(async () => {
      store.setState({ hasHydrated: true });
    });
    expect(dock.mount).toHaveBeenCalledTimes(1);
  });

  it('a finished session dismisses it', async () => {
    const { store, dock, Probe } = setup({ hasHydrated: true, playbackState: 'playing' });
    await render(<Probe />);
    expect(dock.mount).toHaveBeenCalledTimes(1);
    await act(async () => {
      store.setState({ playbackState: 'finished' });
    });
    expect(dock.dismiss).toHaveBeenCalledTimes(1);
  });

  it('mounts once while the session stays visible, and forwards progress', async () => {
    const { store, dock, player, Probe } = setup({ hasHydrated: true, playbackState: 'playing' });
    await render(<Probe />);
    await act(async () => {
      store.setState({ progress: 0.5 });
      store.setState({ playbackState: 'paused' });
    });
    expect(dock.mount).toHaveBeenCalledTimes(1);
    expect(player.setProgress).toHaveBeenCalledWith(0.5);
    expect(dock.dismiss).not.toHaveBeenCalled();
  });
});
