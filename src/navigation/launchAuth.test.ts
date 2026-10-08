import { startLaunchAuth } from './launchAuth';

const mockEnsureAnonymousAuth = jest.fn();
const mockEnsureAppSessionBound = jest.fn();
const mockRedeemPendingMergeClaim = jest.fn(async () => 'none');

jest.mock('../firebase/auth', () => ({
  ensureAnonymousAuth: (...args: unknown[]) => mockEnsureAnonymousAuth(...args),
}));
jest.mock('../supabase/auth', () => ({
  ensureAppSessionBound: (...args: unknown[]) => mockEnsureAppSessionBound(...args),
  redeemPendingMergeClaim: () => mockRedeemPendingMergeClaim(),
}));

beforeEach(() => {
  jest.clearAllMocks();
  mockEnsureAppSessionBound.mockResolvedValue('bound');
});

describe('startLaunchAuth (GOO-1009)', () => {
  it('runs the ensure-bound only after the anonymous sign-in resolves', async () => {
    const order: string[] = [];
    let resolveAuth: (value: unknown) => void = () => undefined;
    mockEnsureAnonymousAuth.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveAuth = (value) => {
            order.push('auth');
            resolve(value);
          };
        }),
    );
    mockEnsureAppSessionBound.mockImplementation(async () => {
      order.push('bind');
      return 'bound';
    });

    const launched = startLaunchAuth();
    await Promise.resolve();
    expect(mockEnsureAppSessionBound).not.toHaveBeenCalled();

    resolveAuth({ uid: 'anon-uid' });
    await launched;

    expect(mockEnsureAppSessionBound).toHaveBeenCalledTimes(1);
    expect(order).toEqual(['auth', 'bind']);
  });

  it('retries a pending merge claim after the bind (BOI-21)', async () => {
    const order: string[] = [];
    mockEnsureAnonymousAuth.mockResolvedValue({ uid: 'anon-uid' });
    mockEnsureAppSessionBound.mockImplementation(async () => {
      order.push('bind');
      return 'bound';
    });
    mockRedeemPendingMergeClaim.mockImplementation(async () => {
      order.push('redeem');
      return 'merged';
    });
    await startLaunchAuth();
    expect(order).toEqual(['bind', 'redeem']);
  });

  it('skips the bind and swallows the error when the anonymous sign-in fails', async () => {
    mockEnsureAnonymousAuth.mockRejectedValue(new Error('offline'));

    await expect(startLaunchAuth()).resolves.toBeUndefined();

    expect(mockEnsureAppSessionBound).not.toHaveBeenCalled();
    expect(mockRedeemPendingMergeClaim).not.toHaveBeenCalled();
  });

  it('never rejects, even if the bind does', async () => {
    mockEnsureAnonymousAuth.mockResolvedValue({ uid: 'anon-uid' });
    mockEnsureAppSessionBound.mockRejectedValue(new Error('contract broken'));

    await expect(startLaunchAuth()).resolves.toBeUndefined();
  });
});
