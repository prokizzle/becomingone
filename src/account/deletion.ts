/**
 * "Delete my data" for an anonymous-only app (SAT-139, Shanks; BecomingOne follows with BOI-42).
 * Pure: every step is injected (supabase/deletionClient.ts wires them).
 *
 * The app keeps practice data on the phone and the account is anonymous, so there is no Apple
 * revoke and no merge claim. The order:
 * 1. Re-read the session with the server. No session (offline), or a different account than the
 *    person confirmed, stops here with nothing deleted anywhere.
 * 2. `delete_account()`, pinned to the confirmed uid. If it fails, the phone is left as it was, so a
 *    retry finds everything where it was.
 * 3. Clear the app's data from the phone, sign out locally and start a fresh anonymous account: the
 *    app is back to a first launch. These run after the server data is gone, so a failure is
 *    reported, never thrown, and the result says what is left.
 *    A new anonymous account starts only once the deleted account's session is gone from the phone:
 *    if the local sign-out fails, the stored session is cleared directly, and if that fails too no
 *    new session is started on top of it ('stale'), so the dead one is never reported as fresh.
 */

/** Why nothing was deleted. Each has its own copy (deletionCopy.ts). */
export type DeletionBlockedReason = 'no-session' | 'account-changed';

export class DeletionBlockedError extends Error {
  constructor(readonly reason: DeletionBlockedReason) {
    super(`Deletion blocked: ${reason}`);
    this.name = 'DeletionBlockedError';
  }
}

export interface DeletionDeps {
  /** The live session's user, re-checked with the server; null without one. */
  currentUser: () => Promise<{ uid: string } | null>;
  deleteAccount: () => Promise<void>;
  clearDeviceData: () => Promise<void>;
  signOutLocal: () => Promise<void>;
  /** Removes the stored session directly; the fallback when signOutLocal fails. */
  clearLocalSession: () => Promise<void>;
  startAnonymousSession: () => Promise<unknown>;
  /** Sentry, with no user data: an event name and its error. */
  report: (event: string, error: unknown) => void;
}

export interface DeletionResult {
  /** False when some of this app's data could not be removed from the phone. */
  deviceCleared: boolean;
  /**
   * 'signed-out': no fresh anonymous session yet (offline); the app starts one when it can.
   * 'stale': the deleted account's session could not be removed from the phone, so none was started;
   * reopening the app finds it refused and starts fresh.
   */
  session: 'anonymous' | 'signed-out' | 'stale';
}

/** Runs a step that follows the server delete: a failure is reported and the flow goes on. */
async function afterDelete(deps: DeletionDeps, event: string, step: () => Promise<unknown>): Promise<boolean> {
  try {
    await step();
    return true;
  } catch (err) {
    deps.report(event, err);
    return false;
  }
}

export async function deleteAnonymousAccount(deps: DeletionDeps, confirmedUid: string): Promise<DeletionResult> {
  const user = await deps.currentUser();
  if (!user) throw new DeletionBlockedError('no-session');
  if (user.uid !== confirmedUid) throw new DeletionBlockedError('account-changed');
  await deps.deleteAccount();
  const deviceCleared = await afterDelete(deps, 'clear_device_data_failed', deps.clearDeviceData);
  const signedOut =
    (await afterDelete(deps, 'sign_out_after_delete_failed', deps.signOutLocal)) ||
    (await afterDelete(deps, 'clear_local_session_failed', deps.clearLocalSession));
  if (!signedOut) return { deviceCleared, session: 'stale' };
  const anonymous = await afterDelete(deps, 'anonymous_after_delete_failed', deps.startAnonymousSession);
  return { deviceCleared, session: anonymous ? 'anonymous' : 'signed-out' };
}
