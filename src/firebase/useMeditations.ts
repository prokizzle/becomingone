// Fetches every meditation in the catalog.
//
// One-shot — screens that need a lookup table across both course
// lessons and standalone singles read this once at mount.

import { useEffect, useState } from 'react';
import { getDocs } from '@react-native-firebase/firestore';
import { ensureAnonymousAuth } from './auth';
import { meditationsCollection, type Meditation } from './firestore';
import { failed, loading, ready, type Async } from './asyncResult';
import { USE_FIREBASE_CATALOG } from '../supabase/config';
import { listMeditations } from '../catalog/content';

export function useMeditations(): Async<readonly Meditation[]> {
  const [result, setResult] = useState<Async<readonly Meditation[]>>(loading);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        if (!USE_FIREBASE_CATALOG) {
          const meditations = await listMeditations();
          if (cancelled) return;
          setResult(ready(meditations));
          return;
        }
        await ensureAnonymousAuth();
        const snap = await getDocs(meditationsCollection());
        if (cancelled) return;
        const meditations = snap.docs.map((doc) => ({
          ...(doc.data() as Meditation),
          id: doc.id,
        }));
        setResult(ready(meditations));
      } catch (err) {
        if (!cancelled) setResult(failed(err));
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  return result;
}
