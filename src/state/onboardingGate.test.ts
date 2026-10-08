import {
  ONBOARDING_COMPLETE_KEY,
  createOnboardingGate,
  decideLaunchRoute,
  type OnboardingGateDeps,
} from './onboardingGate';

function deps(overrides: Partial<OnboardingGateDeps> = {}): OnboardingGateDeps & {
  stored: Map<string, string>;
} {
  const stored = new Map<string, string>();
  return {
    stored,
    storage: {
      getItem: jest.fn(async (key: string) => stored.get(key) ?? null),
      setItem: jest.fn(async (key: string, value: string) => {
        stored.set(key, value);
      }),
    },
    hasPermanentAccount: jest.fn(async () => false),
    report: jest.fn(),
    ...overrides,
  };
}

describe('decideLaunchRoute (BOI-33)', () => {
  it('sends a fresh install, with no flag and no permanent account, to onboarding', () => {
    expect(decideLaunchRoute({ completed: false, hasPermanentAccount: false })).toBe('onboarding');
  });

  it('lets a returning signed-in user straight in even without the flag', () => {
    expect(decideLaunchRoute({ completed: false, hasPermanentAccount: true })).toBe('tabs');
  });

  it('lets anyone who finished onboarding straight in', () => {
    expect(decideLaunchRoute({ completed: true, hasPermanentAccount: false })).toBe('tabs');
  });
});

describe('createOnboardingGate (BOI-33)', () => {
  it('routes a fresh install to onboarding', async () => {
    const d = deps();
    await expect(createOnboardingGate(d).resolveLaunchRoute()).resolves.toBe('onboarding');
    expect(d.storage.getItem).toHaveBeenCalledWith(ONBOARDING_COMPLETE_KEY);
  });

  it('routes to the tabs once the flag is stored', async () => {
    const d = deps();
    d.stored.set(ONBOARDING_COMPLETE_KEY, '1');
    await expect(createOnboardingGate(d).resolveLaunchRoute()).resolves.toBe('tabs');
    expect(d.hasPermanentAccount).not.toHaveBeenCalled();
  });

  it('routes a permanent account with no flag to the tabs', async () => {
    const d = deps({ hasPermanentAccount: jest.fn(async () => true) });
    await expect(createOnboardingGate(d).resolveLaunchRoute()).resolves.toBe('tabs');
  });

  it('has no cached route until the user is let in, then remembers it for this launch', async () => {
    const d = deps();
    d.stored.set(ONBOARDING_COMPLETE_KEY, '1');
    const gate = createOnboardingGate(d);
    expect(gate.cachedRoute()).toBeNull();
    await gate.resolveLaunchRoute();
    expect(gate.cachedRoute()).toBe('tabs');
    jest.mocked(d.storage.getItem).mockClear();
    await expect(gate.resolveLaunchRoute()).resolves.toBe('tabs');
    expect(d.storage.getItem).not.toHaveBeenCalled();
  });

  it('does not cache onboarding: a later resolve reads again', async () => {
    const d = deps();
    const gate = createOnboardingGate(d);
    await expect(gate.resolveLaunchRoute()).resolves.toBe('onboarding');
    expect(gate.cachedRoute()).toBeNull();
    d.stored.set(ONBOARDING_COMPLETE_KEY, '1');
    await expect(gate.resolveLaunchRoute()).resolves.toBe('tabs');
  });

  it('persists completion and answers from memory afterwards', async () => {
    const d = deps();
    const gate = createOnboardingGate(d);
    await gate.markComplete();
    expect(d.stored.get(ONBOARDING_COMPLETE_KEY)).toBe('1');
    expect(gate.cachedRoute()).toBe('tabs');
    jest.mocked(d.storage.getItem).mockClear();
    await expect(gate.resolveLaunchRoute()).resolves.toBe('tabs');
    expect(d.storage.getItem).not.toHaveBeenCalled();
  });

  it('still lets the user in this launch, and reports, when the flag cannot be written', async () => {
    const failure = new Error('disk full');
    const d = deps();
    jest.mocked(d.storage.setItem).mockRejectedValueOnce(failure);
    const gate = createOnboardingGate(d);
    await expect(gate.markComplete()).resolves.toBeUndefined();
    expect(d.report).toHaveBeenCalledWith(failure, 'write');
    await expect(gate.resolveLaunchRoute()).resolves.toBe('tabs');
  });

  it('treats an unreadable flag as absent and reports it', async () => {
    const failure = new Error('storage unavailable');
    const d = deps();
    jest.mocked(d.storage.getItem).mockRejectedValueOnce(failure);
    await expect(createOnboardingGate(d).resolveLaunchRoute()).resolves.toBe('onboarding');
    expect(d.report).toHaveBeenCalledWith(failure, 'read');
  });

  it('treats an unreadable account as not permanent and reports it', async () => {
    const failure = new Error('session unreadable');
    const d = deps({ hasPermanentAccount: jest.fn(async () => {
      throw failure;
    }) });
    await expect(createOnboardingGate(d).resolveLaunchRoute()).resolves.toBe('onboarding');
    expect(d.report).toHaveBeenCalledWith(failure, 'account');
  });
});
