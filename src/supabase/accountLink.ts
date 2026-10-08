/**
 * Attaching an Apple or Google identity to the anonymous account, keeping its history when that
 * identity already owns another account (BOI-21, BOI-33).
 *
 * - The identity is new: `linkIdentity` attaches it to the anonymous user, so everything the user
 *   wrote stays where it is.
 * - The identity already owns an account (`identity_already_exists`): GoodParts' merge-claim
 *   pattern (apps/goodparts/src/supabase/auth.ts, GOO-750). While the session is still anonymous,
 *   `create_merge_claim()` mints a single-use token proving this device held that account, and the
 *   token is stored BEFORE the switch: afterwards the anonymous account cannot be proven. Then
 *   `signInWithIdToken` switches accounts and `claim_anonymous_data(p_token)`, sent with the new
 *   account's uid as the expected caller, moves the reflections and sessions (both catalogs) into
 *   it and deletes the anonymous account. No backend change: those functions admit every app.
 *
 * A claim that cannot be redeemed straight away stays stored and is retried at launch
 * (redeemPendingClaim), and by any later sign-in that lands in its account. Claims are stored as a
 * list keyed by token: a new sign-in adds its claim beside one still waiting for its own account,
 * never over it. With history at stake, a claim that cannot be minted or stored refuses the
 * sign-in rather than drop the history; with none, claim housekeeping never blocks it. A claim is
 * only ever redeemed into the account its record names (`targetUid`), and a sign-out that cannot
 * durably record that account for a claim refuses rather than sign out (BOI-33).
 *
 * Every read-modify-write of the stored list runs inside `claims.exclusive`, one at a time, so a
 * launch redemption still in flight can never write back a list older than a sign-in's new claim.
 *
 * Every session a sign-in mints goes through the catalog's one bind hook (catalogBind.ts).
 * Pure: the Supabase calls, the claim store and the reporter are injected.
 */

import type { SignInBinder } from './catalogBind';
import { isIdentityAlreadyLinkedElsewhere } from './identityConflict';
import type { BindableSession, BindEvidence } from './sessionBind';

/** The server's merge_claim_ttl() (24 hours since 20260924000001). An older claim is unredeemable. */
export const MERGE_CLAIM_TTL_MS = 24 * 60 * 60 * 1000;

/** Server answers that mean this claim can never be redeemed, so retrying it is pointless. */
const TERMINAL_CLAIM_ERRORS = ['claim_not_found', 'cannot_claim_self', 'not_anonymous'];

export interface PendingMergeClaim {
  token: string;
  /** The anonymous account the claim was minted for. */
  sourceUid: string;
  mintedAt: number;
  /**
   * The permanent account the switch landed in, recorded once it has. A claim is only ever redeemed
   * into this account: after a sign-out the device may be on a different person's account, and the
   * history must not move there. Absent only between the switch and that save; a claim without it
   * is never redeemed, only named by the next sign-out (settlePendingClaimBeforeSignOut).
   */
  targetUid?: string;
}

export interface IdTokenCredentials {
  provider: 'apple' | 'google';
  token: string;
  nonce?: string;
}

export interface SessionUser {
  id: string;
  is_anonymous?: boolean;
}

export interface AccountLinkClient {
  linkIdentity(
    credentials: IdTokenCredentials,
  ): Promise<{ data: { session?: BindableSession | null } | null; error: unknown }>;
  signInWithIdToken(
    credentials: IdTokenCredentials,
  ): Promise<{ data: { user: { id: string } | null; session: BindableSession | null } | null; error: unknown }>;
  /** The live session's user, or null. May throw. */
  sessionUser(): Promise<SessionUser | null>;
  /** `create_merge_claim()`. Throws on failure. */
  createMergeClaim(): Promise<string>;
  /** `claim_anonymous_data(p_token)`, sent with `expectedUid` as the expected caller. Throws on failure. */
  redeemMergeClaim(token: string, expectedUid: string): Promise<void>;
  /** Whether the live anonymous account has any reflection or session. May throw. */
  hasAnonymousData(): Promise<boolean>;
}

/** Every claim waiting on this device, oldest first. */
export interface ClaimStore {
  load(): Promise<PendingMergeClaim[]>;
  /** Replaces the whole list. */
  save(claims: readonly PendingMergeClaim[]): Promise<void>;
  clear(): Promise<void>;
  /**
   * Runs `work` alone: every read-modify-write of the list goes through here, one at a time, so
   * none writes back a list another changed meanwhile. `work` must not call `exclusive` itself.
   */
  exclusive<T>(work: () => Promise<T>): Promise<T>;
}

export type LinkStage =
  | 'sessionUser'
  | 'createMergeClaim'
  | 'saveClaim'
  | 'loadClaim'
  | 'clearClaim'
  | 'redeemMergeClaim';

export interface AccountLinkDeps {
  client: AccountLinkClient;
  claims: ClaimStore;
  bind: SignInBinder;
  report: (error: unknown, stage: LinkStage) => void;
  now: () => number;
  isSignInActive: () => boolean;
  /** Told when history has moved into the live account, so lists seeded before it can re-read. */
  onMerged: () => void;
}

/** merged: history moved. deferred: kept for a retry. dropped: unredeemable. none: no claim. */
export type MergeOutcome = 'merged' | 'deferred' | 'dropped' | 'none';

const OUTCOME_RANK: readonly MergeOutcome[] = ['none', 'dropped', 'deferred', 'merged'];

/** Several claims' outcomes as one: any merge wins, then a claim kept for later, then a drop. */
export function combineOutcomes(outcomes: readonly MergeOutcome[]): MergeOutcome {
  return outcomes.reduce<MergeOutcome>(
    (best, next) => (OUTCOME_RANK.indexOf(next) > OUTCOME_RANK.indexOf(best) ? next : best),
    'none',
  );
}

export type LinkResult = { kind: 'linked' } | { kind: 'switched'; merge: MergeOutcome };

/** Thrown instead of switching accounts when that would strand the anonymous account's history. */
export class AnonymousHistoryAtRiskError extends Error {
  readonly code = 'anonymous_history_at_risk';
  constructor() {
    super('Signing in now would leave this device’s history behind');
    this.name = 'AnonymousHistoryAtRiskError';
  }
}

/** Thrown instead of signing out when a waiting claim cannot be durably settled first. */
export class ClaimSettlementError extends Error {
  readonly code = 'claim_settlement_failed';
  constructor(readonly cause: unknown) {
    super('A merge claim could not be settled before signing out');
    this.name = 'ClaimSettlementError';
  }
}

function parseClaim(value: unknown): PendingMergeClaim | null {
  if (typeof value !== 'object' || value === null) return null;
  const { token, sourceUid, mintedAt, targetUid } = value as Record<string, unknown>;
  if (typeof token !== 'string' || typeof sourceUid !== 'string' || typeof mintedAt !== 'number') return null;
  if (targetUid !== undefined && typeof targetUid !== 'string') return null;
  return { token, sourceUid, mintedAt, ...(targetUid === undefined ? {} : { targetUid }) };
}

/** Reads the stored claims, skipping anything that is not one. */
export function parsePendingClaims(raw: string | null): PendingMergeClaim[] {
  if (!raw) return [];
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(value)) return [];
  return value.map(parseClaim).filter((claim): claim is PendingMergeClaim => claim !== null);
}

/** Links `evidence`'s identity to the anonymous account, or switches to the account that owns it. */
export async function linkOrSwitch(deps: AccountLinkDeps, evidence: BindEvidence): Promise<LinkResult> {
  const credentials: IdTokenCredentials = {
    provider: evidence.provider,
    token: evidence.idToken,
    // Apple tokens carry a nonce claim, which Supabase checks against this raw value. Google's do not.
    ...(evidence.nonce ? { nonce: evidence.nonce } : {}),
  };

  // auth-js returns a server error rather than throwing it.
  const linked = await deps.client.linkIdentity(credentials);
  if (!linked.error) {
    await deps.bind(linked.data?.session, evidence, 'linkIdentity');
    return { kind: 'linked' };
  }
  if (!isIdentityAlreadyLinkedElsewhere(linked.error)) throw linked.error;

  const claim = await prepareClaim(deps);

  const switched = await deps.client.signInWithIdToken(credentials);
  // A stored claim is left for the launch retry: if the switch never happened, the live session is
  // still its source and the retry drops it; if it did, the retry redeems it.
  if (switched.error) throw switched.error;
  const user = switched.data?.user;
  if (!user) throw new Error('signInWithIdToken returned no user');
  await deps.bind(switched.data?.session, evidence, 'signInWithIdToken');

  const fresh = claim ? [await attributeClaim(deps, claim, user.id)] : [];
  // Also any older claim waiting for this account: one whose redeem failed before a sign-out, now
  // that the user is back in the account it belongs to.
  const waiting = (await loadClaimsOrReport(deps)).filter((stored) => stored.token !== claim?.token);
  const live: SessionUser = { id: user.id, is_anonymous: false };
  return { kind: 'switched', merge: await settleClaims(deps, [...fresh, ...waiting], live) };
}

async function loadClaimsOrReport(deps: AccountLinkDeps): Promise<PendingMergeClaim[]> {
  try {
    return await deps.claims.load();
  } catch (err) {
    deps.report(err, 'loadClaim');
    return [];
  }
}

async function writeClaims(deps: AccountLinkDeps, claims: readonly PendingMergeClaim[]): Promise<void> {
  if (claims.length === 0) await deps.claims.clear();
  else await deps.claims.save(claims);
}

/** Adds `claim` to the stored list, replacing the entry with its token. Throws on failure. */
function putClaim(deps: AccountLinkDeps, claim: PendingMergeClaim): Promise<void> {
  return deps.claims.exclusive(async () => {
    const others = (await deps.claims.load()).filter((stored) => stored.token !== claim.token);
    await deps.claims.save([...others, claim]);
  });
}

/**
 * Records the account a claim belongs to. A failed save is reported, not thrown: the redeem below
 * still runs now, and a claim it leaves unattributed is settled at sign-out
 * (settlePendingClaimBeforeSignOut) before the device can reach another account.
 */
async function attributeClaim(
  deps: AccountLinkDeps,
  claim: PendingMergeClaim,
  targetUid: string,
): Promise<PendingMergeClaim> {
  const attributed: PendingMergeClaim = { ...claim, targetUid };
  try {
    await putClaim(deps, attributed);
  } catch (err) {
    deps.report(err, 'saveClaim');
  }
  return attributed;
}

/**
 * Mints and durably stores a claim for an anonymous session; null when there is none to mint. The
 * claim is added beside any already stored: one may be waiting for an account the user left.
 */
async function prepareClaim(deps: AccountLinkDeps): Promise<PendingMergeClaim | null> {
  // Unknown counts as at stake: refusing a sign-in is recoverable, losing a journal is not.
  const isCarrying = () => deps.client.hasAnonymousData().catch(() => true);
  let source: SessionUser | null;
  try {
    source = await deps.client.sessionUser();
  } catch (err) {
    deps.report(err, 'sessionUser');
    // An unreadable session may be an anonymous one with history: switch only once it holds none.
    if (await isCarrying()) throw new AnonymousHistoryAtRiskError();
    return null;
  }
  // Only an anonymous session can mint a claim, and only an anonymous account has history to carry.
  if (!source?.is_anonymous) return null;

  const carrying = await isCarrying();
  const claimFailed = (err: unknown, stage: LinkStage): null => {
    deps.report(err, stage);
    if (carrying) throw new AnonymousHistoryAtRiskError();
    return null;
  };

  let token: string;
  try {
    token = await deps.client.createMergeClaim();
  } catch (err) {
    return claimFailed(err, 'createMergeClaim');
  }
  const claim: PendingMergeClaim = { token, sourceUid: source.id, mintedAt: deps.now() };
  try {
    await putClaim(deps, claim);
  } catch (err) {
    return claimFailed(err, 'saveClaim');
  }
  return claim;
}

function isTerminalClaimError(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;
  const message = (error as { message?: unknown }).message;
  return typeof message === 'string' && TERMINAL_CLAIM_ERRORS.some((code) => message.startsWith(code));
}

async function removeClaim(deps: AccountLinkDeps, token: string): Promise<void> {
  try {
    await deps.claims.exclusive(async () =>
      writeClaims(deps, (await deps.claims.load()).filter((stored) => stored.token !== token)),
    );
  } catch (err) {
    // A claim left behind is retried at launch and then dropped as claim_not_found.
    deps.report(err, 'clearClaim');
  }
}

async function redeem(deps: AccountLinkDeps, claim: PendingMergeClaim, uid: string): Promise<MergeOutcome> {
  try {
    await deps.client.redeemMergeClaim(claim.token, uid);
  } catch (err) {
    deps.report(err, 'redeemMergeClaim');
    if (!isTerminalClaimError(err)) return 'deferred';
    await removeClaim(deps, claim.token);
    return 'dropped';
  }
  await removeClaim(deps, claim.token);
  deps.onMerged();
  return 'merged';
}

/** Redeems, keeps or drops one claim for the live session. */
async function settleClaim(deps: AccountLinkDeps, claim: PendingMergeClaim, live: SessionUser): Promise<MergeOutcome> {
  // Expired, or the device is still the claim's own source (its switch never happened).
  if (deps.now() - claim.mintedAt > MERGE_CLAIM_TTL_MS || live.id === claim.sourceUid) {
    await removeClaim(deps, claim.token);
    return 'dropped';
  }
  if (live.is_anonymous) return 'deferred';
  // Only into the account the switch landed in. Any other permanent account (reached through a
  // sign-out and another sign-in) is someone the anonymous history was never meant for; the claim
  // waits for its own account to come back, and the TTL drops it otherwise. A claim that names no
  // account is never redeemed: the live account cannot be proven to be its switch's. The next
  // sign-out names it (settlePendingClaimBeforeSignOut), or refuses to sign out.
  if (claim.targetUid === undefined || claim.targetUid !== live.id) return 'deferred';
  return redeem(deps, claim, live.id);
}

async function settleClaims(
  deps: AccountLinkDeps,
  claims: readonly PendingMergeClaim[],
  live: SessionUser,
): Promise<MergeOutcome> {
  const outcomes: MergeOutcome[] = [];
  // One at a time: each settle rewrites the stored list.
  for (const claim of claims) outcomes.push(await settleClaim(deps, claim, live));
  return combineOutcomes(outcomes);
}

/**
 * At launch: redeems the claims a sign-in stored but could not redeem. Never throws. Waits (leaving
 * a claim) while a sign-in runs or the device is not on the claim's permanent account; drops a
 * claim that has expired or whose switch never happened.
 */
export async function redeemPendingClaim(deps: AccountLinkDeps): Promise<MergeOutcome> {
  let claims: PendingMergeClaim[];
  try {
    claims = await deps.claims.load();
  } catch (err) {
    deps.report(err, 'loadClaim');
    return 'none';
  }
  if (claims.length === 0) return 'none';
  if (deps.isSignInActive()) return 'deferred';

  let live: SessionUser | null;
  try {
    live = await deps.client.sessionUser();
  } catch (err) {
    deps.report(err, 'sessionUser');
    return 'deferred';
  }
  if (!live) return 'deferred';
  return settleClaims(deps, claims, live);
}

/**
 * Before a sign-out: a claim that never got its target recorded (the save after the switch failed,
 * or the app stopped in between) belongs to the account being left, because a permanent account
 * cannot change without a sign-out. Record that now. An unattributed claim whose source is the
 * account being left (its switch failed, then a new identity linked that anonymous account in
 * place), or left from an anonymous session, can never be redeemed and is dropped. A claim that
 * already names its account is kept.
 *
 * Rejects with ClaimSettlementError, changing nothing, when the claims or the session cannot be
 * read, there is no session at all while an unnamed claim waits, or the settled list cannot be
 * written: the caller must not sign out then, or an unnamed claim could be lost or follow the device
 * to the next account.
 */
export function settlePendingClaimBeforeSignOut(deps: AccountLinkDeps): Promise<void> {
  return deps.claims.exclusive(async () => {
    const claims = await settlementStep(deps, 'loadClaim', () => deps.claims.load());
    if (claims.every((claim) => claim.targetUid !== undefined)) return;

    const live = await settlementStep(deps, 'sessionUser', () => requireSession(deps.client.sessionUser()));
    const leaving = live.is_anonymous ? null : live.id;
    const attributed = claims.flatMap((claim): PendingMergeClaim[] => {
      if (claim.targetUid !== undefined) return [claim];
      if (leaving === null || leaving === claim.sourceUid) return [];
      return [{ ...claim, targetUid: leaving }];
    });
    await settlementStep(deps, 'saveClaim', () => writeClaims(deps, attributed));
  });
}

/** An absent session cannot show whose claim an unnamed one is, so settlement refuses rather than drop it. */
async function requireSession(read: Promise<SessionUser | null>): Promise<SessionUser> {
  const live = await read;
  if (!live) throw new Error('No session to name the account being left');
  return live;
}

async function settlementStep<T>(deps: AccountLinkDeps, stage: LinkStage, step: () => Promise<T>): Promise<T> {
  try {
    return await step();
  } catch (err) {
    deps.report(err, stage);
    throw new ClaimSettlementError(err);
  }
}
