// Natural session completion: the root records each finished session in the practice log.
import React from 'react';
import { Text } from 'react-native';

import { render } from '../testing/render.testutil';

let mockFinished: ((lessonId: string | null, session?: unknown) => void) | null = null;
const mockRecordSession = jest.fn(async (_input: unknown) => undefined);

jest.mock('../practiceLog/appLog', () => ({
  appPracticeLog: { recordSession: (input: unknown) => mockRecordSession(input) },
}));
jest.mock('../wiring', () => ({
  playbackManager: {
    // The manager delivers the finished session's own snapshot; by default the one now playing.
    addFinishedListener: (cb: (lessonId: string | null, session: unknown) => void) => {
      mockFinished = (lessonId, session = MEDITATION_SNAPSHOT) => cb(lessonId, session);
      return () => undefined;
    },
  },
}));
const MEDITATION_SNAPSHOT = { lessonId: 'lesson-1', totalSeconds: 600, clientSessionId: 'client-session-1' };

const { useSessionLifecycle } = jest.requireActual<typeof import('./useSessionLifecycle')>('./useSessionLifecycle');

function Probe() {
  useSessionLifecycle();
  return <Text>probe</Text>;
}

beforeEach(() => {
  jest.clearAllMocks();
  mockFinished = null;
});

describe('useSessionLifecycle', () => {
  it('records the finished session from its own snapshot', async () => {
    await render(<Probe />);
    mockFinished?.('lesson-1');
    expect(mockRecordSession).toHaveBeenCalledWith({
      lessonId: 'lesson-1',
      durationSeconds: 600,
      completed: true,
      clientSessionId: 'client-session-1',
    });
  });

  it('records nothing without a lesson id, a matching snapshot or a client session id', async () => {
    await render(<Probe />);
    mockFinished?.(null);
    mockFinished?.('lesson-1', null);
    mockFinished?.('lesson-1', { ...MEDITATION_SNAPSHOT, lessonId: 'lesson-2' });
    mockFinished?.('lesson-1', { ...MEDITATION_SNAPSHOT, clientSessionId: '' });
    expect(mockRecordSession).not.toHaveBeenCalled();
  });

  it('logs a failed record instead of throwing', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    const failure = new Error('storage');
    mockRecordSession.mockRejectedValueOnce(failure);
    await render(<Probe />);
    mockFinished?.('lesson-1');
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(warn).toHaveBeenCalledWith('[session] recordSession failed', failure);
    warn.mockRestore();
  });
});
