// The Supabase branches of src/firebase/auth.ts (USE_SUPABASE on).
const mockGetSession = jest.fn();

jest.mock('@react-native-firebase/auth', () => ({ getAuth: jest.fn(() => ({ currentUser: null })) }));
jest.mock('../supabase/config', () => ({
  USE_SUPABASE: true,
  USE_FIREBASE_CATALOG: false,
  CATALOG_SOURCE: 'supabase',
  supabase: { auth: { getSession: () => mockGetSession() } },
}));
jest.mock('../supabase/auth', () => ({}));

import { hasPermanentAccount } from './auth';

beforeEach(() => {
  jest.clearAllMocks();
});

describe('hasPermanentAccount on Supabase (BOI-33)', () => {
  it('is false with no session or an anonymous one, and true for a permanent one', async () => {
    mockGetSession.mockResolvedValueOnce({ data: { session: null }, error: null });
    await expect(hasPermanentAccount()).resolves.toBe(false);
    mockGetSession.mockResolvedValueOnce({ data: { session: { user: { is_anonymous: true } } }, error: null });
    await expect(hasPermanentAccount()).resolves.toBe(false);
    mockGetSession.mockResolvedValueOnce({ data: { session: { user: { is_anonymous: false } } }, error: null });
    await expect(hasPermanentAccount()).resolves.toBe(true);
  });

  it('throws when the session cannot be read', async () => {
    const failure = new Error('storage');
    mockGetSession.mockResolvedValueOnce({ data: { session: null }, error: failure });
    await expect(hasPermanentAccount()).rejects.toBe(failure);
  });
});
