// accountLinkClient.ts: the merge-claim calls as supabase-js sees them (BOI-21, BOI-33).
import type * as Version from '../account/accountDataVersion';
import type * as Client from './accountLinkClient';

const mockStorage = new Map<string, string>();
const mockSetHeader = jest.fn();
const mockRpc = jest.fn();
const mockSelect = jest.fn();
const mockFrom = jest.fn((_table: string) => ({ select: mockSelect }));
const mockSupabase = {
  auth: {
    linkIdentity: jest.fn(async () => ({ data: null, error: null })),
    signInWithIdToken: jest.fn(async () => ({ data: null, error: null })),
    getSession: jest.fn(),
  },
  rpc: mockRpc,
  from: mockFrom,
};
const mockBindSignIn = jest.fn(async () => 'not-bound');
const mockCaptureException = jest.fn();
let mockSignInActive = false;
let mockPracticeStore: 'device' | 'supabase' = 'supabase';

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async (key: string) => mockStorage.get(key) ?? null),
    setItem: jest.fn(async (key: string, value: string) => {
      mockStorage.set(key, value);
    }),
    removeItem: jest.fn(async (key: string) => {
      mockStorage.delete(key);
    }),
  },
}));
jest.mock('@sentry/react-native', () => ({ captureException: (...args: unknown[]) => mockCaptureException(...args) }));
jest.mock('./config', () => ({
  supabase: mockSupabase,
  TABLES: { reflections: 'reflections', sessions: 'meditation_sessions' },
  get PRACTICE_STORE() {
    return mockPracticeStore;
  },
}));
jest.mock('./signInBind', () => ({ bindSignIn: (...args: unknown[]) => mockBindSignIn(...(args as [])) }));
jest.mock('./signInActivity', () => ({ isSignInActive: () => mockSignInActive }));

// Required after the mocks above are initialised: an import would be hoisted above them.
const { accountLinkDeps: deps, EXPECTED_CALLER_HEADER, PENDING_MERGE_CLAIM_KEY } =
  jest.requireActual<typeof Client>('./accountLinkClient');

beforeEach(() => {
  jest.clearAllMocks();
  mockStorage.clear();
  mockPracticeStore = 'supabase';
});

describe('accountLinkDeps.client', () => {
  it('passes link and sign-in credentials straight to supabase-js', async () => {
    const credentials = { provider: 'apple' as const, token: 't', nonce: 'n' };
    await deps.client.linkIdentity(credentials);
    await deps.client.signInWithIdToken(credentials);
    expect(mockSupabase.auth.linkIdentity).toHaveBeenCalledWith(credentials);
    expect(mockSupabase.auth.signInWithIdToken).toHaveBeenCalledWith(credentials);
  });

  it('reads the session user, or null, and throws a read error', async () => {
    mockSupabase.auth.getSession.mockResolvedValueOnce({ data: { session: { user: { id: 'u' } } }, error: null });
    await expect(deps.client.sessionUser()).resolves.toEqual({ id: 'u' });
    mockSupabase.auth.getSession.mockResolvedValueOnce({ data: { session: null }, error: null });
    await expect(deps.client.sessionUser()).resolves.toBeNull();
    const failure = new Error('storage');
    mockSupabase.auth.getSession.mockResolvedValueOnce({ data: { session: null }, error: failure });
    await expect(deps.client.sessionUser()).rejects.toBe(failure);
  });

  it('mints a claim with create_merge_claim and rejects an error or a missing token', async () => {
    mockRpc.mockResolvedValueOnce({ data: 'claim-token', error: null });
    await expect(deps.client.createMergeClaim()).resolves.toBe('claim-token');
    expect(mockRpc).toHaveBeenCalledWith('create_merge_claim');
    const failure = { message: 'not_anonymous' };
    mockRpc.mockResolvedValueOnce({ data: null, error: failure });
    await expect(deps.client.createMergeClaim()).rejects.toBe(failure);
    mockRpc.mockResolvedValueOnce({ data: '', error: null });
    await expect(deps.client.createMergeClaim()).rejects.toThrow('create_merge_claim returned no token');
  });

  it('redeems with claim_anonymous_data, naming the expected caller', async () => {
    mockSetHeader.mockResolvedValueOnce({ error: null });
    mockRpc.mockReturnValueOnce({ setHeader: mockSetHeader });
    await deps.client.redeemMergeClaim('claim-token', 'existing-uid');
    expect(mockRpc).toHaveBeenCalledWith('claim_anonymous_data', { p_token: 'claim-token' });
    expect(mockSetHeader).toHaveBeenCalledWith(EXPECTED_CALLER_HEADER, 'existing-uid');
    expect(EXPECTED_CALLER_HEADER).toBe('x-goodparts-expected-uid');

    const failure = { message: 'session_mismatch' };
    mockSetHeader.mockResolvedValueOnce({ error: failure });
    mockRpc.mockReturnValueOnce({ setHeader: mockSetHeader });
    await expect(deps.client.redeemMergeClaim('claim-token', 'existing-uid')).rejects.toBe(failure);
  });

  it('finds anonymous history in either table of the catalog', async () => {
    mockSelect.mockResolvedValueOnce({ count: 0, error: null }).mockResolvedValueOnce({ count: 0, error: null });
    await expect(deps.client.hasAnonymousData()).resolves.toBe(false);
    expect(mockFrom.mock.calls.map(([table]) => table)).toEqual(['reflections', 'meditation_sessions']);
    expect(mockSelect).toHaveBeenCalledWith('*', { count: 'exact', head: true });
    mockSelect.mockResolvedValueOnce({ count: null, error: null }).mockResolvedValueOnce({ count: 2, error: null });
    await expect(deps.client.hasAnonymousData()).resolves.toBe(true);
    const failure = { message: 'offline' };
    mockSelect.mockResolvedValueOnce({ count: null, error: failure });
    await expect(deps.client.hasAnonymousData()).rejects.toBe(failure);
  });

  it('has no anonymous history to carry where practice data stays on the device (SAT-135)', async () => {
    mockPracticeStore = 'device';
    await expect(deps.client.hasAnonymousData()).resolves.toBe(false);
    expect(mockFrom).not.toHaveBeenCalled();
  });
});

describe('accountLinkDeps.claims', () => {
  it('saves, loads and clears the pending claims as one list under its key', async () => {
    const claims = [
      { token: 't', sourceUid: 'u', mintedAt: 1 },
      { token: 't2', sourceUid: 'u2', mintedAt: 2, targetUid: 'p' },
    ];
    await expect(deps.claims.load()).resolves.toEqual([]);
    await deps.claims.save(claims);
    expect(mockStorage.get(PENDING_MERGE_CLAIM_KEY)).toBe(JSON.stringify(claims));
    await expect(deps.claims.load()).resolves.toEqual(claims);
    await deps.claims.clear();
    expect(mockStorage.has(PENDING_MERGE_CLAIM_KEY)).toBe(false);
  });

  it('runs every read-modify-write of the list through one queue, one at a time', async () => {
    const order: string[] = [];
    let finishFirst: () => void = () => undefined;
    const first = deps.claims.exclusive(async () => {
      order.push('first:start');
      await new Promise<void>((resolve) => (finishFirst = resolve));
      order.push('first:end');
    });
    const second = deps.claims.exclusive(async () => {
      order.push('second');
    });
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(order).toEqual(['first:start']);
    finishFirst();
    await Promise.all([first, second]);
    expect(order).toEqual(['first:start', 'first:end', 'second']);
  });
});

describe('accountLinkDeps wiring', () => {
  it('binds through the catalog hook', async () => {
    const session = { access_token: 'a' };
    const evidence = { provider: 'google' as const, idToken: 'g' };
    await expect(deps.bind(session, evidence, 'linkIdentity')).resolves.toBe('not-bound');
    expect(mockBindSignIn).toHaveBeenCalledWith(session, evidence, 'linkIdentity');
  });

  it('reports an Error as is, and a plain error object as a fresh Error naming only its code', () => {
    const failure = new Error('boom');
    deps.report(failure, 'createMergeClaim');
    expect(mockCaptureException).toHaveBeenLastCalledWith(failure, {
      tags: { area: 'auth', flow: 'mergeClaim', stage: 'createMergeClaim' },
    });
    deps.report({ code: 'P0002', message: 'claim_not_found', details: 'private' }, 'redeemMergeClaim');
    expect(mockCaptureException.mock.lastCall?.[0]).toEqual(new Error('merge claim redeemMergeClaim failed (P0002)'));
    deps.report(null, 'loadClaim');
    expect(mockCaptureException.mock.lastCall?.[0]).toEqual(new Error('merge claim loadClaim failed'));
  });

  it('reads the clock and the sign-in tracker', () => {
    expect(deps.now()).toBeGreaterThan(0);
    expect(deps.isSignInActive()).toBe(false);
    mockSignInActive = true;
    expect(deps.isSignInActive()).toBe(true);
  });

  it('bumps the account data version when a merge lands, so the lists re-seed', () => {
    const { getAccountDataVersion } = jest.requireActual<typeof Version>('../account/accountDataVersion');
    const before = getAccountDataVersion();
    deps.onMerged();
    expect(getAccountDataVersion()).toBe(before + 1);
  });
});
