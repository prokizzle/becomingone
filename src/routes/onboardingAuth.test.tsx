// The onboarding sign-in route marks onboarding complete before it enters the app (BOI-33).
import React from 'react';
import { Alert } from 'react-native';

import AuthRoute from '../../app/onboarding/auth';
import { render } from '../testing/render.testutil';

const order: string[] = [];
const mockReplace = jest.fn((href: string) => order.push(`replace:${href}`));
const mockMarkComplete = jest.fn(async () => {
  order.push('markComplete');
});
const mockSignInWithApple = jest.fn();
const mockSignInWithGoogle = jest.fn();
const mockCaptureException = jest.fn();
let authProps: Record<string, () => Promise<void> | void> = {};

jest.mock('expo-router', () => ({
  router: { replace: (href: string) => mockReplace(href), back: jest.fn() },
}));
jest.mock('@sentry/react-native', () => ({
  captureException: (...args: unknown[]) => mockCaptureException(...args),
}));
jest.mock('../navigation/onboardingGateInstance', () => ({
  markOnboardingComplete: () => mockMarkComplete(),
}));
jest.mock('../firebase/auth', () => ({
  signInWithApple: () => mockSignInWithApple(),
  signInWithGoogle: () => mockSignInWithGoogle(),
}));
jest.mock('../screens/onboarding/Auth', () => ({
  Auth: (props: Record<string, () => Promise<void> | void>) => {
    authProps = props;
    return null;
  },
}));

beforeEach(() => {
  jest.clearAllMocks();
  order.length = 0;
  jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
});

describe('onboarding sign-in route (BOI-33)', () => {
  it('"explore first" records onboarding as complete, then enters the tabs', async () => {
    await render(<AuthRoute />);
    await authProps.onExplore();
    expect(order).toEqual(['markComplete', 'replace:/(tabs)']);
  });

  it('a successful sign-in records onboarding as complete, then enters the tabs', async () => {
    mockSignInWithApple.mockResolvedValueOnce(undefined);
    await render(<AuthRoute />);
    await authProps.onApple();
    expect(order).toEqual(['markComplete', 'replace:/(tabs)']);
  });

  it('a cancelled sign-in stays on the screen, unreported', async () => {
    mockSignInWithGoogle.mockRejectedValueOnce(Object.assign(new Error('cancel'), { code: 'SIGN_IN_CANCELLED' }));
    await render(<AuthRoute />);
    await authProps.onGoogle();
    expect(order).toEqual([]);
    expect(mockCaptureException).not.toHaveBeenCalled();
    expect(Alert.alert).not.toHaveBeenCalled();
  });

  it('a failed sign-in stays on the screen, reports, and tells the user', async () => {
    const failure = new Error('offline');
    mockSignInWithGoogle.mockRejectedValueOnce(failure);
    await render(<AuthRoute />);
    await authProps.onGoogle();
    expect(order).toEqual([]);
    expect(mockCaptureException).toHaveBeenCalledWith(failure, { tags: { area: 'auth', provider: 'google' } });
    expect(Alert.alert).toHaveBeenCalledWith('Sign-in failed', expect.any(String));
  });
});
