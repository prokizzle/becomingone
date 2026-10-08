// Real-time set of lessonIds the current user has reflected on.
//
// Drives course completion + lock state + MiniPlayer visibility +
// Today/Continue card visibility across the app. Implemented as an
// onSnapshot subscription so the moment a reflection write lands every
// surface re-renders without a tab remount.

import { useEffect } from 'react';
import { collection, getFirestore, onSnapshot } from '@react-native-firebase/firestore';
import { ensureAnonymousAuth } from './auth';
import { failed, loading, ready, type Async } from './asyncResult';
import { useAccountKeyedResult } from './useAccountKeyedResult';
import { USE_SUPABASE } from '../supabase/config';
import { subscribePlayedLessons } from '../supabase/reflections';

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
        if (USE_SUPABASE) {
          const unsub = await subscribePlayedLessons((played) => {
            if (!cancelled) setResult(ready(played));
          });
          // If the effect was cancelled while subscribePlayedLessons was
          // resolving, the cleanup already ran and saw a null unsubscribe.
          // Tear down the subscription we just created.
          if (cancelled) { unsub(); return; }
          unsubscribe = unsub;
          return;
        }
        const user = await ensureAnonymousAuth();
        if (cancelled) return;
        const reflections = collection(getFirestore(), 'users', user.uid, 'reflections');
        unsubscribe = onSnapshot(reflections,
          (snap) => {
            if (cancelled) return;
            const played = new Set<string>();
            for (const doc of snap.docs) {
              const lessonId = (doc.data() as { lessonId?: string }).lessonId;
              if (typeof lessonId === 'string' && lessonId.length > 0) played.add(lessonId);
            }
            setResult(ready(played));
          },
          (err) => {
            if (!cancelled) setResult(failed(err));
          },
        );
        // If the effect was cancelled while ensureAnonymousAuth was
        // resolving, the cleanup function already ran and saw a null
        // unsubscribe. Tear down the listener we just created.
        if (cancelled) {
          unsubscribe();
          unsubscribe = null;
        }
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
