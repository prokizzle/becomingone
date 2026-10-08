// useAccountState (BOI-33) on both backends.
import React from 'react';
import { Text } from 'react-native';
import { act } from 'react-test-renderer';

import { allText, render, settle } from '../testing/render.testutil';
import type * as Auth from './auth';

type Listener = (event: string, session: unknown) => void;
let mockSupabaseListener: Listener | null = null;
let mockFirebaseListener: ((user: unknown) => void) | null = null;
const mockUnsubscribe = jest.fn();
const mockFirebaseUnsubscribe = jest.fn();
const mockGetSession = jest.fn();
const mockConfig = {
  USE_SUPABASE: true,
  supabase: {
    auth: {
      getSession: () => mockGetSession(),
      onAuthStateChange: (listener: Listener) => {
        mockSupabaseListener = listener;
        return { data: { subscription: { unsubscribe: mockUnsubscribe } } };
      },
    },
  },
};
let mockCurrentUser: unknown = null;

jest.mock('../supabase/config', () => mockConfig);
const mockEnsureSupabaseAuth = jest.fn(async () => 'uid');
const mockSignInAnonymously = jest.fn(async () => ({ user: { uid: 'anon' } }));
jest.mock('../supabase/auth', () => ({ ensureSupabaseAuth: () => mockEnsureSupabaseAuth() }));
jest.mock('@react-native-firebase/auth', () => ({
  getAuth: () => ({ currentUser: mockCurrentUser }),
  signInAnonymously: () => mockSignInAnonymously(),
  onIdTokenChanged: (_auth: unknown, listener: (user: unknown) => void) => {
    mockFirebaseListener = listener;
    return mockFirebaseUnsubscribe;
  },
}));

// Required after the mocks above are initialised: an import would be hoisted above them.
const { useAccountState } = jest.requireActual<typeof Auth>('./auth');

let refresh: () => void = () => undefined;
let retry: () => Promise<void> = async () => undefined;
function Probe() {
  const state = useAccountState();
  refresh = state.refresh;
  retry = state.retry;
  const { account } = state;
  return <Text>{account.kind === 'linked' ? `linked:${account.provider}` : account.kind}</Text>;
}

beforeEach(() => {
  jest.clearAllMocks();
  mockConfig.USE_SUPABASE = true;
  mockCurrentUser = null;
  mockEnsureSupabaseAuth.mockResolvedValue('uid');
  mockGetSession.mockResolvedValue({ data: { session: null } });
});

describe('useAccountState on Supabase', () => {
  it('starts loading and follows auth changes, then unsubscribes', async () => {
    const screen = await render(<Probe />);
    expect(allText(screen)).toBe('loading');
    await act(async () => {
      mockSupabaseListener?.('INITIAL_SESSION', { user: { is_anonymous: true } });
    });
    expect(allText(screen)).toBe('anonymous');
    await act(async () => {
      mockSupabaseListener?.('USER_UPDATED', { user: { is_anonymous: false, identities: [{ provider: 'apple' }] } });
    });
    expect(allText(screen)).toBe('linked:apple');
    await act(async () => {
      screen.unmount();
    });
    expect(mockUnsubscribe).toHaveBeenCalled();
  });

  it('re-reads the session on refresh, and keeps the last state if the read fails', async () => {
    const screen = await render(<Probe />);
    mockGetSession.mockResolvedValueOnce({ data: { session: { user: { is_anonymous: false, identities: [{ provider: 'google' }] } } } });
    await act(async () => {
      refresh();
    });
    expect(allText(screen)).toBe('linked:google');
    mockGetSession.mockRejectedValueOnce(new Error('storage'));
    await act(async () => {
      refresh();
    });
    expect(allText(screen)).toBe('linked:google');
  });

  it('keeps a known account when the re-read resolves with an error and no session', async () => {
    const screen = await render(<Probe />);
    mockGetSession.mockResolvedValueOnce({ data: { session: { user: { is_anonymous: false, identities: [{ provider: 'apple' }] } } }, error: null });
    await act(async () => {
      refresh();
    });
    expect(allText(screen)).toBe('linked:apple');
    mockGetSession.mockResolvedValueOnce({ data: { session: null }, error: new Error('storage') });
    await act(async () => {
      refresh();
    });
    expect(allText(screen)).toBe('linked:apple');
  });
});

/**
 * Every ensure call joins one in-flight attempt, as ensureSupabaseAuth's de-dupe does, until it
 * fails; later calls get `after()`. Returns the attempt's reject.
 */
function sharedAttempt(after: () => Promise<string>): (err: Error) => void {
  let fail: (err: Error) => void = () => undefined;
  let inFlight: Promise<string> | null = new Promise<string>((_resolve, reject) => (fail = reject));
  inFlight.catch(() => {
    inFlight = null;
  });
  mockEnsureSupabaseAuth.mockImplementation(() => inFlight ?? after());
  return fail;
}

describe('useAccountState with no session (BOI-33)', () => {
  it('shows no-session, not an endless loading, when the launch session never started', async () => {
    mockEnsureSupabaseAuth.mockRejectedValueOnce(new Error('offline'));
    const screen = await render(<Probe />);
    await settle();
    expect(allText(screen)).toBe('no-session');
    // A user arriving clears it.
    await act(async () => {
      mockSupabaseListener?.('SIGNED_IN', { user: { is_anonymous: true } });
    });
    expect(allText(screen)).toBe('anonymous');
    await act(async () => {
      mockSupabaseListener?.('SIGNED_OUT', null);
    });
    expect(allText(screen)).toBe('loading');
  });

  it('retries: no-session while it keeps failing, then the new session once one starts', async () => {
    mockEnsureSupabaseAuth.mockRejectedValueOnce(new Error('offline'));
    const screen = await render(<Probe />);
    await settle();
    mockEnsureSupabaseAuth.mockRejectedValueOnce(new Error('offline'));
    await act(async () => {
      await retry();
    });
    expect(allText(screen)).toBe('no-session');
    mockGetSession.mockResolvedValueOnce({ data: { session: { user: { is_anonymous: true } } } });
    await act(async () => {
      await retry();
    });
    await settle();
    expect(allText(screen)).toBe('anonymous');
  });

  it('ignores a bootstrap failure that lands after unmount', async () => {
    let fail: (err: Error) => void = () => undefined;
    mockEnsureSupabaseAuth.mockImplementationOnce(() => new Promise((_resolve, reject) => (fail = reject)));
    const screen = await render(<Probe />);
    await act(async () => {
      screen.unmount();
    });
    await act(async () => {
      fail(new Error('offline'));
    });
    mockEnsureSupabaseAuth.mockRejectedValueOnce(new Error('offline'));
    await retry();
    expect(mockEnsureSupabaseAuth).toHaveBeenCalledTimes(2);
  });

  it('does not show a remount no-session for a failure that belonged to the earlier mount', async () => {
    // Supabase de-dupes concurrent sign-ins, so the remount is handed the same in-flight attempt.
    const fail = sharedAttempt(() => Promise.resolve('uid'));
    const first = await render(<Probe />);
    await act(async () => {
      first.unmount();
    });
    const second = await render(<Probe />);
    await act(async () => {
      fail(new Error('offline'));
    });
    await settle();
    // The remount started its own attempt, which succeeded: still waiting for the session, not no-session.
    expect(allText(second)).toBe('loading');
    expect(mockEnsureSupabaseAuth.mock.calls.length).toBeGreaterThanOrEqual(2);
  });

  it('still shows no-session when the remount’s own attempt fails', async () => {
    const fail = sharedAttempt(() => Promise.reject(new Error('offline')));
    const first = await render(<Probe />);
    await act(async () => {
      first.unmount();
    });
    const second = await render(<Probe />);
    await act(async () => {
      fail(new Error('offline'));
    });
    await settle();
    expect(allText(second)).toBe('no-session');
  });

  it('shows no-session on Firebase too when the anonymous sign-in fails', async () => {
    mockConfig.USE_SUPABASE = false;
    mockSignInAnonymously.mockRejectedValueOnce(new Error('offline'));
    const screen = await render(<Probe />);
    await settle();
    expect(allText(screen)).toBe('no-session');
  });
});

describe('useAccountState on Firebase', () => {
  it('starts from the current user, follows token changes, re-reads on refresh, and unsubscribes', async () => {
    mockConfig.USE_SUPABASE = false;
    mockCurrentUser = { isAnonymous: true, providerData: [] };
    const screen = await render(<Probe />);
    expect(allText(screen)).toBe('anonymous');
    await act(async () => {
      mockFirebaseListener?.({ isAnonymous: false, providerData: [{ providerId: 'google.com' }] });
    });
    expect(allText(screen)).toBe('linked:google');
    mockCurrentUser = { isAnonymous: false, providerData: [{ providerId: 'apple.com' }] };
    await act(async () => {
      refresh();
    });
    expect(allText(screen)).toBe('linked:apple');
    await act(async () => {
      screen.unmount();
    });
    expect(mockFirebaseUnsubscribe).toHaveBeenCalled();
  });
});
