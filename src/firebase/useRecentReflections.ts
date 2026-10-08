// Live feed of the current user's most recent reflections.

import { useEffect } from 'react';
import { collection, getFirestore, onSnapshot, query, orderBy, limit as queryLimit } from '@react-native-firebase/firestore';
import { ensureAnonymousAuth } from './auth';
import type { ReflectionRecord } from './reflections';
import { failed, loading, ready, type Async } from './asyncResult';
import { useAccountKeyedResult } from './useAccountKeyedResult';
import { USE_SUPABASE } from '../supabase/config';
import { subscribeRecentReflections } from '../supabase/reflections';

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
        if (USE_SUPABASE) {
          const unsub = await subscribeRecentReflections(limit, (records) => {
            if (!cancelled) setResult(ready(records));
          });
          // Cancelled while resolving → cleanup already saw a null
          // unsubscribe; tear down the subscription we just created.
          if (cancelled) { unsub(); return; }
          unsubscribe = unsub;
          return;
        }
        const user = await ensureAnonymousAuth();
        if (cancelled) return;
        const reflections = query(collection(getFirestore(), 'users', user.uid, 'reflections'),
          orderBy('createdAt', 'desc'), queryLimit(limit));
        unsubscribe = onSnapshot(reflections,
          (snap) => {
            if (cancelled) return;
            const records = snap.docs.map((doc) => ({
              ...(doc.data() as Omit<ReflectionRecord, 'id'>),
              id: doc.id,
            }));
            setResult(ready(records));
          },
          (err) => {
            if (!cancelled) setResult(failed(err));
          },
        );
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
      unsubscribe?.();
    };
  }, [limit, accountKey]);

  return result;
}
