// Live feed of the current user's most recent reflections.

import { useEffect } from 'react';
import type { ReflectionRecord } from './reflections';
import { failed, loading, ready, type Async } from './asyncResult';
import { useAccountKeyedResult } from './useAccountKeyedResult';
import { subscribeRecentReflections } from '../practiceLog/router';

/**
 * Subscribes to the current user's most recent reflections, ordered
 * newest-first. Real-time so the journal feed updates the instant a
 * reflection lands — matches the in-app journal feel.
 *
 * `accountKey` (BOI-33): as in usePlayedLessonIds, the subscription follows the signed-in uid when
 * one is passed, and stays loading while it is null. Omitted, it subscribes once. A render whose key
 * differs from the one the stored result was read for returns loading (useAccountKeyedResult), so
 * one account's private reflections never appear under the next.
 */
export function useRecentReflections(limit = 5, accountKey?: string | null): Async<readonly ReflectionRecord[]> {
  const [result, setKeyed] = useAccountKeyedResult<readonly ReflectionRecord[]>(accountKey);

  useEffect(() => {
    let cancelled = false;
    let unsubscribe: (() => void) | null = null;
    // Every result this effect delivers is stored with the key it subscribed for.
    const setResult = (result: Async<readonly ReflectionRecord[]>) => setKeyed({ key: accountKey, result });
    setResult(loading());
    if (accountKey === null) return;

    (async () => {
      try {
        const unsub = await subscribeRecentReflections(limit, (records) => {
          if (!cancelled) setResult(ready(records));
        });
        // Cancelled while resolving → cleanup already saw a null
        // unsubscribe; tear down the subscription we just created.
        if (cancelled) { unsub(); return; }
        unsubscribe = unsub;
      } catch (err) {
        if (!cancelled) setResult(failed(err));
      }
    })();

    return () => {
      cancelled = true;
      unsubscribe?.();
    };
  }, [limit, accountKey]);

  return result;
}
