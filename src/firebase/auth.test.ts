import { getAuth, signInAnonymously } from '@react-native-firebase/auth';
import { ensureAnonymousAuth, hasPermanentAccount } from './auth';

// Anonymous-only (BOI-42): the Firebase path signs in anonymously and nothing else.
jest.mock('@react-native-firebase/auth', () => ({
  getAuth: jest.fn(),
  signInAnonymously: jest.fn(),
  onAuthStateChanged: jest.fn(),
}));
jest.mock('../supabase/config', () => ({ USE_SUPABASE: false, USE_FIREBASE_CATALOG: true, CATALOG_SOURCE: 'firebase' }));
jest.mock('../supabase/auth', () => ({}));

const anonymous = { uid: 'anonymous-uid', isAnonymous: true };
const account = { uid: 'existing-uid', isAnonymous: false };

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(getAuth).mockReturnValue({ currentUser: anonymous } as never);
});

it('retries a failed bootstrap and shares a pending sign-in', async () => {
  jest.mocked(getAuth).mockReturnValue({ currentUser: null } as never);
  jest.mocked(signInAnonymously).mockRejectedValueOnce(new Error('offline'));
  await expect(ensureAnonymousAuth()).rejects.toThrow('offline');
  jest.mocked(signInAnonymously).mockResolvedValueOnce({ user: anonymous } as never);
  const pending = ensureAnonymousAuth();
  expect(ensureAnonymousAuth()).toBe(pending);
  expect(await pending).toBe(anonymous);
  expect(signInAnonymously).toHaveBeenCalledTimes(2);
});

it('returns the current user without signing in again', async () => {
  jest.mocked(getAuth).mockReturnValue({ currentUser: anonymous } as never);
  await expect(ensureAnonymousAuth()).resolves.toBe(anonymous);
});

describe('hasPermanentAccount on Firebase (BOI-33)', () => {
  it('is false with no user, or an anonymous one, and true for a permanent account from an earlier build', async () => {
    jest.mocked(getAuth).mockReturnValue({ currentUser: null } as never);
    await expect(hasPermanentAccount()).resolves.toBe(false);
    jest.mocked(getAuth).mockReturnValue({ currentUser: anonymous } as never);
    await expect(hasPermanentAccount()).resolves.toBe(false);
    jest.mocked(getAuth).mockReturnValue({ currentUser: account } as never);
    await expect(hasPermanentAccount()).resolves.toBe(true);
  });
});
