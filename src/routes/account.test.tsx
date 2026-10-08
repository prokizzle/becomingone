// The account route (BOI-33): sign-in in the anonymous state, sign-out in the signed-in state.
import React from 'react';
import { Alert, Platform } from 'react-native';
import { act } from 'react-test-renderer';

import AccountRoute from '../../app/account';
import type { AccountState } from '../account/accountState';
import type * as Hold from '../account/playbackHold';
import type * as AccountLink from '../supabase/accountLink';
import { allText, getByLabel, getByText, press, render } from '../testing/render.testutil';

let mockAccount: AccountState = { kind: 'anonymous' };
const mockRefresh = jest.fn();
const mockRetry = jest.fn(async () => undefined);
const mockSignInWithApple = jest.fn(async () => undefined);
const mockSignInWithGoogle = jest.fn(async () => undefined);
const mockSignOutAccount = jest.fn(async (_report: (err: unknown) => void) => 'anonymous');
const mockStop = jest.fn(async () => undefined);
const mockPause = jest.fn();
const mockPlay = jest.fn(async () => undefined);
const mockClear = jest.fn();
let mockIsPlaying = false;
const mockBack = jest.fn();
const mockCaptureException = jest.fn();

jest.mock('expo-router', () => ({ router: { back: () => mockBack() } }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('@sentry/react-native', () => ({
  captureException: (...args: unknown[]) => mockCaptureException(...args),
}));
jest.mock('../supabase/config', () => ({ USE_SUPABASE: true }));
jest.mock('../firebase/auth', () => ({
  useAccountState: () => ({ account: mockAccount, refresh: mockRefresh, retry: () => mockRetry() }),
  signInWithApple: () => mockSignInWithApple(),
  signInWithGoogle: () => mockSignInWithGoogle(),
  signOutAccount: (report: (err: unknown) => void) => mockSignOutAccount(report),
}));
jest.mock('../playback/manager', () => ({
  playbackManager: { stop: () => mockStop(), pause: () => mockPause(), play: () => mockPlay() },
}));
jest.mock('../playback/store', () => ({
  usePlaybackStore: { getState: () => ({ clear: mockClear, isPlaying: mockIsPlaying }) },
}));

type AlertButton = { text?: string; onPress?: () => void };

beforeEach(() => {
  jest.clearAllMocks();
  mockAccount = { kind: 'anonymous' };
  mockIsPlaying = false;
  Platform.OS = 'ios';
  jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
});

/** Presses the confirmation alert's button named `text`. */
async function confirm(text: string) {
  const buttons = jest.mocked(Alert.alert).mock.lastCall?.[2] as AlertButton[];
  await act(async () => {
    buttons.find((button) => button.text === text)?.onPress?.();
  });
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

describe('account route, anonymous (BOI-33)', () => {
  it('signs in with Apple, then re-reads the account', async () => {
    const screen = await render(<AccountRoute />);
    expect(allText(screen)).toContain('without signing in');
    // Supabase merges this device's history into an existing account, so the copy may promise it.
    expect(allText(screen)).toContain('keep your reflections and progress with you');
    expect(allText(screen)).toContain('12 months');
    await press(getByLabel(screen, 'Continue with Apple'));
    expect(mockSignInWithApple).toHaveBeenCalledTimes(1);
    expect(mockRefresh).toHaveBeenCalledTimes(1);
  });

  it('signs in with Google', async () => {
    const screen = await render(<AccountRoute />);
    await press(getByText(screen, 'Continue with Google'));
    expect(mockSignInWithGoogle).toHaveBeenCalledTimes(1);
    expect(mockRefresh).toHaveBeenCalledTimes(1);
  });

  it('starts one sign-in, not two, on a double tap', async () => {
    let finish: () => void = () => undefined;
    mockSignInWithGoogle.mockImplementationOnce(() => new Promise<undefined>((resolve) => (finish = () => resolve(undefined))));
    const screen = await render(<AccountRoute />);
    const google = getByText(screen, 'Continue with Google');
    await act(async () => {
      void (google.props.onPress as () => void)();
      void (google.props.onPress as () => void)();
    });
    expect(allText(screen)).toContain('One moment…');
    await act(async () => {
      finish();
    });
    expect(mockSignInWithGoogle).toHaveBeenCalledTimes(1);
  });

  it('tells the user when a sign-in fails, and stays anonymous', async () => {
    const failure = new Error('offline');
    mockSignInWithApple.mockRejectedValueOnce(failure);
    const screen = await render(<AccountRoute />);
    await press(getByLabel(screen, 'Continue with Apple'));
    expect(mockCaptureException).toHaveBeenCalledWith(failure, { tags: { area: 'auth', provider: 'apple' } });
    expect(Alert.alert).toHaveBeenCalledWith('Sign-in failed', expect.any(String));
    expect(mockRefresh).not.toHaveBeenCalled();
  });

  it('closes', async () => {
    const screen = await render(<AccountRoute />);
    await press(getByLabel(screen, 'Close'));
    expect(mockBack).toHaveBeenCalled();
  });
});

describe('account route, no session (BOI-33)', () => {
  beforeEach(() => {
    mockAccount = { kind: 'no-session' };
  });

  it('retries the anonymous session from Try again', async () => {
    const screen = await render(<AccountRoute />);
    await press(getByText(screen, 'Try again'));
    expect(mockRetry).toHaveBeenCalledTimes(1);
  });

  it('still lets the person sign in', async () => {
    const screen = await render(<AccountRoute />);
    await press(getByText(screen, 'Continue with Google'));
    expect(mockSignInWithGoogle).toHaveBeenCalledTimes(1);
  });
});

describe('account route, signed in (BOI-33)', () => {
  beforeEach(() => {
    mockAccount = { kind: 'linked', provider: 'google' };
  });

  it('confirms, signs out, ends playback and re-reads the account', async () => {
    const screen = await render(<AccountRoute />);
    expect(allText(screen)).toContain('Signed in with Google');
    await press(getByText(screen, 'Sign out'));
    expect(Alert.alert).toHaveBeenCalledWith('Sign out?', expect.any(String), expect.any(Array));
    expect(mockSignOutAccount).not.toHaveBeenCalled();
    await confirm('Sign out');
    expect(mockSignOutAccount).toHaveBeenCalledTimes(1);
    expect(mockStop).toHaveBeenCalled();
    expect(mockClear).toHaveBeenCalled();
    expect(mockRefresh).toHaveBeenCalled();
    expect(mockRetry).not.toHaveBeenCalled();
  });

  it('pauses playback and suspends completion while the account changes (BOI-33)', async () => {
    const { isSessionCompletionSuspended } = jest.requireActual<typeof Hold>('../account/playbackHold');
    mockIsPlaying = true;
    let suspendedDuringSignOut = false;
    mockSignOutAccount.mockImplementationOnce(async () => {
      suspendedDuringSignOut = isSessionCompletionSuspended();
      expect(mockPause).toHaveBeenCalledTimes(1);
      return 'anonymous';
    });
    const screen = await render(<AccountRoute />);
    await press(getByText(screen, 'Sign out'));
    await confirm('Sign out');
    expect(suspendedDuringSignOut).toBe(true);
    expect(mockStop).toHaveBeenCalled();
    expect(mockPlay).not.toHaveBeenCalled();
    expect(isSessionCompletionSuspended()).toBe(false);
  });

  it('resumes the paused session when the sign-out fails', async () => {
    mockIsPlaying = true;
    mockSignOutAccount.mockRejectedValueOnce(new Error('native'));
    const screen = await render(<AccountRoute />);
    await press(getByText(screen, 'Sign out'));
    await confirm('Sign out');
    expect(mockPause).toHaveBeenCalledTimes(1);
    expect(mockPlay).toHaveBeenCalledTimes(1);
    expect(mockStop).not.toHaveBeenCalled();
  });

  it('does nothing when the confirmation is cancelled', async () => {
    const screen = await render(<AccountRoute />);
    await press(getByText(screen, 'Sign out'));
    await confirm('Cancel');
    expect(mockSignOutAccount).not.toHaveBeenCalled();
  });

  it('reports a fresh anonymous session that could not start', async () => {
    const failure = new Error('offline');
    mockSignOutAccount.mockImplementationOnce(async (report) => {
      report(failure);
      return 'signed-out';
    });
    const screen = await render(<AccountRoute />);
    await press(getByText(screen, 'Sign out'));
    await confirm('Sign out');
    expect(mockCaptureException).toHaveBeenCalledWith(failure, {
      tags: { area: 'auth', stage: 'anonymousAfterSignOut' },
    });
    expect(mockClear).toHaveBeenCalled();
    // No session to show: retry it rather than wait on one nothing else would start.
    expect(mockRetry).toHaveBeenCalledTimes(1);
    expect(mockRefresh).not.toHaveBeenCalled();
  });

  it('pauses the sign-out calmly when a waiting merge claim cannot be settled first', async () => {
    const { ClaimSettlementError } = jest.requireActual<typeof AccountLink>('../supabase/accountLink');
    const failure = new ClaimSettlementError(new Error('disk'));
    mockSignOutAccount.mockRejectedValueOnce(failure);
    const screen = await render(<AccountRoute />);
    await press(getByText(screen, 'Sign out'));
    await confirm('Sign out');
    expect(mockCaptureException).toHaveBeenCalledWith(failure, { tags: { area: 'auth', stage: 'signOut' } });
    expect(Alert.alert).toHaveBeenLastCalledWith('Sign-out paused', expect.stringContaining('still signed in'));
    expect(mockStop).not.toHaveBeenCalled();
    expect(mockRefresh).not.toHaveBeenCalled();
  });

  it('tells the user when the sign-out fails, and keeps playback', async () => {
    const failure = new Error('native');
    mockSignOutAccount.mockRejectedValueOnce(failure);
    const screen = await render(<AccountRoute />);
    await press(getByText(screen, 'Sign out'));
    await confirm('Sign out');
    expect(mockCaptureException).toHaveBeenCalledWith(failure, { tags: { area: 'auth', stage: 'signOut' } });
    expect(Alert.alert).toHaveBeenLastCalledWith('Sign-out failed', expect.any(String));
    expect(mockStop).not.toHaveBeenCalled();
  });
});
