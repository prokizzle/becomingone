// The production bind hook, wired to the real binder, per catalog (BOI-24, BOI-33).
import { fakeAccessToken } from './fakeAccessToken.testutil';
import type * as SignInBind from './signInBind';

const permanent = { access_token: fakeAccessToken({ session_id: 'sid-perm', is_anonymous: false }) };
const evidence = { provider: 'apple' as const, idToken: 'apple-id-token', nonce: 'raw-nonce' };

const mockSupabase = {
  functions: { invoke: jest.fn(async (..._args: unknown[]) => ({ error: null as unknown })) },
  auth: {
    getSession: jest.fn(async () => ({ data: { session: permanent as unknown }, error: null })),
    refreshSession: jest.fn(async () => ({ error: null as unknown })),
  },
};
const mockConfig = {
  IS_SHANKS_CATALOG: true,
  USE_SUPABASE: true,
  supabase: mockSupabase,
  onAnonymousSessionMinted: jest.fn(),
};

jest.mock('@sentry/react-native', () => ({
  addBreadcrumb: jest.fn(),
  captureMessage: jest.fn(),
  captureException: jest.fn(),
}));
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: { getItem: jest.fn(async () => null), setItem: jest.fn(async () => undefined) },
}));
jest.mock('./config', () => mockConfig);
jest.mock('react-native', () => ({ Platform: { OS: 'ios' } }));

function load(isShanks: boolean): typeof SignInBind {
  mockConfig.IS_SHANKS_CATALOG = isShanks;
  let loaded: typeof SignInBind | undefined;
  jest.isolateModules(() => {
    loaded = jest.requireActual<typeof SignInBind>('./signInBind');
  });
  if (!loaded) throw new Error('isolateModules did not load the module');
  return loaded;
}

beforeEach(() => {
  jest.clearAllMocks();
});

describe('bindSignIn (BOI-33)', () => {
  it('binds a Shanks sign-in to app=shanks with its id_token and raw nonce', async () => {
    const { SIGN_IN_BIND_APP, bindSignIn } = load(true);
    expect(SIGN_IN_BIND_APP).toBe('shanks');
    await expect(bindSignIn(permanent, evidence, 'linkIdentity')).resolves.toBe('done');
    expect(mockSupabase.functions.invoke).toHaveBeenCalledWith('bind-session', {
      body: { app: 'shanks', provider: 'apple', id_token: 'apple-id-token', nonce: 'raw-nonce' },
      headers: { Authorization: `Bearer ${permanent.access_token}` },
      signal: expect.any(Object),
    });
  });

  it('binds a BecomingOne sign-in to app=becomingone with its id_token and raw nonce (BOI-24)', async () => {
    const { SIGN_IN_BIND_APP, bindSignIn } = load(false);
    expect(SIGN_IN_BIND_APP).toBe('becomingone');
    await expect(bindSignIn(permanent, evidence, 'signInWithIdToken')).resolves.toBe('done');
    expect(mockSupabase.functions.invoke).toHaveBeenCalledWith('bind-session', {
      body: { app: 'becomingone', provider: 'apple', id_token: 'apple-id-token', nonce: 'raw-nonce' },
      headers: { Authorization: `Bearer ${permanent.access_token}` },
      signal: expect.any(Object),
    });
  });
});
