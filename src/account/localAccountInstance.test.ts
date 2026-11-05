const mockStore = new Map<string, string>();
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: async (key: string) => mockStore.get(key) ?? null,
    setItem: async (key: string, value: string) => {
      mockStore.set(key, value);
    },
    removeItem: async (key: string) => {
      mockStore.delete(key);
    },
  },
}));
jest.mock('expo-crypto', () => ({ randomUUID: () => 'minted-uuid' }));

import { LOCAL_ACCOUNT_KEY } from './localAccount';
import { LEGACY_SHANKS_SESSION_KEY, localAccount } from './localAccountInstance';

// The Shanks build has no Supabase env any more (its .env.example is empty), so the key is fixed
// to the project the shipped builds signed in to, not derived from EXPO_PUBLIC_SUPABASE_URL.
test('the legacy session key is the shipped Shanks builds’ supabase-js key, whatever the env', () => {
  expect(process.env.EXPO_PUBLIC_SUPABASE_URL ?? '').not.toContain('leedktubqleobkmejral');
  expect(LEGACY_SHANKS_SESSION_KEY).toBe('sb-leedktubqleobkmejral-auth-token');
});

test('the app’s local account keeps its id in AsyncStorage and takes over supabase-js’s old session key', async () => {
  mockStore.set(LEGACY_SHANKS_SESSION_KEY, JSON.stringify({ user: { id: 'from-old-session' } }));
  await expect(localAccount.ensure()).resolves.toBe('from-old-session');
  expect(mockStore.get(LOCAL_ACCOUNT_KEY)).toBe('from-old-session');
  expect(mockStore.has(LEGACY_SHANKS_SESSION_KEY)).toBe(false);
  await expect(localAccount.reset()).resolves.toBe('minted-uuid');
});
