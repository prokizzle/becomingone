const mockStorage = new Map<string, string>();
const mockAsyncStorage = {
  getItem: jest.fn(async (key: string) => mockStorage.get(key) ?? null),
  setItem: jest.fn(async (key: string, value: string) => {
    mockStorage.set(key, value);
  }),
};
const mockHasPermanentAccount = jest.fn(async () => false);
const mockCaptureException = jest.fn();

jest.mock('@react-native-async-storage/async-storage', () => ({ __esModule: true, default: mockAsyncStorage }));
jest.mock('@sentry/react-native', () => ({ captureException: (...args: unknown[]) => mockCaptureException(...args) }));
jest.mock('../firebase/auth', () => ({ hasPermanentAccount: () => mockHasPermanentAccount() }));

import { ONBOARDING_COMPLETE_KEY } from '../state/onboardingGate';
import type * as Instance from './onboardingGateInstance';

// Required after the mocks above are initialised: an import would be hoisted above them.
const { markOnboardingComplete, onboardingGate } =
  jest.requireActual<typeof Instance>('./onboardingGateInstance');

describe('onboardingGateInstance (BOI-33)', () => {
  it('sends a fresh install to onboarding, then lets it in once onboarding is marked complete', async () => {
    await expect(onboardingGate.resolveLaunchRoute()).resolves.toBe('onboarding');
    await markOnboardingComplete();
    expect(mockStorage.get(ONBOARDING_COMPLETE_KEY)).toBe('1');
    await expect(onboardingGate.resolveLaunchRoute()).resolves.toBe('tabs');
  });

  it('reports a storage failure to Sentry with fixed tags', async () => {
    const failure = new Error('disk full');
    mockAsyncStorage.setItem.mockRejectedValueOnce(failure);
    await markOnboardingComplete();
    expect(mockCaptureException).toHaveBeenCalledWith(failure, {
      tags: { area: 'onboarding-gate', stage: 'write' },
    });
  });
});
