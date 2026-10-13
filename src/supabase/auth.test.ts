// Guards the Apple/Google sign-in call sites in auth.ts. auth.ts is excluded from coverage (native
// glue), so these tests, not a threshold, fail if a call site stops passing the raw nonce that
// Supabase and bind-session need (GOO-1009), or stops going through linkOrSwitch, which owns the
// merge claim (BOI-21) and the catalog's one bind hook (BOI-33). accountLink.test.ts holds those.

import type * as Auth from './auth';

const MOCK_RAW_NONCE_BYTES = new Uint8Array([0x0A, 0xFF, 0x01]);
const RAW_NONCE = '0aff01';
const MOCK_HASHED_NONCE = 'hashed-nonce';
const MOCK_ID_TOKEN = 'apple-id-token';

const mockSignOut = jest.fn(async (..._args: unknown[]) => ({ error: null as unknown }));
const mockConfig = {
  USE_SUPABASE: true,
  ACCOUNT_LINKING: true,
  ensureSupabaseAuth: jest.fn(async () => 'anon-uid'),
  supabase: { auth: { signOut: (...args: unknown[]) => mockSignOut(...args) } },
};
const mockGoogleSignOut = jest.fn(async () => undefined);
const mockLinkOrSwitch = jest.fn(async (..._args: unknown[]) => ({ kind: 'linked' }));
const mockRedeemPendingClaim = jest.fn(async (..._args: unknown[]) => 'none');
const mockSettlePendingClaim = jest.fn(async (..._args: unknown[]) => undefined);
const mockDeps = { marker: 'accountLinkDeps' };
const mockGoogleSignIn = jest.fn();

jest.mock('./config', () => mockConfig);
jest.mock('./accountLink', () => ({
  linkOrSwitch: (...args: unknown[]) => mockLinkOrSwitch(...args),
  redeemPendingClaim: (...args: unknown[]) => mockRedeemPendingClaim(...args),
  settlePendingClaimBeforeSignOut: (...args: unknown[]) => mockSettlePendingClaim(...args),
}));
jest.mock('./accountLinkClient', () => ({ accountLinkDeps: mockDeps }));
jest.mock('./appSessionBind', () => ({ ensureAppSessionBound: jest.fn() }));
jest.mock('expo-apple-authentication', () => ({
  AppleAuthenticationScope: { FULL_NAME: 0, EMAIL: 1 },
  signInAsync: jest.fn(async () => ({ identityToken: MOCK_ID_TOKEN })),
}));
jest.mock('expo-crypto', () => ({
  CryptoDigestAlgorithm: { SHA256: 'SHA-256' },
  getRandomBytesAsync: jest.fn(async () => MOCK_RAW_NONCE_BYTES),
  digestStringAsync: jest.fn(async () => MOCK_HASHED_NONCE),
}));
jest.mock('expo-constants', () => ({
  __esModule: true,
  default: { expoConfig: { extra: { googleWebClientId: 'web-client' } } },
}));
jest.mock('@react-native-google-signin/google-signin', () => ({
  GoogleSignin: {
    configure: jest.fn(),
    hasPlayServices: jest.fn(async () => true),
    signIn: (...args: unknown[]) => mockGoogleSignIn(...args),
    signOut: () => mockGoogleSignOut(),
  },
}));

// Required after the mock objects above exist: a hoisted import would run the mock factories first.
const { signInWithAppleSupabase, signInWithGoogleSupabase, redeemPendingMergeClaim, signOutSupabase } =
  jest.requireActual<typeof Auth>('./auth');

beforeEach(() => {
  jest.clearAllMocks();
  mockConfig.USE_SUPABASE = true;
});

describe('Supabase sign-in call sites', () => {
  it('Apple: ensures the anonymous session, then links with the id_token and RAW nonce', async () => {
    await expect(signInWithAppleSupabase()).resolves.toEqual({ kind: 'linked' });
    expect(mockConfig.ensureSupabaseAuth).toHaveBeenCalledTimes(1);
    expect(mockLinkOrSwitch).toHaveBeenCalledWith(mockDeps, {
      provider: 'apple',
      idToken: MOCK_ID_TOKEN,
      nonce: RAW_NONCE,
    });
  });

  it('Google: links with the id_token and no nonce', async () => {
    mockGoogleSignIn.mockResolvedValueOnce({ data: { idToken: 'google-id-token' } });
    mockLinkOrSwitch.mockResolvedValueOnce({ kind: 'switched', merge: 'merged' } as never);
    await expect(signInWithGoogleSupabase()).resolves.toEqual({ kind: 'switched', merge: 'merged' });
    expect(mockLinkOrSwitch).toHaveBeenCalledWith(mockDeps, { provider: 'google', idToken: 'google-id-token' });
  });

  it('Google: a dismissed sheet is a benign cancel and links nothing', async () => {
    mockGoogleSignIn.mockResolvedValueOnce({ type: 'cancelled' });
    await expect(signInWithGoogleSupabase()).rejects.toMatchObject({ code: 'SIGN_IN_CANCELLED' });
    expect(mockLinkOrSwitch).not.toHaveBeenCalled();
  });

  it('passes a link failure through unchanged', async () => {
    const failure = { code: 'unexpected_failure', message: 'boom' };
    mockLinkOrSwitch.mockRejectedValueOnce(failure);
    await expect(signInWithAppleSupabase()).rejects.toBe(failure);
  });
});

describe('redeemPendingMergeClaim (BOI-21)', () => {
  it('retries a stored claim on Supabase', async () => {
    mockRedeemPendingClaim.mockResolvedValueOnce('merged');
    await expect(redeemPendingMergeClaim()).resolves.toBe('merged');
    expect(mockRedeemPendingClaim).toHaveBeenCalledWith(mockDeps);
  });

  it('does nothing on the Firebase path', async () => {
    mockConfig.USE_SUPABASE = false;
    await expect(redeemPendingMergeClaim()).resolves.toBe('none');
    expect(mockRedeemPendingClaim).not.toHaveBeenCalled();
  });
});

describe('signOutSupabase (BOI-33)', () => {
  it('ends Google, signs this device out, then starts a fresh anonymous session', async () => {
    await expect(signOutSupabase(jest.fn())).resolves.toBe('anonymous');
    expect(mockGoogleSignOut).toHaveBeenCalled();
    expect(mockSignOut).toHaveBeenCalledWith({ scope: 'local' });
    expect(mockConfig.ensureSupabaseAuth).toHaveBeenCalledTimes(1);
  });

  it('settles a pending merge claim to the account being left before signing out', async () => {
    const order: string[] = [];
    mockSettlePendingClaim.mockImplementationOnce(async () => {
      order.push('settle');
    });
    mockSignOut.mockImplementationOnce(async () => {
      order.push('signOut');
      return { error: null };
    });
    await signOutSupabase(jest.fn());
    expect(mockSettlePendingClaim).toHaveBeenCalledWith(mockDeps);
    expect(order).toEqual(['settle', 'signOut']);
  });

  it('signs nothing out, not even Google, when the claim cannot be settled first', async () => {
    const failure = new Error('claim settlement failed');
    mockSettlePendingClaim.mockRejectedValueOnce(failure);
    await expect(signOutSupabase(jest.fn())).rejects.toBe(failure);
    expect(mockGoogleSignOut).not.toHaveBeenCalled();
    expect(mockSignOut).not.toHaveBeenCalled();
    expect(mockConfig.ensureSupabaseAuth).not.toHaveBeenCalled();
  });

  it('throws a sign-out error and starts no new session', async () => {
    const failure = { message: 'offline' };
    mockSignOut.mockResolvedValueOnce({ error: failure });
    await expect(signOutSupabase(jest.fn())).rejects.toBe(failure);
    expect(mockConfig.ensureSupabaseAuth).not.toHaveBeenCalled();
  });
});

describe('an anonymous-only app (Shanks, SAT-139)', () => {
  afterEach(() => {
    mockConfig.ACCOUNT_LINKING = true;
  });

  it('never redeems a merge claim', async () => {
    mockConfig.ACCOUNT_LINKING = false;
    await expect(redeemPendingMergeClaim()).resolves.toBe('none');
    expect(mockRedeemPendingClaim).not.toHaveBeenCalled();
  });

  it('refuses Apple and Google sign-in before any prompt or link', async () => {
    mockConfig.ACCOUNT_LINKING = false;
    await expect(signInWithAppleSupabase()).rejects.toThrow('Sign-in is not available in this app');
    await expect(signInWithGoogleSupabase()).rejects.toThrow('Sign-in is not available in this app');
    expect(mockLinkOrSwitch).not.toHaveBeenCalled();
    expect(mockGoogleSignIn).not.toHaveBeenCalled();
  });
});
