import { startLaunchAuth } from './launchAuth';

const mockEnsureAnonymousAuth = jest.fn();
const mockEnsureShanksSessionBound = jest.fn();

jest.mock('../firebase/auth', () => ({
  ensureAnonymousAuth: (...args: unknown[]) => mockEnsureAnonymousAuth(...args),
}));
jest.mock('../supabase/auth', () => ({
  ensureShanksSessionBound: (...args: unknown[]) => mockEnsureShanksSessionBound(...args),
}));

beforeEach(() => {
  jest.clearAllMocks();
  mockEnsureShanksSessionBound.mockResolvedValue('bound');
});

describe('startLaunchAuth (GOO-1009)', () => {
  it('runs the Shanks ensure-bound only after the anonymous sign-in resolves', async () => {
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
    mockEnsureShanksSessionBound.mockImplementation(async () => {
      order.push('bind');
      return 'bound';
    });

    const launched = startLaunchAuth();
    await Promise.resolve();
    expect(mockEnsureShanksSessionBound).not.toHaveBeenCalled();

    resolveAuth({ uid: 'anon-uid' });
    await launched;

    expect(mockEnsureShanksSessionBound).toHaveBeenCalledTimes(1);
    expect(order).toEqual(['auth', 'bind']);
  });

  it('skips the bind and swallows the error when the anonymous sign-in fails', async () => {
    mockEnsureAnonymousAuth.mockRejectedValue(new Error('offline'));

    await expect(startLaunchAuth()).resolves.toBeUndefined();

    expect(mockEnsureShanksSessionBound).not.toHaveBeenCalled();
  });

  it('never rejects, even if the bind does', async () => {
    mockEnsureAnonymousAuth.mockResolvedValue({ uid: 'anon-uid' });
    mockEnsureShanksSessionBound.mockRejectedValue(new Error('contract broken'));

    await expect(startLaunchAuth()).resolves.toBeUndefined();
  });
});
