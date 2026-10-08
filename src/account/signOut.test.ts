import { signOutToAnonymous, type SignOutDeps } from './signOut';

function deps(): SignOutDeps & { calls: string[] } {
  const calls: string[] = [];
  return {
    calls,
    revokeProvider: jest.fn(async () => {
      calls.push('revokeProvider');
    }),
    signOut: jest.fn(async () => {
      calls.push('signOut');
    }),
    startAnonymousSession: jest.fn(async () => {
      calls.push('startAnonymousSession');
    }),
    report: jest.fn(),
  };
}

describe('signOutToAnonymous (BOI-33)', () => {
  it('revokes the native provider, signs out, then starts a fresh anonymous session', async () => {
    const d = deps();
    await expect(signOutToAnonymous(d)).resolves.toBe('anonymous');
    expect(d.calls).toEqual(['revokeProvider', 'signOut', 'startAnonymousSession']);
  });

  it('signs out even when there was no native provider session to revoke', async () => {
    const d = deps();
    jest.mocked(d.revokeProvider).mockRejectedValueOnce(new Error('not signed in'));
    await expect(signOutToAnonymous(d)).resolves.toBe('anonymous');
    expect(d.signOut).toHaveBeenCalled();
    expect(d.report).not.toHaveBeenCalled();
  });

  it('throws a failed sign-out and starts no new session', async () => {
    const d = deps();
    const failure = new Error('offline');
    jest.mocked(d.signOut).mockRejectedValueOnce(failure);
    await expect(signOutToAnonymous(d)).rejects.toBe(failure);
    expect(d.startAnonymousSession).not.toHaveBeenCalled();
  });

  it('stays signed out, and reports, when the new anonymous session cannot start yet', async () => {
    const d = deps();
    const failure = new Error('offline');
    jest.mocked(d.startAnonymousSession).mockRejectedValueOnce(failure);
    await expect(signOutToAnonymous(d)).resolves.toBe('signed-out');
    expect(d.report).toHaveBeenCalledWith(failure);
  });
});
