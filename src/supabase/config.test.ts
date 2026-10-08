// Guards ensureSupabaseAuth's anonymous-mint notification (GOO-1009): the Shanks asserted bind
// hangs off it. config.ts is excluded from coverage (client construction), so these tests are what
// fails if ensureSupabaseAuth stops telling the registered listener about the session it minted.

import type * as Config from './config';

const mintedSession = { access_token: 'minted-access', user: { id: 'anon-uid' } };
const persistedSession = { access_token: 'persisted-access', user: { id: 'persisted-uid' } };

const mockAuth = {
  getSession: jest.fn(),
  signInAnonymously: jest.fn(),
};

jest.mock('@react-native-async-storage/async-storage', () => ({ __esModule: true, default: {} }));
jest.mock('@supabase/supabase-js', () => ({
  createClient: jest.fn(() => ({ auth: mockAuth })),
}));
// The Shanks catalog: USE_SUPABASE is on without the env flag.
jest.mock('expo-constants', () => ({
  __esModule: true,
  default: { expoConfig: { extra: { meditationCatalog: 'shanks' } } },
}));

/** A fresh copy of config.ts, so each test starts with no listener and no sign-in in flight. */
function loadConfig(): typeof Config {
  let loaded: typeof Config | undefined;
  jest.isolateModules(() => {
    loaded = jest.requireActual<typeof Config>('./config');
  });
  if (!loaded) throw new Error('isolateModules did not load config');
  return loaded;
}

beforeEach(() => {
  jest.clearAllMocks();
  mockAuth.getSession.mockResolvedValue({ data: { session: null }, error: null });
  mockAuth.signInAnonymously.mockResolvedValue({
    data: { user: mintedSession.user, session: mintedSession },
    error: null,
  });
});

describe('ensureSupabaseAuth anonymous-mint notification (GOO-1009)', () => {
  it('runs in the Shanks catalog', () => {
    const config = loadConfig();
    expect(config.IS_SHANKS_CATALOG).toBe(true);
    expect(config.USE_SUPABASE).toBe(true);
  });

  it('tells the registered listener about exactly the session signInAnonymously minted', async () => {
    const config = loadConfig();
    const listener = jest.fn();
    config.onAnonymousSessionMinted(listener);

    await expect(config.ensureSupabaseAuth()).resolves.toBe('anon-uid');

    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenCalledWith(mintedSession);
  });

  it('notifies once for concurrent callers that share one anonymous sign-in', async () => {
    const config = loadConfig();
    const listener = jest.fn();
    config.onAnonymousSessionMinted(listener);

    await Promise.all([config.ensureSupabaseAuth(), config.ensureSupabaseAuth()]);

    expect(mockAuth.signInAnonymously).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('does not fail the sign-in when the listener throws', async () => {
    const config = loadConfig();
    config.onAnonymousSessionMinted(() => {
      throw new Error('listener bug');
    });

    await expect(config.ensureSupabaseAuth()).resolves.toBe('anon-uid');
  });

  it('does not notify when a persisted session is reused', async () => {
    mockAuth.getSession.mockResolvedValue({ data: { session: persistedSession }, error: null });
    const config = loadConfig();
    const listener = jest.fn();
    config.onAnonymousSessionMinted(listener);

    await expect(config.ensureSupabaseAuth()).resolves.toBe('persisted-uid');

    expect(mockAuth.signInAnonymously).not.toHaveBeenCalled();
    expect(listener).not.toHaveBeenCalled();
  });

  it('does not notify when signInAnonymously returns no session', async () => {
    mockAuth.signInAnonymously.mockResolvedValue({
      data: { user: mintedSession.user, session: null },
      error: null,
    });
    const config = loadConfig();
    const listener = jest.fn();
    config.onAnonymousSessionMinted(listener);

    await expect(config.ensureSupabaseAuth()).resolves.toBe('anon-uid');

    expect(listener).not.toHaveBeenCalled();
  });

  it('mints without a listener registered', async () => {
    const config = loadConfig();
    await expect(config.ensureSupabaseAuth()).resolves.toBe('anon-uid');
  });

  it('does not notify when the anonymous sign-in fails', async () => {
    const signInError = new Error('anonymous sign-in disabled');
    mockAuth.signInAnonymously.mockResolvedValue({ data: { user: null, session: null }, error: signInError });
    const config = loadConfig();
    const listener = jest.fn();
    config.onAnonymousSessionMinted(listener);

    await expect(config.ensureSupabaseAuth()).rejects.toBe(signInError);

    expect(listener).not.toHaveBeenCalled();
  });
});
