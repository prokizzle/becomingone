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
const mockCreateClient = jest.fn((..._args: unknown[]) => ({ auth: mockAuth }));
jest.mock('@supabase/supabase-js', () => ({
  createClient: (...args: unknown[]) => mockCreateClient(...args),
}));
// BecomingOne behind the Supabase flag: the one build that still signs in to Supabase (goodparts-dfkb).
// A test sets `mockCatalogName` to 'shanks' for the static path and restores it.
let mockCatalogName = 'becomingone';
jest.mock('expo-constants', () => ({
  __esModule: true,
  default: { expoConfig: { extra: { get meditationCatalog() { return mockCatalogName; } } } },
}));
process.env.EXPO_PUBLIC_USE_SUPABASE = 'true';

function clientAuthOptions(): Record<string, unknown> {
  expect(mockCreateClient).toHaveBeenCalledTimes(1);
  const options = (mockCreateClient.mock.calls[0] as unknown[])[2] as { auth: Record<string, unknown> };
  return options.auth;
}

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
  it('runs for BecomingOne behind the flag', () => {
    const config = loadConfig();
    expect(config.IS_SHANKS_CATALOG).toBe(false);
    expect(config.CATALOG_SOURCE).toBe('supabase');
    expect(config.USE_SUPABASE).toBe(true);
    expect(config.USE_FIREBASE_CATALOG).toBe(false);
    expect(config.STATIC_CATALOG_URL).toBeNull();
    expect(clientAuthOptions()).toMatchObject({ persistSession: true, autoRefreshToken: true });
  });

  it('on the static path, the client neither loads the stored session nor refreshes it', () => {
    // An upgraded Shanks phone still holds its old session; only the local account may read it
    // (localAccountInstance.ts takes the uid over and removes the key), and nothing may call the
    // retired backend to refresh or revoke it.
    mockCatalogName = 'shanks';
    try {
      const config = loadConfig();
      expect(config.CATALOG_SOURCE).toBe('static');
      expect(clientAuthOptions()).toMatchObject({ persistSession: false, autoRefreshToken: false });
    } finally {
      mockCatalogName = 'becomingone';
    }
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
