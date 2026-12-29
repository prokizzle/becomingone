import type { PlaybackState } from '@prokizzle/meditation-playback';
import { createDefaultSessionMinutes, openingSessionMinutes } from './sessionLength';

interface Snapshot {
  lessonId: string;
  sessionMinutes?: number;
}

function build(nowPlaying: Snapshot | null, playbackState: PlaybackState, stored: number | null) {
  const preference = { load: jest.fn(async () => stored) };
  const defaultMinutes = createDefaultSessionMinutes({
    getState: () => ({ nowPlaying, playbackState }),
    preference,
    listenerId: 'device',
  });
  return { defaultMinutes, preference };
}

describe('createDefaultSessionMinutes', () => {
  it('a new session opens at the listener’s default when the recording is shorter', async () => {
    const { defaultMinutes, preference } = build(null, 'idle', 20);
    await expect(defaultMinutes('a', 5)).resolves.toBe(20);
    expect(preference.load).toHaveBeenCalledWith('device');
  });

  it('a recording that already reaches the default plays as recorded', async () => {
    await expect(build(null, 'idle', 10).defaultMinutes('a', 12.3)).resolves.toBeNull();
  });

  it('with no default stored, the session plays as recorded', async () => {
    await expect(build(null, 'idle', null).defaultMinutes('a', 5)).resolves.toBeNull();
  });

  it('the session in progress keeps the length it plays at', async () => {
    const { defaultMinutes, preference } = build({ lessonId: 'a', sessionMinutes: 30 }, 'playing', 10);
    await expect(defaultMinutes('a', 5)).resolves.toBe(30);
    await expect(build({ lessonId: 'a' }, 'paused', 10).defaultMinutes('a', 5)).resolves.toBeNull();
    expect(preference.load).not.toHaveBeenCalled();
  });

  it('a saved session reopened after a relaunch keeps its length', async () => {
    await expect(build({ lessonId: 'a', sessionMinutes: 45 }, 'idle', 10).defaultMinutes('a', 5)).resolves.toBe(45);
    await expect(build({ lessonId: 'a' }, 'idle', 10).defaultMinutes('a', 5)).resolves.toBeNull();
  });

  it('another lesson in the store does not decide this one’s length', async () => {
    await expect(build({ lessonId: 'b', sessionMinutes: 45 }, 'playing', 15).defaultMinutes('a', 5)).resolves.toBe(15);
  });
});

describe('openingSessionMinutes', () => {
  it('uses the stored default only for a lesson the store does not hold', () => {
    expect(openingSessionMinutes({ nowPlaying: null, playbackState: 'idle' }, 'a', 20, 5)).toBe(20);
    expect(openingSessionMinutes({ nowPlaying: { lessonId: 'a' }, playbackState: 'idle' }, 'a', 20, 5)).toBeNull();
    expect(
      openingSessionMinutes({ nowPlaying: { lessonId: 'a', sessionMinutes: 30 }, playbackState: 'playing' }, 'a', 20, 5),
    ).toBe(30);
  });
});
