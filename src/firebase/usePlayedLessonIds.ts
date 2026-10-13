// Real-time set of lessonIds reflected on, from the practice log on this phone (SAT-135, BOI-42).
//
// Drives course completion + lock state + MiniPlayer visibility +
// Today/Continue card visibility across the app. A subscription, so the
// moment a reflection is saved every surface re-renders without a tab remount.

import { useEffect } from 'react';
import { failed, loading, ready, type Async } from './asyncResult';
import { useAccountKeyedResult } from './useAccountKeyedResult';
import { subscribePlayedLessons } from '../practiceLog/router';

/**
 * `accountKey` (BOI-33): the signed-in uid. When it changes (a sign-in that switches accounts, a
 * sign-out) the subscription is rebuilt for the new account instead of serving the old one's set;
 * while it is null (between accounts) the set stays loading. Omitted, the hook subscribes once.
 * The first render with a new key already returns loading, never the old account's set
 * (useAccountKeyedResult).
 */
export function usePlayedLessonIds(accountKey?: string | null): Async<ReadonlySet<string>> {
  const [result, setKeyed] = useAccountKeyedResult<ReadonlySet<string>>(accountKey);

  useEffect(() => {
    let cancelled = false;
    let unsubscribe: (() => void) | null = null;
    // Every result this effect delivers is stored with the key it subscribed for.
    const setResult = (result: Async<ReadonlySet<string>>) => setKeyed({ key: accountKey, result });
    setResult(loading());
    if (accountKey === null) return;

    (async () => {
      try {
        const unsub = await subscribePlayedLessons((played) => {
          if (!cancelled) setResult(ready(played));
        });
        // If the effect was cancelled while subscribePlayedLessons was
        // resolving, the cleanup already ran and saw a null unsubscribe.
        // Tear down the subscription we just created.
        if (cancelled) { unsub(); return; }
        unsubscribe = unsub;
      } catch (err) {
        if (!cancelled) setResult(failed(err));
      }
    })();

    return () => {
      cancelled = true;
      if (unsubscribe) unsubscribe();
    };
  }, [accountKey]);

  return result;
}
