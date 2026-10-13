import { DeletionBlockedError, deleteAnonymousAccount, type DeletionDeps } from './deletion';

const UID = 'anon-1';

function deps(overrides: Partial<DeletionDeps> = {}) {
  const calls: string[] = [];
  const step = (name: string) => async () => {
    calls.push(name);
  };
  const base: DeletionDeps = {
    currentUser: async () => {
      calls.push('currentUser');
      return { uid: UID };
    },
    deleteAccount: step('deleteAccount'),
    clearDeviceData: step('clearDeviceData'),
    signOutLocal: step('signOutLocal'),
    clearLocalSession: step('clearLocalSession'),
    startAnonymousSession: step('startAnonymousSession'),
    report: jest.fn(),
  };
  return { deps: { ...base, ...overrides }, calls };
}

describe('deleteAnonymousAccount (SAT-139)', () => {
  it('deletes the server account first, then clears the phone and starts a fresh anonymous account', async () => {
    const { deps: d, calls } = deps();
    await expect(deleteAnonymousAccount(d, UID)).resolves.toEqual({ deviceCleared: true, session: 'anonymous' });
    expect(calls).toEqual(['currentUser', 'deleteAccount', 'clearDeviceData', 'signOutLocal', 'startAnonymousSession']);
  });

  it('offline (no session can be read): nothing is deleted, on the server or the phone', async () => {
    const { deps: d, calls } = deps({ currentUser: async () => null });
    await expect(deleteAnonymousAccount(d, UID)).rejects.toEqual(new DeletionBlockedError('no-session'));
    expect(calls).toEqual([]);
  });

  it('a different account than the one confirmed: nothing is deleted', async () => {
    const { deps: d, calls } = deps({ currentUser: async () => ({ uid: 'someone-else' }) });
    await expect(deleteAnonymousAccount(d, UID)).rejects.toEqual(new DeletionBlockedError('account-changed'));
    expect(calls).not.toContain('deleteAccount');
  });

  it('a failed server delete throws as it came and leaves the phone as it was', async () => {
    const failure = new Error('network');
    const { deps: d, calls } = deps({
      deleteAccount: async () => {
        throw failure;
      },
    });
    await expect(deleteAnonymousAccount(d, UID)).rejects.toBe(failure);
    expect(calls).toEqual(['currentUser']);
  });

  it('a failed phone step is reported and the rest still runs', async () => {
    const { deps: d, calls } = deps({
      clearDeviceData: async () => {
        throw new Error('storage');
      },
    });
    await expect(deleteAnonymousAccount(d, UID)).resolves.toEqual({ deviceCleared: false, session: 'anonymous' });
    expect(calls).toEqual(['currentUser', 'deleteAccount', 'signOutLocal', 'startAnonymousSession']);
    expect(d.report).toHaveBeenCalledWith('clear_device_data_failed', expect.any(Error));
  });

  it('a failed sign-out clears the stored session before a new anonymous account starts (Copilot, Sentry on #1036)', async () => {
    const { deps: d, calls } = deps({
      signOutLocal: async () => {
        throw new Error('offline');
      },
    });
    await expect(deleteAnonymousAccount(d, UID)).resolves.toEqual({ deviceCleared: true, session: 'anonymous' });
    expect(calls).toEqual(['currentUser', 'deleteAccount', 'clearDeviceData', 'clearLocalSession', 'startAnonymousSession']);
    expect(d.report).toHaveBeenCalledWith('sign_out_after_delete_failed', expect.any(Error));
  });

  it('if the dead session cannot be cleared either, no new session is started on top of it', async () => {
    const { deps: d, calls } = deps({
      signOutLocal: async () => {
        throw new Error('offline');
      },
      clearLocalSession: async () => {
        throw new Error('storage');
      },
    });
    await expect(deleteAnonymousAccount(d, UID)).resolves.toEqual({ deviceCleared: true, session: 'stale' });
    expect(calls).not.toContain('startAnonymousSession');
    expect(d.report).toHaveBeenCalledWith('clear_local_session_failed', expect.any(Error));
  });

  it('a new anonymous account that cannot start yet (offline) leaves the app signed out', async () => {
    const { deps: d } = deps({
      startAnonymousSession: async () => {
        throw new Error('offline');
      },
    });
    await expect(deleteAnonymousAccount(d, UID)).resolves.toEqual({ deviceCleared: true, session: 'signed-out' });
    expect(d.report).toHaveBeenCalledWith('anonymous_after_delete_failed', expect.any(Error));
  });
});
