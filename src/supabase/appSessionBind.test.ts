import { fakeAccessToken } from './fakeAccessToken.testutil';
import type * as AppSessionBind from './appSessionBind';
import type * as SignInActivity from './signInActivity';

const anonymous = { access_token: fakeAccessToken({ session_id: 'sid-anon', is_anonymous: true }) };
const permanent = { access_token: fakeAccessToken({ session_id: 'sid-perm', is_anonymous: false }) };

const mockSentry = {
  addBreadcrumb: jest.fn(),
  captureMessage: jest.fn(),
  captureException: jest.fn(),
};
const mockStorage = new Map<string, string>();
const mockAsyncStorage = {
  getItem: jest.fn(async (key: string) => mockStorage.get(key) ?? null),
  setItem: jest.fn(async (key: string, value: string) => {
    mockStorage.set(key, value);
  }),
};
const mockSupabase = {
  functions: { invoke: jest.fn(async (..._args: unknown[]) => ({ error: null as unknown })) },
  auth: {
    getSession: jest.fn(async () => ({ data: { session: anonymous as unknown }, error: null })),
    refreshSession: jest.fn(async () => ({ error: null as unknown })),
  },
};
const mockConfig = {
  IS_SHANKS_CATALOG: true,
  USE_SUPABASE: true,
  supabase: mockSupabase,
  onAnonymousSessionMinted: jest.fn(),
};
const mockPlatform = { OS: 'ios' };
const mockSwitch = { becomingOneEnabled: true };

jest.mock('@sentry/react-native', () => mockSentry);
jest.mock('@react-native-async-storage/async-storage', () => ({ __esModule: true, default: mockAsyncStorage }));
jest.mock('react-native', () => ({ Platform: mockPlatform }));
jest.mock('./config', () => mockConfig);
jest.mock('./catalogBind', () => ({
  ...jest.requireActual('./catalogBind'),
  get BECOMINGONE_BIND_ENABLED() {
    return mockSwitch.becomingOneEnabled;
  },
}));

type Module = typeof AppSessionBind;
type Activity = typeof SignInActivity;
type Catalog = 'shanks' | 'becomingone';

interface LoadOptions {
  catalog?: Catalog;
  useSupabase?: boolean;
  becomingOneEnabled?: boolean;
  platform?: string;
}

/** A fresh copy of the module (and the sign-in tracker it reads), as a fresh launch would load it. */
function loadWithActivity(options: LoadOptions = {}): { module: Module; activity: Activity } {
  const catalog = options.catalog ?? 'shanks';
  mockConfig.IS_SHANKS_CATALOG = catalog === 'shanks';
  mockConfig.USE_SUPABASE = options.useSupabase ?? true;
  mockSwitch.becomingOneEnabled = options.becomingOneEnabled ?? true;
  mockPlatform.OS = options.platform ?? 'ios';
  const loaded: { module?: Module; activity?: Activity } = {};
  jest.isolateModules(() => {
    loaded.module = jest.requireActual<Module>('./appSessionBind');
    loaded.activity = jest.requireActual<Activity>('./signInActivity');
  });
  if (!loaded.module || !loaded.activity) throw new Error('isolateModules did not load the module');
  return { module: loaded.module, activity: loaded.activity };
}

function load(options: LoadOptions = {}): Module {
  return loadWithActivity(options).module;
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

function httpError(status: number, code: string) {
  return {
    error: Object.assign(new Error('x'), {
      name: 'FunctionsHttpError',
      context: { status, json: async () => ({ error: code }) },
    }),
  };
}

beforeEach(() => {
  jest.clearAllMocks();
  mockStorage.clear();
});

describe('appSessionBind wiring: the Shanks catalog (GOO-1009, unchanged)', () => {
  it('registers the anonymous-mint listener in the Shanks catalog, which binds that session', async () => {
    expect(load().BUILD_BIND_APP).toBe('shanks');
    expect(mockConfig.onAnonymousSessionMinted).toHaveBeenCalledTimes(1);
    const listener = mockConfig.onAnonymousSessionMinted.mock.calls[0][0] as (s: unknown) => void;
    listener(anonymous);
    await flush();
    expect(mockSupabase.functions.invoke).toHaveBeenCalledWith('bind-session', {
      body: { app: 'shanks' },
      headers: { Authorization: `Bearer ${anonymous.access_token}` },
      signal: expect.any(Object),
    });
    expect(mockStorage.get('shanks:bound:sid-anon')).toBe('1');
    expect(mockSupabase.auth.refreshSession).toHaveBeenCalledTimes(1);
  });

  it('ensures the live anonymous session is bound on launch, once per session', async () => {
    const { ensureAppSessionBound } = load();
    await expect(ensureAppSessionBound()).resolves.toBe('done');
    await expect(ensureAppSessionBound()).resolves.toBe('attempted');
    expect(mockSupabase.functions.invoke).toHaveBeenCalledTimes(1);
    // The next launch sees the stored marker.
    await expect(load().ensureAppSessionBound()).resolves.toBe('marked');
  });

  it('binds an Apple sign-in with its id_token and raw nonce, reporting neither', async () => {
    const { bindAppSignIn } = load();
    mockSupabase.functions.invoke.mockResolvedValueOnce({
      error: Object.assign(new Error('x'), {
        name: 'FunctionsHttpError',
        context: { status: 403, json: async () => ({ error: 'nonce_mismatch' }) },
      }),
    });
    const outcome = await bindAppSignIn(
      permanent,
      { provider: 'apple', idToken: 'ID-TOKEN-SECRET', nonce: 'NONCE-SECRET' },
      'linkIdentity',
    );
    expect(outcome).toBe('refused');
    expect(mockSupabase.functions.invoke.mock.calls[0][1]).toMatchObject({
      body: { app: 'shanks', provider: 'apple', id_token: 'ID-TOKEN-SECRET', nonce: 'NONCE-SECRET' },
    });
    expect(mockSentry.captureMessage).toHaveBeenCalledWith('bind-session refused', {
      level: 'warning',
      tags: expect.objectContaining({ code: 'nonce_mismatch', provider: 'apple' }),
    });
    expect(JSON.stringify([
      mockSentry.addBreadcrumb.mock.calls,
      mockSentry.captureMessage.mock.calls,
      mockSentry.captureException.mock.calls,
    ])).not.toMatch(/SECRET/);
  });

  it('reports an outage as one exception whose message carries nothing from the request', async () => {
    const { bindAppSignIn } = load();
    const outage = { error: Object.assign(new Error('x'), { name: 'FunctionsFetchError' }) };
    mockSupabase.functions.invoke.mockResolvedValueOnce(outage).mockResolvedValueOnce(outage);
    jest.useFakeTimers();
    const pending = bindAppSignIn(permanent, { provider: 'apple', idToken: 'ID-TOKEN-SECRET' }, 'signInWithIdToken');
    await jest.advanceTimersByTimeAsync(1000);
    jest.useRealTimers();
    await expect(pending).resolves.toBe('failed');
    expect(mockSentry.captureException).toHaveBeenCalledTimes(1);
    const [error, context] = mockSentry.captureException.mock.calls[0];
    expect((error as Error).message).toBe('bind-session failed');
    expect(context).toEqual({ tags: expect.objectContaining({ failure: 'FunctionsFetchError' }) });
    expect(mockSentry.addBreadcrumb).toHaveBeenCalledWith(expect.objectContaining({ category: 'auth', level: 'warning' }));
  });

  it('reads an unreadable marker store as unmarked and breadcrumbs a failed marker write', async () => {
    const { ensureAppSessionBound } = load();
    mockAsyncStorage.getItem.mockRejectedValueOnce(new Error('disk'));
    mockAsyncStorage.setItem.mockRejectedValueOnce(new Error('disk'));
    await expect(ensureAppSessionBound()).resolves.toBe('done');
    expect(mockSentry.addBreadcrumb).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'bind marker not saved', level: 'warning' }),
    );
  });

  it('breadcrumbs a launch bind that fails outright', async () => {
    const { ensureAppSessionBound } = load();
    mockSupabase.auth.getSession.mockRejectedValueOnce(new Error('storage'));
    await expect(ensureAppSessionBound()).resolves.toBe('error');
    expect(mockSentry.addBreadcrumb).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'launch bind failed', level: 'warning' }),
    );
  });

  it('skips the refresh when a sign-in starts while the launch bind is in flight', async () => {
    const { module, activity } = loadWithActivity();
    let release: () => void = () => undefined;
    let signIn: Promise<void> = Promise.resolve();
    mockSupabase.functions.invoke.mockImplementationOnce(async () => {
      signIn = activity.trackSignIn(() => new Promise<void>((resolve) => {
        release = resolve;
      }));
      return { error: null };
    });
    await expect(module.ensureAppSessionBound()).resolves.toBe('done');
    await flush();
    expect(mockSupabase.auth.refreshSession).not.toHaveBeenCalled();
    expect(mockSentry.addBreadcrumb).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'bind-session refresh skipped: sign-in active' }),
    );
    release();
    await signIn;
  });
});

describe('appSessionBind wiring: the BecomingOne catalog (BOI-24)', () => {
  const becomingOne = (options: LoadOptions = {}) => loadWithActivity({ catalog: 'becomingone', ...options });

  it('binds each anonymous session it is told about to app=becomingone, and stores its marker', async () => {
    const { module } = becomingOne();
    expect(module.BUILD_BIND_APP).toBe('becomingone');
    expect(mockConfig.onAnonymousSessionMinted).toHaveBeenCalledTimes(1);
    const listener = mockConfig.onAnonymousSessionMinted.mock.calls[0][0] as (s: unknown) => void;
    listener(anonymous);
    await flush();
    expect(mockSupabase.functions.invoke).toHaveBeenCalledWith('bind-session', {
      body: { app: 'becomingone' },
      headers: { Authorization: `Bearer ${anonymous.access_token}` },
      signal: expect.any(Object),
    });
    expect(mockStorage.get('becomingone:bound:sid-anon')).toBe('1');
    expect(mockSupabase.auth.refreshSession).toHaveBeenCalledTimes(1);
  });

  it('ensures the live anonymous session is bound on launch, once per session per launch', async () => {
    const { module } = becomingOne();
    await expect(module.ensureAppSessionBound()).resolves.toBe('done');
    await expect(module.ensureAppSessionBound()).resolves.toBe('attempted');
    expect(mockSupabase.functions.invoke).toHaveBeenCalledTimes(1);
    expect(mockSupabase.functions.invoke.mock.calls[0][1]).toMatchObject({ body: { app: 'becomingone' } });
    await expect(becomingOne().module.ensureAppSessionBound()).resolves.toBe('marked');
  });

  it('stands aside on launch while a sign-in runs', async () => {
    const { module, activity } = becomingOne();
    let release: () => void = () => undefined;
    const signIn = activity.trackSignIn(() => new Promise<void>((resolve) => {
      release = resolve;
    }));
    await expect(module.ensureAppSessionBound()).resolves.toBe('sign-in-active');
    expect(mockSupabase.functions.invoke).not.toHaveBeenCalled();
    release();
    await signIn;
  });

  it('stores a marker after a 409 conflict, as after a 200', async () => {
    const { module } = becomingOne();
    mockSupabase.functions.invoke.mockResolvedValueOnce(httpError(409, 'conflict'));
    await expect(module.ensureAppSessionBound()).resolves.toBe('done');
    expect(mockStorage.get('becomingone:bound:sid-anon')).toBe('1');
  });

  it('stores no marker after a 403 refusal on launch', async () => {
    const { module } = becomingOne();
    mockSupabase.functions.invoke.mockResolvedValueOnce(httpError(403, 'identity_mismatch'));
    await expect(module.ensureAppSessionBound()).resolves.toBe('refused');
    expect(mockStorage.size).toBe(0);
    expect(mockSentry.captureException).not.toHaveBeenCalled();
  });

  it.each([
    ['apple', 'linkIdentity', { provider: 'apple' as const, idToken: 'ID-TOKEN-SECRET', nonce: 'NONCE-SECRET' }],
    ['apple', 'signInWithIdToken', { provider: 'apple' as const, idToken: 'ID-TOKEN-SECRET', nonce: 'NONCE-SECRET' }],
    ['google', 'linkIdentity', { provider: 'google' as const, idToken: 'ID-TOKEN-SECRET' }],
    ['google', 'signInWithIdToken', { provider: 'google' as const, idToken: 'ID-TOKEN-SECRET' }],
  ] as const)('binds an iOS %s sign-in after %s with its id_token, then refreshes', async (_provider, site, evidence) => {
    const { bindAppSignIn } = becomingOne().module;
    mockSupabase.auth.getSession.mockResolvedValueOnce({ data: { session: permanent }, error: null });
    await expect(bindAppSignIn(permanent, evidence, site)).resolves.toBe('done');
    expect(mockSupabase.functions.invoke.mock.calls[0][1]).toMatchObject({
      body: { app: 'becomingone', provider: evidence.provider, id_token: 'ID-TOKEN-SECRET', ...('nonce' in evidence ? { nonce: 'NONCE-SECRET' } : {}) },
      headers: { Authorization: `Bearer ${permanent.access_token}` },
    });
    await flush();
    expect(mockSupabase.auth.refreshSession).toHaveBeenCalledTimes(1);
  });

  it('skips an Android Google sign-in without a request: bind-session maps no BecomingOne Android client', async () => {
    const { bindAppSignIn } = becomingOne({ platform: 'android' }).module;
    const outcome = await bindAppSignIn(permanent, { provider: 'google', idToken: 'ID-TOKEN-SECRET' }, 'linkIdentity');
    expect(outcome).toBe('skipped');
    expect(mockSupabase.functions.invoke).not.toHaveBeenCalled();
    expect(mockSentry.addBreadcrumb).toHaveBeenCalledWith(
      expect.objectContaining({ category: 'auth', message: 'bind-session skipped: provider not bindable', level: 'info' }),
    );
  });

  it('settles a 403 token_wrong_azp as a warning, without throwing, retrying or refreshing', async () => {
    const { bindAppSignIn } = becomingOne().module;
    mockSupabase.functions.invoke.mockResolvedValueOnce(httpError(403, 'token_wrong_azp'));
    const outcome = await bindAppSignIn(permanent, { provider: 'google', idToken: 'ID-TOKEN-SECRET' }, 'signInWithIdToken');
    expect(outcome).toBe('refused');
    expect(mockSupabase.functions.invoke).toHaveBeenCalledTimes(1);
    await flush();
    expect(mockSupabase.auth.refreshSession).not.toHaveBeenCalled();
    expect(mockSentry.captureException).not.toHaveBeenCalled();
    expect(mockSentry.captureMessage).toHaveBeenCalledWith('bind-session refused', {
      level: 'warning',
      tags: { flow: 'bindSession', site: 'signInWithIdToken', provider: 'google', status: '403', code: 'token_wrong_azp' },
    });
    expect(JSON.stringify([mockSentry.addBreadcrumb.mock.calls, mockSentry.captureMessage.mock.calls])).not.toMatch(/SECRET/);
  });
});

describe('appSessionBind wiring: nothing to bind', () => {
  it.each<[string, LoadOptions]>([
    ['the BecomingOne switch is off', { catalog: 'becomingone', becomingOneEnabled: false }],
    ['the build is on the Firebase path', { catalog: 'becomingone', useSupabase: false }],
  ])('sends nothing when %s', async (_why, options) => {
    const { BUILD_BIND_APP, ensureAppSessionBound, bindAppSignIn } = load(options);
    expect(BUILD_BIND_APP).toBeNull();
    expect(mockConfig.onAnonymousSessionMinted).not.toHaveBeenCalled();
    await expect(ensureAppSessionBound()).resolves.toBe('not-bound');
    await expect(bindAppSignIn(permanent, { provider: 'apple', idToken: 't' }, 'linkIdentity')).resolves.toBe('not-bound');
    expect(mockSupabase.functions.invoke).not.toHaveBeenCalled();
    expect(mockSupabase.auth.getSession).not.toHaveBeenCalled();
  });

  it('still binds the Shanks catalog with the BecomingOne switch off', async () => {
    const { BUILD_BIND_APP, ensureAppSessionBound } = load({ catalog: 'shanks', becomingOneEnabled: false });
    expect(BUILD_BIND_APP).toBe('shanks');
    await expect(ensureAppSessionBound()).resolves.toBe('done');
    expect(mockSupabase.functions.invoke.mock.calls[0][1]).toMatchObject({ body: { app: 'shanks' } });
  });
});
