const mockRpc = jest.fn();
const mockSetHeader = jest.fn();
const mockGetUser = jest.fn();
const mockSignOut = jest.fn();
const mockEnsure = jest.fn();
const mockStop = jest.fn();
const mockClearPlayback = jest.fn();
const mockCapture = jest.fn();

jest.mock('@sentry/react-native', () => ({ captureException: (...args: unknown[]) => mockCapture(...args) }));
const mockRemoveItem = jest.fn();
jest.mock('@react-native-async-storage/async-storage', () => ({ removeItem: (key: string) => mockRemoveItem(key) }));
jest.mock('./config', () => ({
  AUTH_STORAGE_KEY: 'sb-test-auth-token',
  ensureSupabaseAuth: () => mockEnsure(),
  supabase: {
    auth: { getUser: () => mockGetUser(), signOut: (...args: unknown[]) => mockSignOut(...args) },
    rpc: (...args: unknown[]) => {
      mockRpc(...args);
      return { setHeader: (...h: unknown[]) => mockSetHeader(...h) };
    },
  },
}));
jest.mock('./accountLinkClient', () => ({ EXPECTED_CALLER_HEADER: 'x-goodparts-expected-uid' }));
jest.mock('../playback/manager', () => ({ playbackManager: { stop: () => mockStop() } }));
const mockSetPlayback = jest.fn();
jest.mock('../playback/store', () => ({
  usePlaybackStore: {
    getState: () => ({ clear: mockClearPlayback }),
    setState: (patch: unknown) => mockSetPlayback(patch),
  },
}));

const { deleteMyData } = jest.requireActual<typeof import('./deletionClient')>('./deletionClient');

const UID = 'anon-1';

beforeEach(() => {
  jest.clearAllMocks();
  mockGetUser.mockResolvedValue({ data: { user: { id: UID } }, error: null });
  mockSetHeader.mockResolvedValue({ error: null });
  mockSignOut.mockResolvedValue({ error: null });
  mockEnsure.mockResolvedValue({});
  mockStop.mockResolvedValue(undefined);
  mockRemoveItem.mockResolvedValue(undefined);
});

describe('deleteMyData wiring (SAT-139)', () => {
  it('delete_account pinned to the confirmed uid, then the phone, a local sign-out and a fresh anonymous account', async () => {
    const clear = jest.fn(async () => undefined);
    await expect(deleteMyData(UID, clear)).resolves.toEqual({ deviceCleared: true, session: 'anonymous' });
    expect(mockRpc).toHaveBeenCalledWith('delete_account');
    expect(mockSetHeader).toHaveBeenCalledWith('x-goodparts-expected-uid', UID);
    expect(clear).toHaveBeenCalled();
    expect(mockSignOut).toHaveBeenCalledWith({ scope: 'local' });
    expect(mockEnsure).toHaveBeenCalled();
    expect(mockStop).toHaveBeenCalled();
    expect(mockClearPlayback).toHaveBeenCalled();
    expect(mockSetPlayback).toHaveBeenCalledWith({ lastProgress: 0, lastProgressByLesson: {} });
  });

  it('offline: getUser fails, so nothing is deleted and the phone is untouched', async () => {
    mockGetUser.mockResolvedValue({ data: { user: null }, error: { name: 'AuthRetryableFetchError' } });
    const clear = jest.fn(async () => undefined);
    await expect(deleteMyData(UID, clear)).rejects.toMatchObject({ reason: 'no-session' });
    expect(mockRpc).not.toHaveBeenCalled();
    expect(clear).not.toHaveBeenCalled();
    expect(mockStop).not.toHaveBeenCalled();
  });

  it('a failed RPC throws and leaves the phone as it was', async () => {
    mockSetHeader.mockResolvedValue({ error: { code: '28000', message: 'session_mismatch' } });
    const clear = jest.fn(async () => undefined);
    await expect(deleteMyData(UID, clear)).rejects.toEqual({ code: '28000', message: 'session_mismatch' });
    expect(clear).not.toHaveBeenCalled();
  });

  it('a failed sign-out removes the stored session before a new anonymous account starts', async () => {
    mockSignOut.mockResolvedValue({ error: new Error('offline') });
    await expect(deleteMyData(UID, async () => undefined)).resolves.toEqual({ deviceCleared: true, session: 'anonymous' });
    expect(mockRemoveItem).toHaveBeenCalledWith('sb-test-auth-token');
    expect(mockRemoveItem.mock.invocationCallOrder[0]).toBeLessThan(mockEnsure.mock.invocationCallOrder[0]);
  });

  it('if the stored session cannot be removed either, no new session starts and the result says so', async () => {
    mockSignOut.mockResolvedValue({ error: new Error('offline') });
    mockRemoveItem.mockRejectedValue(new Error('storage'));
    await expect(deleteMyData(UID, async () => undefined)).resolves.toEqual({ deviceCleared: true, session: 'stale' });
    expect(mockEnsure).not.toHaveBeenCalled();
  });

  it('a failed sign-out or playback stop after the delete is only reported', async () => {
    mockSignOut.mockResolvedValue({ error: new Error('gone') });
    mockStop.mockRejectedValue(new Error('engine'));
    await expect(deleteMyData(UID, async () => undefined)).resolves.toEqual({ deviceCleared: true, session: 'anonymous' });
    expect(mockCapture).toHaveBeenCalledWith(expect.any(Error), { tags: { area: 'deletion', event: 'sign_out_after_delete_failed' } });
    expect(mockCapture).toHaveBeenCalledWith(expect.any(Error), { tags: { area: 'deletion', event: 'stop_playback_after_delete_failed' } });
    expect(mockClearPlayback).toHaveBeenCalled();
  });
});
