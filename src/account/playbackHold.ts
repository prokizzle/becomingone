/**
 * Holding playback across an account change (BOI-33). A lesson that finishes while the account is
 * changing belongs to the account being left, but its completion handler (useSessionLifecycle)
 * records it with whatever session is live by then, which may already be the next account. So for
 * the whole change, completion handling is suspended and playing audio is paused; afterwards the
 * old session is ended. If the change fails, the person is still on the same account: completion
 * comes back and the session they were listening to carries on, or, if it finished during the
 * change, that finish is delivered now instead of being lost.
 */

let suspensions = 0;
/** The latest finish that arrived while completion was suspended, waiting on how the change ends. */
let heldCompletion: (() => void) | null = null;

/** True while an account change is running: a finished lesson must not be recorded or opened. */
export function isSessionCompletionSuspended(): boolean {
  return suspensions > 0;
}

/**
 * Handles a finished lesson: now, or, mid account change, held until the change ends. The caller
 * captures everything it needs (the now-playing snapshot) before calling, so a replay records the
 * same session. Only the latest finish is kept: one lesson plays at a time.
 */
export function runSessionCompletion(complete: () => void): void {
  if (suspensions > 0) {
    heldCompletion = complete;
    return;
  }
  complete();
}

/** Takes the held finish once no account change is running any more. */
function takeHeldCompletion(): (() => void) | null {
  if (suspensions > 0) return null;
  const held = heldCompletion;
  heldCompletion = null;
  return held;
}

/** Suspends completion; the returned release, called exactly once, lifts this suspension. */
function suspendSessionCompletion(): () => void {
  suspensions += 1;
  return () => {
    suspensions -= 1;
  };
}

export interface PlaybackHold {
  isPlaying(): boolean;
  pause(): void;
  resume(): Promise<void>;
  /** Ends the session in progress. */
  stop(): Promise<void>;
  /** Forgets the session in progress (the now-playing snapshot and resume points). */
  clear(): void;
}

/** Runs `signOut` with playback paused and completion suspended; ends the old session after it. */
export async function signOutHoldingPlayback<T>(signOut: () => Promise<T>, playback: PlaybackHold): Promise<T> {
  const release = suspendSessionCompletion();
  const wasPlaying = playback.isPlaying();
  if (wasPlaying) playback.pause();
  let result: T;
  try {
    result = await signOut();
  } catch (err) {
    release();
    // Still the same account. A lesson that finished meanwhile is recorded and opened now, and
    // there is nothing to resume; otherwise the paused session carries on.
    const held = takeHeldCompletion();
    if (held) held();
    else if (wasPlaying) await playback.resume();
    throw err;
  }
  try {
    // A session in progress belongs to the account that just left (Shanks does the same on an
    // account change, apps/shanks-awareness/app/_layout.tsx). Stopped before completion returns.
    await playback.stop();
    playback.clear();
  } finally {
    // Any finish held so far belongs to the account that left: dropped, never replayed later.
    heldCompletion = null;
    release();
  }
  return result;
}
