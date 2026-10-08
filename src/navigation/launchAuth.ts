import { ensureAnonymousAuth } from '../firebase/auth';
import { ensureShanksSessionBound } from '../supabase/auth';

/**
 * The launch auth chain, mounted once by useSessionLifecycle. Anonymous sign-in first; then, in the
 * Shanks catalog only, ensure-bound on launch (GOO-1009): an anonymous session no bind has settled
 * gets bound to app=shanks. Runs here rather than in an auth listener on purpose.
 *
 * Never rejects. A failed sign-in surfaces as a signed-out state: reads that need a uid fail and
 * their callers handle it. ensureShanksSessionBound never throws by contract, and is not reached
 * when the sign-in failed.
 */
export async function startLaunchAuth(): Promise<void> {
  try {
    await ensureAnonymousAuth();
    await ensureShanksSessionBound();
  } catch {
    // See above: signed-out state, handled by each uid-dependent read.
  }
}
