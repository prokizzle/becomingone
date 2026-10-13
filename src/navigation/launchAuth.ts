import { ensureAnonymousAuth } from '../firebase/auth';
import { ensureAppSessionBound } from '../supabase/auth';

/**
 * The launch auth chain, mounted once by useSessionLifecycle. Anonymous sign-in first; then, on
 * Supabase, ensure-bound on launch (GOO-1009, BOI-24): an anonymous session no bind has settled gets
 * bound to this build's app (app=shanks or app=becomingone). Runs here rather than in an auth listener on purpose.
 * Both apps are anonymous-only (SAT-139, BOI-42), so there is no merge claim to redeem.
 *
 * Never rejects. A failed sign-in surfaces as a signed-out state: reads that need a uid fail and
 * their callers handle it. ensureAppSessionBound never throws by contract, and is not reached
 * when the sign-in failed.
 */
export async function startLaunchAuth(): Promise<void> {
  try {
    await ensureAnonymousAuth();
    await ensureAppSessionBound();
  } catch {
    // See above: signed-out state, handled by each uid-dependent read.
  }
}
