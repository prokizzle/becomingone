// Natural session completion (BOI-33): recorded for the live account, but never while an account
// change has suspended completion, so a lesson finishing mid sign-out is not recorded under the next.
import React from 'react';
import { Text } from 'react-native';

import { render } from '../testing/render.testutil';

let mockFinished: ((lessonId: string | null) => void) | null = null;
const mockRecordSession = jest.fn(async (_input: unknown) => undefined);
const mockPush = jest.fn();

jest.mock('expo-router', () => ({ router: { push: (...args: unknown[]) => mockPush(...args) }, usePathname: () => '/player/lesson-1' }));
jest.mock('@sentry/react-native', () => ({ captureException: jest.fn() }));
jest.mock('../supabase/config', () => ({ USE_SUPABASE: true }));
jest.mock('../supabase/reflections', () => ({ recordSession: (input: unknown) => mockRecordSession(input) }));
jest.mock('./launchAuth', () => ({ startLaunchAuth: jest.fn(async () => undefined) }));
jest.mock('../playback/manager', () => ({
  playbackManager: {
    addFinishedListener: (cb: (lessonId: string | null) => void) => {
      mockFinished = cb;
      return () => undefined;
    },
  },
}));
jest.mock('../playback/store', () => ({
  usePlaybackStore: {
    getState: () => ({
      nowPlaying: { lessonId: 'lesson-1', totalSeconds: 600, clientSessionId: 'client-session-1' },
    }),
  },
}));

const { useSessionLifecycle } = jest.requireActual<typeof import('./useSessionLifecycle')>('./useSessionLifecycle');
const { signOutHoldingPlayback } = jest.requireActual<typeof import('../account/playbackHold')>('../account/playbackHold');

const idlePlayback = () => ({
  isPlaying: () => false,
  pause: jest.fn(),
  resume: jest.fn(async () => undefined),
  stop: jest.fn(async () => undefined),
  clear: jest.fn(),
});

const onFinished = jest.fn();
function Probe() {
  useSessionLifecycle(onFinished);
  return <Text>probe</Text>;
}

beforeEach(() => {
  jest.clearAllMocks();
});

describe('useSessionLifecycle completion (BOI-33)', () => {
  it('records the finished session and opens the reflection', async () => {
    await render(<Probe />);
    mockFinished?.('lesson-1');
    expect(mockRecordSession).toHaveBeenCalledWith({
      lessonId: 'lesson-1',
      durationSeconds: 600,
      clientSessionId: 'client-session-1',
    });
    expect(onFinished).toHaveBeenCalledWith('lesson-1');
    expect(mockPush).toHaveBeenCalledTimes(1);
  });

  it('records nothing and opens nothing for a finish during a sign-out that succeeds', async () => {
    await render(<Probe />);
    const playback = idlePlayback();
    await signOutHoldingPlayback(async () => {
      mockFinished?.('lesson-1');
      expect(mockRecordSession).not.toHaveBeenCalled();
      return 'anonymous' as const;
    }, playback);
    expect(mockRecordSession).not.toHaveBeenCalled();
    expect(onFinished).not.toHaveBeenCalled();
    expect(mockPush).not.toHaveBeenCalled();
  });

  it('delivers a finish held during a sign-out that fails, once, to the account still signed in', async () => {
    await render(<Probe />);
    const playback = { ...idlePlayback(), isPlaying: () => true };
    await expect(
      signOutHoldingPlayback(async () => {
        mockFinished?.('lesson-1');
        expect(mockRecordSession).not.toHaveBeenCalled();
        throw new Error('offline');
      }, playback),
    ).rejects.toThrow('offline');
    expect(mockRecordSession).toHaveBeenCalledTimes(1);
    expect(mockRecordSession).toHaveBeenCalledWith({
      lessonId: 'lesson-1',
      durationSeconds: 600,
      clientSessionId: 'client-session-1',
    });
    expect(onFinished).toHaveBeenCalledTimes(1);
    expect(mockPush).toHaveBeenCalledTimes(1);
    // The lesson already finished: nothing to resume.
    expect(playback.resume).not.toHaveBeenCalled();
  });
});
