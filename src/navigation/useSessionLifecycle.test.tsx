// Natural session completion (BOI-33): recorded for the live account, but never while an account
// change has suspended completion, so a lesson finishing mid sign-out is not recorded under the next.
import React from 'react';
import { Text } from 'react-native';

import { render } from '../testing/render.testutil';

let mockFinished: ((lessonId: string | null, session?: unknown) => void) | null = null;
const mockRecordSession = jest.fn(async (_input: unknown) => undefined);
const mockPush = jest.fn();

jest.mock('expo-router', () => ({ router: { push: (...args: unknown[]) => mockPush(...args) }, usePathname: () => '/player/lesson-1' }));
jest.mock('@sentry/react-native', () => ({ captureException: jest.fn() }));
jest.mock('../supabase/config', () => ({ USE_SUPABASE: true, USE_FIREBASE_CATALOG: false, CATALOG_SOURCE: 'supabase' }));
jest.mock('../supabase/reflections', () => ({ recordSession: (input: unknown) => mockRecordSession(input) }));
jest.mock('./launchAuth', () => ({ startLaunchAuth: jest.fn(async () => undefined) }));
jest.mock('../playback/manager', () => ({
  playbackManager: {
    // The manager delivers the finished session's own snapshot; by default the one now playing.
    addFinishedListener: (cb: (lessonId: string | null, session: unknown) => void) => {
      mockFinished = (lessonId, session = mockNowPlaying) => cb(lessonId, session);
      return () => undefined;
    },
  },
}));
const MEDITATION_SNAPSHOT = { lessonId: 'lesson-1', totalSeconds: 600, clientSessionId: 'client-session-1' };
let mockNowPlaying: Record<string, unknown> = MEDITATION_SNAPSHOT;
jest.mock('../playback/store', () => ({
  usePlaybackStore: {
    getState: () => ({ nowPlaying: mockNowPlaying }),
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
const onTalkFinished = jest.fn();
function Probe() {
  useSessionLifecycle(onFinished, onTalkFinished);
  return <Text>probe</Text>;
}

beforeEach(() => {
  jest.clearAllMocks();
  mockNowPlaying = MEDITATION_SNAPSHOT;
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

describe('a finished talk (SAT-130)', () => {
  it('is recorded, but is not the day\'s meditation and opens no reflection', async () => {
    mockNowPlaying = { lessonId: 'shanks-talk-1', totalSeconds: 612, clientSessionId: 'client-talk-1', kind: 'talk' };
    await render(<Probe />);
    mockFinished?.('shanks-talk-1');
    expect(mockRecordSession).toHaveBeenCalledWith({
      lessonId: 'shanks-talk-1',
      durationSeconds: 612,
      clientSessionId: 'client-talk-1',
    });
    expect(onFinished).not.toHaveBeenCalled();
    expect(mockPush).not.toHaveBeenCalled();
    expect(onTalkFinished).toHaveBeenCalledWith('shanks-talk-1', '/player/lesson-1');
  });

  it('a meditation still finishes as before and never reaches the talk callback', async () => {
    await render(<Probe />);
    mockFinished?.('lesson-1');
    expect(onFinished).toHaveBeenCalledWith('lesson-1');
    expect(onTalkFinished).not.toHaveBeenCalled();
  });
});

describe('the finished session, not the one loading next (SAT-130, #1034)', () => {
  it('an outgoing talk finishing after the next meditation replaced nowPlaying is still a talk', async () => {
    // loadSession already put the incoming meditation in the store...
    mockNowPlaying = MEDITATION_SNAPSHOT;
    await render(<Probe />);
    // ...when the outgoing talk finishes; the manager delivers the talk's own snapshot.
    mockFinished?.('shanks-talk-1', { lessonId: 'shanks-talk-1', totalSeconds: 612, clientSessionId: 'client-talk-1', kind: 'talk' });
    expect(onFinished).not.toHaveBeenCalled();
    expect(mockPush).not.toHaveBeenCalled();
    expect(onTalkFinished).toHaveBeenCalledWith('shanks-talk-1', '/player/lesson-1');
    expect(mockRecordSession).toHaveBeenCalledWith({
      lessonId: 'shanks-talk-1',
      durationSeconds: 612,
      clientSessionId: 'client-talk-1',
    });
  });

  it('a finish with no session (the engine was stopped) records nothing', async () => {
    await render(<Probe />);
    mockFinished?.('lesson-1', null);
    expect(mockRecordSession).not.toHaveBeenCalled();
    expect(onFinished).toHaveBeenCalledWith('lesson-1');
  });
});
