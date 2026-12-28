import { RESET_COPY, resetDevice } from './reset';

describe('resetDevice', () => {
  it('calls all three clears', async () => {
    const deps = {
      clearPlayback: jest.fn(async () => undefined),
      clearLog: jest.fn(async () => undefined),
      clearCatalogCache: jest.fn(async () => undefined),
    };
    await resetDevice(deps);
    expect(deps.clearPlayback).toHaveBeenCalledTimes(1);
    expect(deps.clearLog).toHaveBeenCalledTimes(1);
    expect(deps.clearCatalogCache).toHaveBeenCalledTimes(1);
  });

  it('resetDevice calls all three clears, and a failing clear does not stop the others but rejects afterwards', async () => {
    const failure = new Error('log locked');
    const finished: string[] = [];
    const deps = {
      clearPlayback: jest.fn(async () => {
        finished.push('playback');
      }),
      clearLog: jest.fn(async () => {
        throw failure;
      }),
      clearCatalogCache: jest.fn(async () => {
        finished.push('catalog');
      }),
    };
    await expect(resetDevice(deps)).rejects.toBe(failure);
    expect(finished.sort()).toEqual(['catalog', 'playback']);
  });

  it('still runs the others when a clear throws synchronously', async () => {
    const deps = {
      clearPlayback: jest.fn((): Promise<void> => {
        throw new Error('boom');
      }),
      clearLog: jest.fn(async () => undefined),
      clearCatalogCache: jest.fn(async () => undefined),
    };
    await expect(resetDevice(deps)).rejects.toThrow('boom');
    expect(deps.clearLog).toHaveBeenCalledTimes(1);
    expect(deps.clearCatalogCache).toHaveBeenCalledTimes(1);
  });
});

describe('RESET_COPY', () => {
  it('has a title, a message and a confirm label', () => {
    expect(RESET_COPY.title.length).toBeGreaterThan(0);
    expect(RESET_COPY.message).toMatch(/session history/);
    expect(RESET_COPY.confirm.length).toBeGreaterThan(0);
  });
});

describe('Start fresh with the app wiring', () => {
  it('Start fresh dismisses the native player', async () => {
    jest.resetModules();
    jest.doMock('@react-native-async-storage/async-storage', () => ({
      __esModule: true,
      default: { getItem: async () => null, setItem: async () => undefined, removeItem: async () => undefined },
    }));
    jest.doMock('react-native', () => ({
      AppState: { currentState: 'active', addEventListener: jest.fn() },
      Platform: { OS: 'ios' },
    }));
    const { MeditationPlayer } = require('@prokizzle/expo-meditation-player') as typeof import('@prokizzle/expo-meditation-player');
    const { clearPlayback, playbackStore } = require('../wiring') as typeof import('../wiring');
    const { resetDevice: reset } = require('./reset') as typeof import('./reset');
    playbackStore.setState({ lastProgressByLesson: { l1: 0.5 } });
    await reset({
      clearPlayback,
      clearLog: async () => undefined,
      clearCatalogCache: async () => undefined,
    });
    expect(MeditationPlayer.dismiss).toHaveBeenCalledTimes(1);
    expect(playbackStore.getState().lastProgressByLesson).toEqual({});
  });
});
