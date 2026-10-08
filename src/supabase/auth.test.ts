// Guards the Apple sign-in bind call sites in auth.ts (GOO-1009). auth.ts is excluded from coverage
// (native glue), so these tests, not a threshold, are what fails if a call site loses its bind or
// stops passing the raw nonce bind-session needs (403 nonce_mismatch without it).

import type * as Auth from './auth';

const MOCK_RAW_NONCE_BYTES = new Uint8Array([0x0a, 0xff, 0x01]);
const RAW_NONCE = '0aff01';
const MOCK_HASHED_NONCE = 'hashed-nonce';
const MOCK_ID_TOKEN = 'apple-id-token';

const linkedSession = { access_token: 'linked-access' };
const signedInSession = { access_token: 'signed-in-access' };

const mockSupabase = {
  auth: {
    linkIdentity: jest.fn(),
    signInWithIdToken: jest.fn(),
  },
};
const mockEnsureSupabaseAuth = jest.fn(async () => 'anon-uid');
const mockBindShanksSignIn = jest.fn(async (..._args: unknown[]) => 'bound');

jest.mock('./config', () => ({
  supabase: mockSupabase,
  ensureSupabaseAuth: mockEnsureSupabaseAuth,
}));
jest.mock('./shanksSessionBind', () => ({
  bindShanksSignIn: mockBindShanksSignIn,
  ensureShanksSessionBound: jest.fn(),
}));
jest.mock('expo-apple-authentication', () => ({
  AppleAuthenticationScope: { FULL_NAME: 0, EMAIL: 1 },
  signInAsync: jest.fn(async () => ({ identityToken: MOCK_ID_TOKEN })),
}));
jest.mock('expo-crypto', () => ({
  CryptoDigestAlgorithm: { SHA256: 'SHA-256' },
  getRandomBytesAsync: jest.fn(async () => MOCK_RAW_NONCE_BYTES),
  digestStringAsync: jest.fn(async () => MOCK_HASHED_NONCE),
}));

// Required after the mock objects above exist: a hoisted import would run the mock factories first.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { signInWithAppleSupabase } = require('./auth') as typeof Auth;

const appleEvidence = { provider: 'apple', idToken: MOCK_ID_TOKEN, nonce: RAW_NONCE };

beforeEach(() => {
  jest.clearAllMocks();
});

describe('signInWithAppleSupabase bind call sites (GOO-1009)', () => {
  it('binds the session linkIdentity minted, with the id_token and raw nonce', async () => {
    mockSupabase.auth.linkIdentity.mockResolvedValue({
      data: { user: { id: 'anon-uid' }, session: linkedSession },
      error: null,
    });

    await signInWithAppleSupabase();

    expect(mockSupabase.auth.linkIdentity).toHaveBeenCalledWith({
      provider: 'apple',
      token: MOCK_ID_TOKEN,
      nonce: RAW_NONCE,
    });
    expect(mockSupabase.auth.signInWithIdToken).not.toHaveBeenCalled();
    expect(mockBindShanksSignIn).toHaveBeenCalledTimes(1);
    expect(mockBindShanksSignIn).toHaveBeenCalledWith(linkedSession, appleEvidence, 'linkIdentity');
  });

  it('on identity_already_exists, signs in with the raw nonce and binds that session', async () => {
    mockSupabase.auth.linkIdentity.mockResolvedValue({
      data: null,
      error: { code: 'identity_already_exists', message: 'Identity is already linked' },
    });
    mockSupabase.auth.signInWithIdToken.mockResolvedValue({
      data: { user: { id: 'other-uid' }, session: signedInSession },
      error: null,
    });

    await signInWithAppleSupabase();

    expect(mockSupabase.auth.signInWithIdToken).toHaveBeenCalledWith({
      provider: 'apple',
      token: MOCK_ID_TOKEN,
      nonce: RAW_NONCE,
    });
    expect(mockBindShanksSignIn).toHaveBeenCalledTimes(1);
    expect(mockBindShanksSignIn).toHaveBeenCalledWith(signedInSession, appleEvidence, 'signInWithIdToken');
  });

  it('throws a fallback sign-in error and binds nothing', async () => {
    const signInError = { code: 'invalid_credentials', message: 'nope' };
    mockSupabase.auth.linkIdentity.mockResolvedValue({
      data: null,
      error: { code: 'identity_already_exists', message: 'Identity is already linked' },
    });
    mockSupabase.auth.signInWithIdToken.mockResolvedValue({ data: { session: null }, error: signInError });

    await expect(signInWithAppleSupabase()).rejects.toBe(signInError);
    expect(mockBindShanksSignIn).not.toHaveBeenCalled();
  });

  it('throws any other linkIdentity error unchanged and binds nothing', async () => {
    const linkError = { code: 'unexpected_failure', message: 'boom' };
    mockSupabase.auth.linkIdentity.mockResolvedValue({ data: null, error: linkError });

    await expect(signInWithAppleSupabase()).rejects.toBe(linkError);
    expect(mockSupabase.auth.signInWithIdToken).not.toHaveBeenCalled();
    expect(mockBindShanksSignIn).not.toHaveBeenCalled();
  });
});
