import { renderHook, waitFor } from '@testing-library/react-native';
import { useAuthUser } from './auth';

// The static path (Shanks, goodparts-dfkb): useAuthUser follows the local account, not Firebase.
jest.mock('@react-native-firebase/auth', () => ({ getAuth: jest.fn(), signInAnonymously: jest.fn(), onAuthStateChanged: jest.fn() }));
jest.mock('../supabase/config', () => ({ USE_SUPABASE: false, USE_FIREBASE_CATALOG: false, CATALOG_SOURCE: 'static', supabase: {} }));
jest.mock('../supabase/auth', () => ({}));

const mockListeners = new Set<(uid: string | null) => void>();
let mockSettled: string | null = null;
jest.mock('../account/localAccountInstance', () => ({
  localAccount: {
    current: () => mockSettled,
    // Another caller's ensure() already mockSettled the id: a later ensure() resolves without telling mockListeners.
    ensure: async () => mockSettled ?? 'never',
    subscribe: (listener: (uid: string | null) => void) => {
      mockListeners.add(listener);
      return () => mockListeners.delete(listener);
    },
  },
}));

beforeEach(() => {
  mockListeners.clear();
  mockSettled = null;
});

it('picks up an id that settled between the first render and the subscription', async () => {
  const currentAtRender = mockSettled; // null: the account is not mockSettled yet when the hook first renders
  const { result } = await renderHook(() => {
    const user = useAuthUser();
    // Settle after the render's useState read but before the effect subscribes.
    mockSettled = 'settled-between';
    return user;
  });
  expect(currentAtRender).toBeNull();
  await waitFor(() => expect(result.current?.uid).toBe('settled-between'));
});

it('follows the account when it is reset later', async () => {
  mockSettled = 'first';
  const { result } = await renderHook(() => useAuthUser());
  await waitFor(() => expect(result.current?.uid).toBe('first'));
  for (const listener of mockListeners) listener('second');
  await waitFor(() => expect(result.current?.uid).toBe('second'));
});
