import {
  AnonymousHistoryAtRiskError,
  ClaimSettlementError,
  MERGE_CLAIM_TTL_MS,
  combineOutcomes,
  linkOrSwitch,
  parsePendingClaims,
  redeemPendingClaim,
  settlePendingClaimBeforeSignOut,
  type AccountLinkDeps,
  type PendingMergeClaim,
} from './accountLink';
import { createSerialQueue } from './serialQueue';

const NOW = 1_800_000_000_000;
const ANON = { id: 'anon-uid', is_anonymous: true };
const PERMANENT = { id: 'existing-uid', is_anonymous: false };
const linkedSession = { access_token: 'linked-access' };
const switchedSession = { access_token: 'switched-access' };
const alreadyLinked = { code: 'identity_already_exists', message: 'Identity is already linked' };
const apple = { provider: 'apple' as const, idToken: 'apple-id-token', nonce: 'raw-nonce' };

interface Harness extends AccountLinkDeps {
  stored: { claims: PendingMergeClaim[] };
  calls: string[];
}

function harness(): Harness {
  const stored: { claims: PendingMergeClaim[] } = { claims: [] };
  const calls: string[] = [];
  return {
    stored,
    calls,
    client: {
      linkIdentity: jest.fn(async () => {
        calls.push('linkIdentity');
        return { data: { session: linkedSession }, error: null };
      }),
      signInWithIdToken: jest.fn(async () => {
        calls.push('signInWithIdToken');
        return { data: { user: { id: PERMANENT.id }, session: switchedSession }, error: null };
      }),
      sessionUser: jest.fn(async () => ANON),
      createMergeClaim: jest.fn(async () => {
        calls.push('createMergeClaim');
        return 'claim-token';
      }),
      redeemMergeClaim: jest.fn(async (token: string, uid: string) => {
        calls.push(`redeem:${token}:${uid}`);
      }),
      hasAnonymousData: jest.fn(async () => true),
    },
    claims: {
      load: jest.fn(async () => stored.claims),
      save: jest.fn(async (claims: readonly PendingMergeClaim[]) => {
        calls.push('saveClaim');
        stored.claims = [...claims];
      }),
      clear: jest.fn(async () => {
        calls.push('clearClaim');
        stored.claims = [];
      }),
      exclusive: createSerialQueue(),
    },
    bind: jest.fn(async (_session, _evidence, site) => {
      calls.push(`bind:${site}`);
      return 'not-bound' as const;
    }),
    report: jest.fn(),
    now: () => NOW,
    isSignInActive: () => false,
    onMerged: jest.fn(() => {
      calls.push('onMerged');
    }),
  };
}

describe('linkOrSwitch (BOI-21, BOI-33)', () => {
  it('links the identity to the anonymous account and binds the session it minted', async () => {
    const h = harness();
    await expect(linkOrSwitch(h, apple)).resolves.toEqual({ kind: 'linked' });
    expect(h.client.linkIdentity).toHaveBeenCalledWith({ provider: 'apple', token: 'apple-id-token', nonce: 'raw-nonce' });
    expect(h.bind).toHaveBeenCalledWith(linkedSession, apple, 'linkIdentity');
    expect(h.client.createMergeClaim).not.toHaveBeenCalled();
    expect(h.client.signInWithIdToken).not.toHaveBeenCalled();
  });

  it('sends no nonce for a Google token', async () => {
    const h = harness();
    jest.mocked(h.client.linkIdentity).mockResolvedValueOnce({ data: null, error: null });
    await linkOrSwitch(h, { provider: 'google', idToken: 'google-id-token' });
    expect(h.client.linkIdentity).toHaveBeenCalledWith({ provider: 'google', token: 'google-id-token' });
    expect(h.bind).toHaveBeenCalledWith(undefined, { provider: 'google', idToken: 'google-id-token' }, 'linkIdentity');
  });

  it.each(['refused', 'skipped', 'failed'] as const)(
    'still links when the bind is %s (a 403 token_wrong_azp, an Android Google skip, an outage)',
    async (outcome) => {
      const h = harness();
      jest.mocked(h.bind).mockResolvedValueOnce(outcome);
      await expect(linkOrSwitch(h, apple)).resolves.toEqual({ kind: 'linked' });
    },
  );

  it('still switches and merges when the bind is refused', async () => {
    const h = harness();
    jest.mocked(h.client.linkIdentity).mockResolvedValueOnce({ data: null, error: alreadyLinked });
    jest.mocked(h.bind).mockResolvedValueOnce('refused');
    await expect(linkOrSwitch(h, apple)).resolves.toEqual({ kind: 'switched', merge: 'merged' });
  });

  it('throws any other link error unchanged, without switching or minting', async () => {
    const h = harness();
    const failure = { code: 'unexpected_failure', message: 'boom' };
    jest.mocked(h.client.linkIdentity).mockResolvedValueOnce({ data: null, error: failure });
    await expect(linkOrSwitch(h, apple)).rejects.toBe(failure);
    expect(h.client.createMergeClaim).not.toHaveBeenCalled();
    expect(h.client.signInWithIdToken).not.toHaveBeenCalled();
    expect(h.bind).not.toHaveBeenCalled();
  });

  describe('when the identity already owns another account', () => {
    it('mints and stores a claim while anonymous, switches, binds, redeems, then clears the claim', async () => {
      const h = harness();
      jest.mocked(h.client.linkIdentity).mockResolvedValueOnce({ data: null, error: alreadyLinked });
      await expect(linkOrSwitch(h, apple)).resolves.toEqual({ kind: 'switched', merge: 'merged' });
      expect(h.calls).toEqual([
        'createMergeClaim',
        'saveClaim',
        'signInWithIdToken',
        'bind:signInWithIdToken',
        'saveClaim',
        'redeem:claim-token:existing-uid',
        'clearClaim',
        'onMerged',
      ]);
      expect(h.claims.save).toHaveBeenNthCalledWith(1, [{ token: 'claim-token', sourceUid: 'anon-uid', mintedAt: NOW }]);
      // Once the switch lands, the claim names the account it belongs to.
      expect(h.claims.save).toHaveBeenNthCalledWith(2, [
        { token: 'claim-token', sourceUid: 'anon-uid', mintedAt: NOW, targetUid: 'existing-uid' },
      ]);
      expect(h.client.signInWithIdToken).toHaveBeenCalledWith({ provider: 'apple', token: 'apple-id-token', nonce: 'raw-nonce' });
      expect(h.bind).toHaveBeenCalledWith(switchedSession, apple, 'signInWithIdToken');
      expect(h.stored.claims).toEqual([]);
    });

    it('switches without a claim when the session is not anonymous', async () => {
      const h = harness();
      jest.mocked(h.client.linkIdentity).mockResolvedValueOnce({ data: null, error: alreadyLinked });
      jest.mocked(h.client.sessionUser).mockResolvedValueOnce(PERMANENT);
      await expect(linkOrSwitch(h, apple)).resolves.toEqual({ kind: 'switched', merge: 'none' });
      expect(h.client.createMergeClaim).not.toHaveBeenCalled();
      expect(h.client.redeemMergeClaim).not.toHaveBeenCalled();
    });

    it('refuses to switch when the session cannot be read and history may be at stake', async () => {
      const failure = new Error('storage');
      // Holding history, or unable to tell: either way the switch could strand it.
      for (const history of [true, new Error('offline')]) {
        const h = harness();
        jest.mocked(h.client.linkIdentity).mockResolvedValueOnce({ data: null, error: alreadyLinked });
        jest.mocked(h.client.sessionUser).mockRejectedValueOnce(failure);
        if (history instanceof Error) jest.mocked(h.client.hasAnonymousData).mockRejectedValueOnce(history);
        await expect(linkOrSwitch(h, apple)).rejects.toBeInstanceOf(AnonymousHistoryAtRiskError);
        expect(h.report).toHaveBeenCalledWith(failure, 'sessionUser');
        expect(h.client.createMergeClaim).not.toHaveBeenCalled();
        expect(h.client.signInWithIdToken).not.toHaveBeenCalled();
      }
    });

    it('switches without a claim when the session cannot be read but the account holds no history', async () => {
      const h = harness();
      jest.mocked(h.client.linkIdentity).mockResolvedValueOnce({ data: null, error: alreadyLinked });
      jest.mocked(h.client.sessionUser).mockRejectedValueOnce(new Error('storage'));
      jest.mocked(h.client.hasAnonymousData).mockResolvedValueOnce(false);
      await expect(linkOrSwitch(h, apple)).resolves.toEqual({ kind: 'switched', merge: 'none' });
      expect(h.client.createMergeClaim).not.toHaveBeenCalled();
    });

    it('refuses to switch when history is at stake and no claim can be minted', async () => {
      const h = harness();
      const failure = new Error('rpc down');
      jest.mocked(h.client.linkIdentity).mockResolvedValueOnce({ data: null, error: alreadyLinked });
      jest.mocked(h.client.createMergeClaim).mockRejectedValueOnce(failure);
      await expect(linkOrSwitch(h, apple)).rejects.toBeInstanceOf(AnonymousHistoryAtRiskError);
      expect(h.report).toHaveBeenCalledWith(failure, 'createMergeClaim');
      expect(h.client.signInWithIdToken).not.toHaveBeenCalled();
    });

    it('refuses to switch when history is at stake and the claim cannot be stored', async () => {
      const h = harness();
      const failure = new Error('disk full');
      jest.mocked(h.client.linkIdentity).mockResolvedValueOnce({ data: null, error: alreadyLinked });
      jest.mocked(h.claims.save).mockRejectedValueOnce(failure);
      await expect(linkOrSwitch(h, apple)).rejects.toBeInstanceOf(AnonymousHistoryAtRiskError);
      expect(h.report).toHaveBeenCalledWith(failure, 'saveClaim');
      expect(h.client.signInWithIdToken).not.toHaveBeenCalled();
    });

    it('counts unreadable history as at stake', async () => {
      const h = harness();
      jest.mocked(h.client.linkIdentity).mockResolvedValueOnce({ data: null, error: alreadyLinked });
      jest.mocked(h.client.hasAnonymousData).mockRejectedValueOnce(new Error('offline'));
      jest.mocked(h.client.createMergeClaim).mockRejectedValueOnce(new Error('offline'));
      await expect(linkOrSwitch(h, apple)).rejects.toBeInstanceOf(AnonymousHistoryAtRiskError);
    });

    it('does not let claim housekeeping block the sign-in when there is no history', async () => {
      const h = harness();
      jest.mocked(h.client.linkIdentity).mockResolvedValueOnce({ data: null, error: alreadyLinked });
      jest.mocked(h.client.hasAnonymousData).mockResolvedValueOnce(false);
      jest.mocked(h.client.createMergeClaim).mockRejectedValueOnce(new Error('rpc down'));
      await expect(linkOrSwitch(h, apple)).resolves.toEqual({ kind: 'switched', merge: 'none' });
      expect(h.client.signInWithIdToken).toHaveBeenCalled();
    });

    it('continues without a claim when an empty account’s claim cannot be stored', async () => {
      const h = harness();
      jest.mocked(h.client.linkIdentity).mockResolvedValueOnce({ data: null, error: alreadyLinked });
      jest.mocked(h.client.hasAnonymousData).mockResolvedValueOnce(false);
      jest.mocked(h.claims.save).mockRejectedValueOnce(new Error('disk full'));
      await expect(linkOrSwitch(h, apple)).resolves.toEqual({ kind: 'switched', merge: 'none' });
      expect(h.client.redeemMergeClaim).not.toHaveBeenCalled();
    });

    it('throws a failed switch and leaves the stored claim for the launch retry to settle', async () => {
      const h = harness();
      const failure = { code: 'invalid_credentials', message: 'nope' };
      jest.mocked(h.client.linkIdentity).mockResolvedValueOnce({ data: null, error: alreadyLinked });
      jest.mocked(h.client.signInWithIdToken).mockResolvedValueOnce({ data: null, error: failure });
      await expect(linkOrSwitch(h, apple)).rejects.toBe(failure);
      expect(h.stored.claims.map((c) => c.token)).toEqual(['claim-token']);
      expect(h.bind).not.toHaveBeenCalled();
    });

    it('throws when the switch returns no user', async () => {
      const h = harness();
      jest.mocked(h.client.linkIdentity).mockResolvedValueOnce({ data: null, error: alreadyLinked });
      jest.mocked(h.client.signInWithIdToken).mockResolvedValueOnce({ data: { user: null, session: null }, error: null });
      await expect(linkOrSwitch(h, apple)).rejects.toThrow('signInWithIdToken returned no user');
    });

    it('keeps the claim for a retry when redemption fails transiently', async () => {
      const h = harness();
      const failure = { message: 'fetch failed' };
      jest.mocked(h.client.linkIdentity).mockResolvedValueOnce({ data: null, error: alreadyLinked });
      jest.mocked(h.client.redeemMergeClaim).mockRejectedValueOnce(failure);
      await expect(linkOrSwitch(h, apple)).resolves.toEqual({ kind: 'switched', merge: 'deferred' });
      expect(h.stored.claims.map((c) => c.token)).toEqual(['claim-token']);
      expect(h.stored.claims[0]?.targetUid).toBe('existing-uid');
      expect(h.report).toHaveBeenCalledWith(failure, 'redeemMergeClaim');
      expect(h.onMerged).not.toHaveBeenCalled();
    });

    it('still redeems when the claim’s target cannot be recorded, and reports it', async () => {
      const h = harness();
      const failure = new Error('disk');
      jest.mocked(h.client.linkIdentity).mockResolvedValueOnce({ data: null, error: alreadyLinked });
      jest.mocked(h.claims.save).mockImplementationOnce(async (claims) => {
        h.stored.claims = [...claims];
      });
      jest.mocked(h.claims.save).mockRejectedValueOnce(failure);
      await expect(linkOrSwitch(h, apple)).resolves.toEqual({ kind: 'switched', merge: 'merged' });
      expect(h.report).toHaveBeenCalledWith(failure, 'saveClaim');
      expect(h.client.redeemMergeClaim).toHaveBeenCalledWith('claim-token', 'existing-uid');
    });

    it('keeps the claim when redemption fails with something that is not an error object', async () => {
      const h = harness();
      jest.mocked(h.client.linkIdentity).mockResolvedValueOnce({ data: null, error: alreadyLinked });
      jest.mocked(h.client.redeemMergeClaim).mockRejectedValueOnce('aborted');
      await expect(linkOrSwitch(h, apple)).resolves.toEqual({ kind: 'switched', merge: 'deferred' });
      expect(h.stored.claims.map((c) => c.token)).toEqual(['claim-token']);
    });

    it.each(['claim_not_found', 'cannot_claim_self', 'not_anonymous'])(
      'drops a claim the server says can never be redeemed (%s)',
      async (message) => {
        const h = harness();
        jest.mocked(h.client.linkIdentity).mockResolvedValueOnce({ data: null, error: alreadyLinked });
        jest.mocked(h.client.redeemMergeClaim).mockRejectedValueOnce({ message, code: 'P0002' });
        await expect(linkOrSwitch(h, apple)).resolves.toEqual({ kind: 'switched', merge: 'dropped' });
        expect(h.stored.claims).toEqual([]);
      },
    );

    it('reports, but does not fail the sign-in, when a redeemed claim cannot be cleared', async () => {
      const h = harness();
      const failure = new Error('disk');
      jest.mocked(h.client.linkIdentity).mockResolvedValueOnce({ data: null, error: alreadyLinked });
      jest.mocked(h.claims.clear).mockRejectedValueOnce(failure);
      await expect(linkOrSwitch(h, apple)).resolves.toEqual({ kind: 'switched', merge: 'merged' });
      expect(h.report).toHaveBeenCalledWith(failure, 'clearClaim');
    });
  });
});

describe('redeemPendingClaim at launch (BOI-21)', () => {
  const claim: PendingMergeClaim = { token: 'claim-token', sourceUid: 'anon-uid', mintedAt: NOW - 1000 };

  it('does nothing without a pending claim', async () => {
    const h = harness();
    await expect(redeemPendingClaim(h)).resolves.toBe('none');
    expect(h.client.redeemMergeClaim).not.toHaveBeenCalled();
  });

  it('redeems a pending claim into the account its switch landed in', async () => {
    const h = harness();
    h.stored.claims = [{ ...claim, targetUid: PERMANENT.id }];
    jest.mocked(h.client.sessionUser).mockResolvedValueOnce(PERMANENT);
    await expect(redeemPendingClaim(h)).resolves.toBe('merged');
    expect(h.client.redeemMergeClaim).toHaveBeenCalledWith('claim-token', 'existing-uid');
    expect(h.stored.claims).toEqual([]);
    expect(h.onMerged).toHaveBeenCalledTimes(1);
  });

  it('never redeems a claim that names no account: it waits for the sign-out to name one', async () => {
    const h = harness();
    h.stored.claims = [claim];
    jest.mocked(h.client.sessionUser).mockResolvedValueOnce(PERMANENT);
    await expect(redeemPendingClaim(h)).resolves.toBe('deferred');
    expect(h.client.redeemMergeClaim).not.toHaveBeenCalled();
    expect(h.stored.claims).toEqual([claim]);
  });

  it('never redeems into a different permanent account than the claim’s own', async () => {
    const h = harness();
    h.stored.claims = [{ ...claim, targetUid: PERMANENT.id }];
    jest.mocked(h.client.sessionUser).mockResolvedValueOnce({ id: 'someone-else', is_anonymous: false });
    await expect(redeemPendingClaim(h)).resolves.toBe('deferred');
    expect(h.client.redeemMergeClaim).not.toHaveBeenCalled();
    expect(h.stored.claims.map((c) => c.token)).toEqual(['claim-token']);
  });

  it('drops a claim older than the server TTL', async () => {
    const h = harness();
    h.stored.claims = [{ ...claim, mintedAt: NOW - MERGE_CLAIM_TTL_MS - 1 }];
    await expect(redeemPendingClaim(h)).resolves.toBe('dropped');
    expect(h.stored.claims).toEqual([]);
    expect(h.client.redeemMergeClaim).not.toHaveBeenCalled();
  });

  it('drops a claim whose switch never happened: the device is still its source account', async () => {
    const h = harness();
    h.stored.claims = [claim];
    await expect(redeemPendingClaim(h)).resolves.toBe('dropped');
    expect(h.stored.claims).toEqual([]);
  });

  it('waits while there is no session, the session is another anonymous one, or a sign-in is running', async () => {
    const h = harness();
    h.stored.claims = [claim];
    jest.mocked(h.client.sessionUser).mockResolvedValueOnce(null);
    await expect(redeemPendingClaim(h)).resolves.toBe('deferred');
    jest.mocked(h.client.sessionUser).mockResolvedValueOnce({ id: 'other-anon', is_anonymous: true });
    await expect(redeemPendingClaim(h)).resolves.toBe('deferred');
    await expect(redeemPendingClaim({ ...h, isSignInActive: () => true })).resolves.toBe('deferred');
    expect(h.client.redeemMergeClaim).not.toHaveBeenCalled();
    expect(h.stored.claims).toEqual([claim]);
  });

  it('waits, and reports, when the session cannot be read', async () => {
    const h = harness();
    const failure = new Error('storage');
    h.stored.claims = [claim];
    jest.mocked(h.client.sessionUser).mockRejectedValueOnce(failure);
    await expect(redeemPendingClaim(h)).resolves.toBe('deferred');
    expect(h.report).toHaveBeenCalledWith(failure, 'sessionUser');
  });

  it('reports an unreadable store and does nothing', async () => {
    const h = harness();
    const failure = new Error('storage');
    jest.mocked(h.claims.load).mockRejectedValueOnce(failure);
    await expect(redeemPendingClaim(h)).resolves.toBe('none');
    expect(h.report).toHaveBeenCalledWith(failure, 'loadClaim');
  });
});

describe('a deferred claim across a sign-out (BOI-33)', () => {
  it('stays with the account it was minted for, not the next one signed in', async () => {
    const h = harness();
    // Sign-in switches to the existing account; the redeem fails transiently.
    jest.mocked(h.client.linkIdentity).mockResolvedValueOnce({ data: null, error: alreadyLinked });
    jest.mocked(h.client.redeemMergeClaim).mockRejectedValueOnce({ message: 'fetch failed' });
    await expect(linkOrSwitch(h, apple)).resolves.toEqual({ kind: 'switched', merge: 'deferred' });

    // Sign-out from the existing account: the claim already names it, so it is left as is.
    await settlePendingClaimBeforeSignOut(h);
    expect(h.stored.claims[0]?.targetUid).toBe('existing-uid');

    // A fresh anonymous session links a new identity, so the device is on another permanent account.
    jest.mocked(h.client.sessionUser).mockResolvedValueOnce({ id: 'new-permanent', is_anonymous: false });
    await expect(redeemPendingClaim(h)).resolves.toBe('deferred');
    expect(h.client.redeemMergeClaim).toHaveBeenCalledTimes(1);

    // Signing back in to the claim's own account redeems it there.
    jest.mocked(h.client.sessionUser).mockResolvedValueOnce(PERMANENT);
    await expect(redeemPendingClaim(h)).resolves.toBe('merged');
    expect(h.client.redeemMergeClaim).toHaveBeenLastCalledWith('claim-token', 'existing-uid');
  });
});

describe('a claim still waiting when another sign-in starts (BOI-33)', () => {
  const waiting: PendingMergeClaim = {
    token: 'older-token',
    sourceUid: 'first-anon',
    mintedAt: NOW - 1000,
    targetUid: PERMANENT.id,
  };

  it('is kept beside the new claim, and both are redeemed when the switch lands in its account', async () => {
    const h = harness();
    h.stored.claims = [waiting];
    jest.mocked(h.client.linkIdentity).mockResolvedValueOnce({ data: null, error: alreadyLinked });
    await expect(linkOrSwitch(h, apple)).resolves.toEqual({ kind: 'switched', merge: 'merged' });
    expect(h.claims.save).toHaveBeenNthCalledWith(1, [
      waiting,
      { token: 'claim-token', sourceUid: 'anon-uid', mintedAt: NOW },
    ]);
    expect(h.client.redeemMergeClaim).toHaveBeenNthCalledWith(1, 'claim-token', 'existing-uid');
    expect(h.client.redeemMergeClaim).toHaveBeenNthCalledWith(2, 'older-token', 'existing-uid');
    expect(h.onMerged).toHaveBeenCalledTimes(2);
    expect(h.stored.claims).toEqual([]);
  });

  it('stays stored when the switch lands in a different account', async () => {
    const h = harness();
    const elsewhere = { ...waiting, targetUid: 'someone-else' };
    h.stored.claims = [elsewhere];
    jest.mocked(h.client.linkIdentity).mockResolvedValueOnce({ data: null, error: alreadyLinked });
    await expect(linkOrSwitch(h, apple)).resolves.toEqual({ kind: 'switched', merge: 'merged' });
    expect(h.client.redeemMergeClaim).toHaveBeenCalledTimes(1);
    expect(h.stored.claims).toEqual([elsewhere]);
  });

  it('is redeemed by a switch that mints no claim of its own', async () => {
    const h = harness();
    h.stored.claims = [waiting];
    jest.mocked(h.client.linkIdentity).mockResolvedValueOnce({ data: null, error: alreadyLinked });
    jest.mocked(h.client.hasAnonymousData).mockResolvedValueOnce(false);
    jest.mocked(h.client.createMergeClaim).mockRejectedValueOnce(new Error('rpc down'));
    await expect(linkOrSwitch(h, apple)).resolves.toEqual({ kind: 'switched', merge: 'merged' });
    expect(h.client.redeemMergeClaim).toHaveBeenCalledWith('older-token', 'existing-uid');
  });

  it('refuses the sign-in, rather than overwrite it, when the stored list cannot be read', async () => {
    const h = harness();
    const failure = new Error('storage');
    h.stored.claims = [waiting];
    jest.mocked(h.client.linkIdentity).mockResolvedValueOnce({ data: null, error: alreadyLinked });
    jest.mocked(h.claims.load).mockRejectedValueOnce(failure);
    await expect(linkOrSwitch(h, apple)).rejects.toBeInstanceOf(AnonymousHistoryAtRiskError);
    expect(h.report).toHaveBeenCalledWith(failure, 'saveClaim');
    expect(h.claims.save).not.toHaveBeenCalled();
    expect(h.client.signInWithIdToken).not.toHaveBeenCalled();
  });

  it('still redeems the new claim when the list cannot be read after the switch', async () => {
    const h = harness();
    const failure = new Error('storage');
    jest.mocked(h.client.linkIdentity).mockResolvedValueOnce({ data: null, error: alreadyLinked });
    jest.mocked(h.claims.load)
      .mockResolvedValueOnce([]) // mint
      .mockResolvedValueOnce([{ token: 'claim-token', sourceUid: 'anon-uid', mintedAt: NOW }]) // attribute
      .mockRejectedValueOnce(failure); // the older claims
    await expect(linkOrSwitch(h, apple)).resolves.toEqual({ kind: 'switched', merge: 'merged' });
    expect(h.report).toHaveBeenCalledWith(failure, 'loadClaim');
    expect(h.client.redeemMergeClaim).toHaveBeenCalledWith('claim-token', 'existing-uid');
  });

  it('survives a failed redeem, a sign-out and a fresh anonymous session, then merges both histories', async () => {
    const h = harness();
    // First anonymous account signs in to the existing account; the redeem fails transiently.
    jest.mocked(h.client.sessionUser).mockResolvedValueOnce({ id: 'first-anon', is_anonymous: true });
    jest.mocked(h.client.createMergeClaim).mockResolvedValueOnce('first-token');
    jest.mocked(h.client.linkIdentity).mockResolvedValueOnce({ data: null, error: alreadyLinked });
    jest.mocked(h.client.redeemMergeClaim).mockRejectedValueOnce({ message: 'fetch failed' });
    await expect(linkOrSwitch(h, apple)).resolves.toEqual({ kind: 'switched', merge: 'deferred' });

    // Sign-out keeps the claim, which already names its account.
    await settlePendingClaimBeforeSignOut(h);
    expect(h.stored.claims.map((c) => c.token)).toEqual(['first-token']);

    // A fresh anonymous session signs in to the same account again.
    jest.mocked(h.client.linkIdentity).mockResolvedValueOnce({ data: null, error: alreadyLinked });
    await expect(linkOrSwitch(h, apple)).resolves.toEqual({ kind: 'switched', merge: 'merged' });
    expect(h.client.redeemMergeClaim).toHaveBeenCalledWith('claim-token', 'existing-uid');
    expect(h.client.redeemMergeClaim).toHaveBeenLastCalledWith('first-token', 'existing-uid');
    expect(h.stored.claims).toEqual([]);
  });

  it('is each settled at launch on its own terms', async () => {
    const h = harness();
    const unattributed: PendingMergeClaim = { token: 'loose-token', sourceUid: 'anon-uid', mintedAt: NOW - 1000 };
    const elsewhere = { ...waiting, token: 'other-token', targetUid: 'someone-else' };
    h.stored.claims = [unattributed, elsewhere, waiting];
    jest.mocked(h.client.sessionUser).mockResolvedValueOnce(PERMANENT);
    await expect(redeemPendingClaim(h)).resolves.toBe('merged');
    expect(jest.mocked(h.client.redeemMergeClaim).mock.calls).toEqual([['older-token', 'existing-uid']]);
    // Removing one claim rewrites the list without the others.
    expect(h.stored.claims).toEqual([unattributed, elsewhere]);
  });

  it('is never redeemed by a later sign-in when it names no account', async () => {
    const h = harness();
    // Its switch's account was never recorded; this sign-in may be someone else's account.
    const loose: PendingMergeClaim = { token: 'loose-token', sourceUid: 'first-anon', mintedAt: NOW - 1000 };
    h.stored.claims = [loose];
    jest.mocked(h.client.linkIdentity).mockResolvedValueOnce({ data: null, error: alreadyLinked });
    await expect(linkOrSwitch(h, apple)).resolves.toEqual({ kind: 'switched', merge: 'merged' });
    expect(jest.mocked(h.client.redeemMergeClaim).mock.calls).toEqual([['claim-token', 'existing-uid']]);
    expect(h.stored.claims).toEqual([loose]);
  });
});

describe('settlePendingClaimBeforeSignOut (BOI-33)', () => {
  const claim: PendingMergeClaim = { token: 'claim-token', sourceUid: 'anon-uid', mintedAt: NOW - 1000 };

  it('does nothing without a claim, or with one that already names its account', async () => {
    const h = harness();
    await settlePendingClaimBeforeSignOut(h);
    const attributed = { ...claim, targetUid: PERMANENT.id };
    h.stored.claims = [attributed];
    await settlePendingClaimBeforeSignOut(h);
    expect(h.stored.claims).toEqual([attributed]);
    expect(h.claims.save).not.toHaveBeenCalled();
    expect(h.claims.clear).not.toHaveBeenCalled();
  });

  it('attributes an unattributed claim to the permanent account being left', async () => {
    const h = harness();
    h.stored.claims = [claim];
    jest.mocked(h.client.sessionUser).mockResolvedValueOnce(PERMANENT);
    await settlePendingClaimBeforeSignOut(h);
    expect(h.stored.claims).toEqual([{ ...claim, targetUid: 'existing-uid' }]);
  });

  it('names the unattributed claims and keeps the ones that already name their account', async () => {
    const h = harness();
    const kept: PendingMergeClaim = { token: 'kept-token', sourceUid: 'first-anon', mintedAt: NOW - 1000, targetUid: 'a' };
    h.stored.claims = [claim, kept];
    jest.mocked(h.client.sessionUser).mockResolvedValueOnce(PERMANENT);
    await settlePendingClaimBeforeSignOut(h);
    expect(h.stored.claims).toEqual([{ ...claim, targetUid: 'existing-uid' }, kept]);
  });

  it('refuses, keeping every claim, when the attributed list cannot be written', async () => {
    const h = harness();
    const failure = new Error('disk');
    h.stored.claims = [claim];
    jest.mocked(h.client.sessionUser).mockResolvedValueOnce(PERMANENT);
    jest.mocked(h.claims.save).mockRejectedValueOnce(failure);
    await expect(settlePendingClaimBeforeSignOut(h)).rejects.toBeInstanceOf(ClaimSettlementError);
    expect(h.report).toHaveBeenCalledWith(failure, 'saveClaim');
    expect(h.stored.claims).toEqual([claim]);
    expect(h.claims.clear).not.toHaveBeenCalled();
  });

  it('refuses, keeping every claim, when the session cannot be read', async () => {
    const h = harness();
    const failure = new Error('storage');
    h.stored.claims = [claim];
    jest.mocked(h.client.sessionUser).mockRejectedValueOnce(failure);
    await expect(settlePendingClaimBeforeSignOut(h)).rejects.toMatchObject({
      code: 'claim_settlement_failed',
      cause: failure,
    });
    expect(h.report).toHaveBeenCalledWith(failure, 'sessionUser');
    expect(h.stored.claims).toEqual([claim]);
  });

  it('refuses, keeping every claim, when there is no session to name the account being left', async () => {
    // An absent session proves nothing about whose claim this is, so dropping it could lose history.
    const h = harness();
    h.stored.claims = [claim];
    jest.mocked(h.client.sessionUser).mockResolvedValueOnce(null);
    await expect(settlePendingClaimBeforeSignOut(h)).rejects.toMatchObject({ code: 'claim_settlement_failed' });
    expect(h.report).toHaveBeenCalledWith(expect.any(Error), 'sessionUser');
    expect(h.stored.claims).toEqual([claim]);
    expect(h.claims.save).not.toHaveBeenCalled();
    expect(h.claims.clear).not.toHaveBeenCalled();
  });

  it('drops an unattributed claim when the session is anonymous or its own source', async () => {
    // The last: the switch failed, then a new identity linked that anonymous account in place.
    const linkedSource = { id: 'anon-uid', is_anonymous: false };
    for (const session of [ANON, linkedSource]) {
      const h = harness();
      h.stored.claims = [claim];
      jest.mocked(h.client.sessionUser).mockResolvedValueOnce(session);
      await settlePendingClaimBeforeSignOut(h);
      expect(h.stored.claims).toEqual([]);
    }
  });

  it('refuses, keeping every claim, when the store cannot be read', async () => {
    const h = harness();
    const failure = new Error('storage');
    h.stored.claims = [claim];
    jest.mocked(h.claims.load).mockRejectedValueOnce(failure);
    await expect(settlePendingClaimBeforeSignOut(h)).rejects.toBeInstanceOf(ClaimSettlementError);
    expect(h.report).toHaveBeenCalledWith(failure, 'loadClaim');
    expect(h.stored.claims).toEqual([claim]);
    expect(h.claims.clear).not.toHaveBeenCalled();
  });
});

describe('claim store writes are serialized (BOI-33)', () => {
  const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

  it('never lets a launch removal still in flight clear the claim a new sign-in stores meanwhile', async () => {
    const h = harness();
    const old: PendingMergeClaim = { token: 'old-token', sourceUid: 'first-anon', mintedAt: NOW - 1000, targetUid: PERMANENT.id };
    h.stored.claims = [old];
    let releaseRead: () => void = () => undefined;
    jest.mocked(h.claims.load)
      .mockImplementationOnce(async () => h.stored.claims) // launch: the claims to settle
      .mockImplementationOnce(async () => {
        // launch: the removal's read, which a slow disk holds after taking its snapshot
        const snapshot = h.stored.claims;
        await new Promise<void>((resolve) => (releaseRead = resolve));
        return snapshot;
      });
    jest.mocked(h.client.sessionUser).mockResolvedValueOnce(PERMANENT);
    const launch = redeemPendingClaim(h);
    await flush();

    // A sign-in starts meanwhile: it mints and stores its claim, then its switch fails.
    const switchFailure = { message: 'offline' };
    jest.mocked(h.client.linkIdentity).mockResolvedValueOnce({ data: null, error: alreadyLinked });
    jest.mocked(h.client.signInWithIdToken).mockResolvedValueOnce({ data: null, error: switchFailure });
    const signIn = linkOrSwitch(h, apple);
    await flush();
    releaseRead();

    await expect(launch).resolves.toBe('merged');
    await expect(signIn).rejects.toBe(switchFailure);
    expect(h.stored.claims).toEqual([{ token: 'claim-token', sourceUid: 'anon-uid', mintedAt: NOW }]);
  });

  it('settles a sign-out in one turn of the store', async () => {
    const h = harness();
    const loose: PendingMergeClaim = { token: 'loose-token', sourceUid: 'first-anon', mintedAt: NOW - 1000 };
    h.stored.claims = [loose];
    jest.mocked(h.client.sessionUser).mockResolvedValueOnce(PERMANENT);
    const order: string[] = [];
    const settling = settlePendingClaimBeforeSignOut(h).then(() => order.push('settled'));
    const queued = h.claims.exclusive(async () => {
      order.push('next');
      return h.stored.claims;
    });
    await settling;
    await expect(queued).resolves.toEqual([{ ...loose, targetUid: PERMANENT.id }]);
    expect(order).toEqual(['settled', 'next']);
  });
});

describe('parsePendingClaims', () => {
  it('reads the stored claims, with the account each belongs to', () => {
    const raw = JSON.stringify([
      { token: 't', sourceUid: 'u', mintedAt: 5 },
      { token: 't2', sourceUid: 'u2', mintedAt: 6, targetUid: 'p' },
    ]);
    expect(parsePendingClaims(raw)).toEqual([
      { token: 't', sourceUid: 'u', mintedAt: 5 },
      { token: 't2', sourceUid: 'u2', mintedAt: 6, targetUid: 'p' },
    ]);
  });

  it('skips entries that are not claims', () => {
    const raw = JSON.stringify([
      null,
      { token: 't' },
      { token: 't', sourceUid: 'u', mintedAt: '5' },
      { token: 't', sourceUid: 'u', mintedAt: 5, targetUid: 7 },
      { token: 'ok', sourceUid: 'u', mintedAt: 5 },
    ]);
    expect(parsePendingClaims(raw)).toEqual([{ token: 'ok', sourceUid: 'u', mintedAt: 5 }]);
  });

  it.each([null, '', 'not json', 'null', '{"token":"t","sourceUid":"u","mintedAt":5}'])(
    'treats %p as no claims',
    (raw) => {
      expect(parsePendingClaims(raw)).toEqual([]);
    },
  );
});

describe('combineOutcomes', () => {
  it('prefers a merge, then a kept claim, then a drop', () => {
    expect(combineOutcomes([])).toBe('none');
    expect(combineOutcomes(['dropped', 'none'])).toBe('dropped');
    expect(combineOutcomes(['dropped', 'deferred'])).toBe('deferred');
    expect(combineOutcomes(['deferred', 'merged', 'dropped'])).toBe('merged');
  });
});
