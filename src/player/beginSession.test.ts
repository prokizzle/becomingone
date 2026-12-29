// A tap that starts a session: a failure is shown, never thrown, and a different session in
// progress is replaced only after the listener says so.
import type { PlaybackState } from '@prokizzle/meditation-playback';
import { Alert } from 'react-native';
import { beginSession, REPLACE_COPY, START_FAILED_COPY } from './beginSession';

const mockStart = jest.fn(async (_id: string, _options?: unknown) => undefined);
const mockState = {
  nowPlaying: null as { lessonId: string } | null,
  playbackState: 'idle' as PlaybackState,
};

jest.mock('react-native', () => ({ Alert: { alert: jest.fn() } }));
jest.mock('./startSession', () => ({ startSession: (id: string, options?: unknown) => mockStart(id, options) }));
jest.mock('../wiring', () => ({ playbackStore: { getState: () => mockState } }));

type Button = { text?: string; style?: string; onPress?: () => void };
const alert = jest.mocked(Alert.alert);

/** Answers the replace dialog with the button labelled `text`, or dismisses it with null. */
function answer(text: string | null) {
  alert.mockImplementationOnce((_title, _message, buttons, options) => {
    if (text === null) (options as { onDismiss?: () => void } | undefined)?.onDismiss?.();
    else (buttons as Button[]).find((b) => b.text === text)?.onPress?.();
  });
}

beforeEach(() => {
  jest.clearAllMocks();
  mockState.nowPlaying = null;
  mockState.playbackState = 'idle';
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
});

describe('beginSession', () => {
  it('starts at once when nothing is in progress, with the chosen length', async () => {
    await beginSession('a', { sessionMinutes: 20 });
    expect(alert).not.toHaveBeenCalled();
    expect(mockStart).toHaveBeenCalledWith('a', { sessionMinutes: 20 });
  });

  it('the session in progress just resumes, without asking', async () => {
    mockState.nowPlaying = { lessonId: 'a' };
    mockState.playbackState = 'playing';
    await beginSession('a');
    expect(alert).not.toHaveBeenCalled();
    expect(mockStart).toHaveBeenCalledWith('a', undefined);
  });

  it.each(['loading', 'ready', 'playing', 'paused'] as const)(
    'asks before replacing a different session that is %s, and replaces it on yes',
    async (playbackState) => {
      mockState.nowPlaying = { lessonId: 'b' };
      mockState.playbackState = playbackState;
      answer(REPLACE_COPY.confirm);
      await beginSession('a');
      expect(alert.mock.calls[0][0]).toBe(REPLACE_COPY.title);
      expect(mockStart).toHaveBeenCalledWith('a', undefined);
    },
  );

  it('keeps the session in progress when the listener cancels or dismisses', async () => {
    mockState.nowPlaying = { lessonId: 'b' };
    mockState.playbackState = 'playing';
    answer(REPLACE_COPY.cancel);
    await beginSession('a');
    answer(null);
    await beginSession('a');
    expect(mockStart).not.toHaveBeenCalled();
  });

  it('a finished session is replaced without asking', async () => {
    mockState.nowPlaying = { lessonId: 'b' };
    mockState.playbackState = 'finished';
    await beginSession('a');
    expect(alert).not.toHaveBeenCalled();
    expect(mockStart).toHaveBeenCalled();
  });

  it('a start that fails is logged and shown, never thrown', async () => {
    mockStart.mockRejectedValueOnce(new Error('offline'));
    await expect(beginSession('a')).resolves.toBeUndefined();
    expect(console.warn).toHaveBeenCalledWith('[player] start_session_failed', expect.any(Error));
    expect(alert).toHaveBeenCalledWith(START_FAILED_COPY.title, START_FAILED_COPY.message);
  });
});
