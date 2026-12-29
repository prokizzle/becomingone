import type { NowPlayingSnapshot } from '@prokizzle/meditation-playback';
import { useEffect } from 'react';
import { appPracticeLog } from '../practiceLog/appLog';
import { playbackManager } from '../wiring';

/**
 * Mounted once at the app's root. The manager lives outside the route tree, so the root owns its
 * finished listener and records every naturally finished session in the practice log.
 */
export function useSessionLifecycle(): void {
  useEffect(() => playbackManager.addFinishedListener(recordFinishedSession), []);
}

/**
 * Records a naturally finished session once per clientSessionId. The snapshot is the finished
 * session's own, from the manager: the store's nowPlaying may already name the next session. A
 * pre-v5 rehydrated session has an empty clientSessionId and is skipped, since '' would collapse
 * distinct sessions onto one record.
 */
function recordFinishedSession(lessonId: string | null, snap: NowPlayingSnapshot | null): void {
  if (!lessonId || !snap || snap.lessonId !== lessonId || !snap.clientSessionId) return;
  void appPracticeLog
    .recordSession({
      lessonId,
      durationSeconds: snap.totalSeconds,
      completed: true,
      clientSessionId: snap.clientSessionId,
    })
    .catch((err: unknown) => {
      console.warn('[session] recordSession failed', err);
    });
}
