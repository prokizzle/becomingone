import * as Sentry from '@sentry/react-native';
import { useEffect, useRef } from 'react';
import { router, usePathname } from 'expo-router';
import { ensureAnonymousAuth } from '../firebase/auth';
import { playbackManager } from '../playback/manager';
import { usePlaybackStore } from '../playback/store';
import { USE_SUPABASE } from '../supabase/config';
import { recordSession } from '../supabase/reflections';
import { claimReflectionNavigation, resetReflectionNavigation } from './reflectionGuard';

/** Mounted once at either app's root; owns auth and natural-finish navigation. */
export function useSessionLifecycle(onFinished?: (lessonId: string) => void) {
  const pathname = usePathname();
  const pathnameRef = useRef(pathname);
  const finishedRef = useRef(onFinished);
  finishedRef.current = onFinished;
  useEffect(() => {
    pathnameRef.current = pathname;
    resetReflectionNavigation(pathname);
  }, [pathname]);

  // Anonymous sign-in on first launch. Awaited only by reads that need a
  // uid — UI does not block on it so the cream background paints immediately.
  useEffect(() => {
    ensureAnonymousAuth().catch(() => {
      // Surfaces as a signed-out state; Firestore reads will fail with
      // permission-denied and callers handle the error.
    });
  }, []);

  // Natural session completion → push Reflection. The manager lives
  // outside the route tree, so the listener is owned by the root layout
  // and survives every navigation. `popPlayer=true` tells the
  // Reflection route to dismiss both itself + the Player on close so
  // the user lands back on the screen they were browsing before they
  // started the session.
  useEffect(() => {
    return playbackManager.addFinishedListener((lessonId) => {
      if (lessonId) finishedRef.current?.(lessonId);
      // Record the completed session — independent of the reflection-nav
      // claim so it fires whether or not the reflection sheet opens. The
      // clientSessionId comes from the persisted snapshot (minted once at
      // load), so a re-fired finish callback collapses on the unique key.
      if (USE_SUPABASE && lessonId) {
        const snap = usePlaybackStore.getState().nowPlaying;
        // Skip a pre-v5 rehydrated session (clientSessionId backfilled to '')—
        // sending '' would collide distinct sessions on (user_id, '') and is
        // worse than dropping the at-most-one in-flight session per upgrade.
        if (snap && snap.lessonId === lessonId && snap.clientSessionId) {
          // Fire-and-forget; idempotent on (user_id, client_session_id).
          void recordSession({
            lessonId,
            durationSeconds: snap.totalSeconds,
            clientSessionId: snap.clientSessionId,
          }).catch((err) => {
            // Durable cross-modal signal — surface failures (repo convention:
            // no silent catches on durable writes, cf. manager.ts Sentry usage).
            Sentry.captureException(err, { tags: { area: 'supabase', stage: 'recordSession' } });
          });
        }
      }
      if (lessonId && claimReflectionNavigation()) {
        const shouldPopPlayer = pathnameRef.current.startsWith('/player/');
        router.push({
          pathname: '/reflection/[lessonId]',
          params: { lessonId, popPlayer: shouldPopPlayer ? 'true' : 'false' },
        });
      }
    });
  }, []);

}
