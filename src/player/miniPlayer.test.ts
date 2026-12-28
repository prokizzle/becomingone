import type { PlaybackStoreState } from '@prokizzle/meditation-playback';
import { openSessionFor, selectMiniPlayerVisible, togglePlayFor } from './miniPlayer';

function controls(currentLesson: string | null) {
  return {
    currentLesson,
    toggle: jest.fn(async () => undefined),
    startSession: jest.fn(async (_id: string) => undefined),
    open: jest.fn(),
  };
}

describe('mini player play button', () => {
  it('after relaunch, tapping play with no loaded session calls startSession for the saved lesson', async () => {
    const c = controls(null);
    await togglePlayFor('saved-lesson', 'idle', c);
    expect(c.startSession).toHaveBeenCalledWith('saved-lesson');
    expect(c.toggle).not.toHaveBeenCalled();
  });

  it('toggles the session the engine holds', async () => {
    const c = controls('l1');
    await togglePlayFor('l1', 'playing', c);
    expect(c.toggle).toHaveBeenCalledTimes(1);
    expect(c.startSession).not.toHaveBeenCalled();
  });

  it('does nothing while the session loads, or with no lesson', async () => {
    const c = controls('l1');
    await togglePlayFor('l1', 'loading', c);
    await togglePlayFor(undefined, 'idle', c);
    expect(c.toggle).not.toHaveBeenCalled();
    expect(c.startSession).not.toHaveBeenCalled();
  });
});

describe('opening the saved session', () => {
  it('opens the player on the loaded session, and loads a session the engine does not hold', async () => {
    const loaded = controls('l1');
    await openSessionFor('l1', loaded);
    expect(loaded.open).toHaveBeenCalledTimes(1);
    expect(loaded.startSession).not.toHaveBeenCalled();

    const relaunched = controls(null);
    await openSessionFor('l1', relaunched);
    expect(relaunched.startSession).toHaveBeenCalledWith('l1');
    expect(relaunched.open).not.toHaveBeenCalled();
  });
});

describe('selectMiniPlayerVisible', () => {
  const base = {
    hasHydrated: true,
    nowPlaying: { lessonId: 'l1', title: 'T', meta: '', coverKey: null, totalSeconds: 60, clientSessionId: 'c' },
    playbackState: 'idle',
    lastProgressByLesson: { l1: 0.4 },
  } as unknown as PlaybackStoreState;

  it('shows a saved session once hydrated', () => {
    expect(selectMiniPlayerVisible(base)).toBe(true);
    expect(selectMiniPlayerVisible({ ...base, hasHydrated: false })).toBe(false);
  });

  it('hides a finished session and one with no saved position', () => {
    expect(selectMiniPlayerVisible({ ...base, playbackState: 'finished' })).toBe(false);
    expect(selectMiniPlayerVisible({ ...base, lastProgressByLesson: {} })).toBe(false);
    expect(selectMiniPlayerVisible({ ...base, nowPlaying: null })).toBe(false);
  });
});
