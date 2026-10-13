// Fetches a talk (SAT-130, Shanks) in the shape the shared player reads.

import { useEffect, useState } from 'react';
import { failed, loading, ready, type Async } from './asyncResult';
import { getTalk } from '../supabase/content';
import { talkAsMeditation } from './talkAsMeditation';
import type { MeditationDetail } from './useMeditationDetail';

/** A talk as a whole-audio meditation with no chunks; `null`/`undefined` stays loading. */
export function useTalkDetail(talkId: string | null | undefined): Async<MeditationDetail> {
  const [result, setResult] = useState<Async<MeditationDetail>>(loading);

  useEffect(() => {
    if (!talkId) {
      setResult(loading());
      return;
    }
    let cancelled = false;
    setResult(loading());
    (async () => {
      try {
        const talk = await getTalk(talkId);
        if (cancelled) return;
        if (!talk) {
          setResult(failed(new Error(`Talk not found: ${talkId}`)));
          return;
        }
        setResult(ready({ meditation: talkAsMeditation(talk), chunks: [] }));
      } catch (err) {
        if (!cancelled) setResult(failed(err));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [talkId]);

  return result;
}
