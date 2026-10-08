import { getAuth, signInAnonymously, linkWithCredential, signInWithCredential, signOut, AppleAuthProvider } from '@react-native-firebase/auth';
import { ensureAnonymousAuth, hasPermanentAccount, signInWithGoogle, signInWithApple, signOutAccount } from './auth';

jest.mock('@react-native-firebase/auth', () => ({
  getAuth: jest.fn(() => ({ currentUser: null })),
  signInAnonymously: jest.fn(),
  linkWithCredential: jest.fn(),
  signInWithCredential: jest.fn(),
  signOut: jest.fn(async () => undefined),
  AppleAuthProvider: { credential: jest.fn((token, nonce) => ({ idToken: token, nonce })) },
  GoogleAuthProvider: { credential: jest.fn((token) => ({ idToken: token })) },
}));
jest.mock('../supabase/config', () => ({ USE_SUPABASE: false }));
jest.mock('../supabase/auth', () => ({}));
jest.mock('expo-constants', () => ({ default: { expoConfig: { extra: { googleWebClientId: 'client' } } }, __esModule: true }));
jest.mock('@react-native-google-signin/google-signin', () => ({
  GoogleSignin: {
    configure: jest.fn(), hasPlayServices: jest.fn(), signOut: jest.fn(async () => undefined),
    signIn: jest.fn(async () => ({ data: { idToken: 'google-token' } })),
  },
}));

jest.mock('expo-apple-authentication', () => ({
  AppleAuthenticationScope: { FULL_NAME: 'name', EMAIL: 'email' },
  signInAsync: jest.fn(async () => ({ identityToken: 'apple-token' })),
}));
jest.mock('expo-crypto', () => ({
  getRandomBytesAsync: async () => new Uint8Array([10, 255]),
  CryptoDigestAlgorithm: { SHA256: 'SHA256' },
  digestStringAsync: jest.fn(async () => 'hashed-nonce'),
}));

const anonymous = { uid: 'anonymous-uid', isAnonymous: true };
const account = { uid: 'existing-uid', isAnonymous: false };

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(getAuth).mockReturnValue({ currentUser: anonymous } as never);
});

it('retries failed bootstrap, shares pending sign-in, and links the anonymous identity', async () => {
  jest.mocked(getAuth).mockReturnValue({ currentUser: null } as never);
  jest.mocked(signInAnonymously).mockRejectedValueOnce(new Error('offline'));
  await expect(ensureAnonymousAuth()).rejects.toThrow('offline');
  jest.mocked(signInAnonymously).mockResolvedValueOnce({ user: anonymous } as never);
  const pending = ensureAnonymousAuth();
  expect(ensureAnonymousAuth()).toBe(pending);
  expect(await pending).toBe(anonymous);
  jest.mocked(linkWithCredential).mockResolvedValueOnce({ user: anonymous } as never);
  expect(await signInWithGoogle()).toBe(anonymous);
  expect(linkWithCredential).toHaveBeenCalledWith(anonymous, { idToken: 'google-token' });
  expect(signInWithCredential).not.toHaveBeenCalled();
  expect(signInAnonymously).toHaveBeenCalledTimes(2);
});

it.each(['auth/credential-already-in-use', 'auth/email-already-in-use'])(
  'signs into the existing account on %s', async (code) => {
    jest.mocked(linkWithCredential).mockRejectedValueOnce({ code });
    jest.mocked(signInWithCredential).mockResolvedValueOnce({ user: account } as never);
    expect(await signInWithGoogle()).toBe(account);
    expect(signInWithCredential).toHaveBeenCalledWith(getAuth(), { idToken: 'google-token' });
  },
);

it('preserves unexpected link failures instead of switching identities', async () => {
  const error = Object.assign(new Error('offline'), { code: 'auth/network-request-failed' });
  jest.mocked(linkWithCredential).mockRejectedValueOnce(error);
  jest.mocked(signInWithCredential).mockClear();
  await expect(signInWithGoogle()).rejects.toBe(error);
  expect(signInWithCredential).not.toHaveBeenCalled();
});

it('links Apple credentials with the raw nonce and sends Apple only its hash', async () => {
  const { signInAsync } = await import('expo-apple-authentication');
  jest.mocked(linkWithCredential).mockResolvedValueOnce({ user: anonymous } as never);
  expect(await signInWithApple()).toBe(anonymous);
  expect(signInAsync).toHaveBeenCalledWith({ requestedScopes: ['name', 'email'], nonce: 'hashed-nonce' });
  expect(AppleAuthProvider.credential).toHaveBeenCalledWith('apple-token', '0aff');
  expect(linkWithCredential).toHaveBeenCalledWith(anonymous, { idToken: 'apple-token', nonce: '0aff' });
});

describe('hasPermanentAccount on Firebase (BOI-33)', () => {
  it('is false with no user, or an anonymous one, and true for a linked account', async () => {
    jest.mocked(getAuth).mockReturnValue({ currentUser: null } as never);
    await expect(hasPermanentAccount()).resolves.toBe(false);
    jest.mocked(getAuth).mockReturnValue({ currentUser: anonymous } as never);
    await expect(hasPermanentAccount()).resolves.toBe(false);
    jest.mocked(getAuth).mockReturnValue({ currentUser: account } as never);
    await expect(hasPermanentAccount()).resolves.toBe(true);
  });
});

describe('signOutAccount on Firebase (BOI-33)', () => {
  it('ends Google, signs out, and signs in anonymously afresh rather than reusing the cached user', async () => {
    const { GoogleSignin } = await import('@react-native-google-signin/google-signin');
    const fresh = { uid: 'fresh-anon', isAnonymous: true };
    jest.mocked(getAuth).mockReturnValue({ currentUser: null } as never);
    jest.mocked(signInAnonymously).mockResolvedValueOnce({ user: fresh } as never);
    const report = jest.fn();
    await expect(signOutAccount(report)).resolves.toBe('anonymous');
    expect(GoogleSignin.signOut).toHaveBeenCalled();
    expect(signOut).toHaveBeenCalled();
    expect(signInAnonymously).toHaveBeenCalledTimes(1);
    await expect(ensureAnonymousAuth()).resolves.toBe(fresh);
    expect(report).not.toHaveBeenCalled();
  });

  it('throws when the sign-out fails', async () => {
    const failure = new Error('native');
    jest.mocked(signOut).mockRejectedValueOnce(failure);
    await expect(signOutAccount(jest.fn())).rejects.toBe(failure);
  });
});
