import { renderHook, waitFor } from '@testing-library/react-native';
import { ensureAnonymousAuth, useAuthUser } from './auth';

// The static path: the phone is the only account, so both entry points answer one fixed id and
// never touch Firebase.
jest.mock('@react-native-firebase/auth', () => ({ getAuth: jest.fn(), signInAnonymously: jest.fn(), onAuthStateChanged: jest.fn() }));
jest.mock('../supabase/config', () => ({ USE_SUPABASE: false, USE_FIREBASE_CATALOG: false, CATALOG_SOURCE: 'static', supabase: {} }));
jest.mock('../supabase/auth', () => ({}));

it('answers the fixed on-phone id without signing in', async () => {
  await expect(ensureAnonymousAuth()).resolves.toEqual({ uid: 'local-device' });
  const { result } = await renderHook(() => useAuthUser());
  await waitFor(() => expect(result.current?.uid).toBe('local-device'));
  const { signInAnonymously } = jest.requireMock<{ signInAnonymously: jest.Mock }>('@react-native-firebase/auth');
  expect(signInAnonymously).not.toHaveBeenCalled();
});
