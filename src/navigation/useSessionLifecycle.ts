import * as Sentry from '@sentry/react-native';
import { useEffect, useRef } from 'react';
import { router, usePathname } from 'expo-router';
import { runSessionCompletion } from '../account/playbackHold';
import { playbackManager } from '../playback/manager';
import type { NowPlayingSnapshot } from '../playback/store';
import { USE_SUPABASE } from '../supabase/config';
import { recordSession } from '../practiceLog/router';
import { startLaunchAuth } from './launchAuth';
import { claimReflectionNavigation, resetReflectionNavigation } from './reflectionGuard';

/** Called when a talk finishes (SAT-130, Shanks), with the pathname at that moment. */
export type TalkFinished = (talkId: string, pathname: string) => void;

/** Mounted once at either app's root; owns auth and natural-finish navigation. */
export function useSessionLifecycle(onFinished?: (lessonId: string) => void, onTalkFinished?: TalkFinished) {
  const pathname = usePathname();
  const pathnameRef = useRef(pathname);
  const finishedRef = useRef(onFinished);
  finishedRef.current = onFinished;
  const talkFinishedRef = useRef(onTalkFinished);
  talkFinishedRef.current = onTalkFinished;
  useEffect(() => {
    pathnameRef.current = pathname;
    resetReflectionNavigation(pathname);
  }, [pathname]);

  // Anonymous sign-in on first launch, then the Shanks ensure-bound (GOO-1009;
  // see launchAuth.ts). Awaited only by reads that need a uid — UI does not
  // block on it so the cream background paints immediately. Never rejects.
  useEffect(() => {
    void startLaunchAuth();
  }, []);

  // Natural session completion → push Reflection. The manager lives
  // outside the route tree, so the listener is owned by the root layout
  // and survives every navigation. `popPlayer=true` tells the
  // Reflection route to dismiss both itself + the Player on close so
  // the user lands back on the screen they were browsing before they
  // started the session.
  useEffect(() => {
    return playbackManager.addFinishedListener((lessonId, snap) => {
      // The finished session's own snapshot, from the manager (SAT-130): the store's nowPlaying is
      // replaced when the next load starts, before the outgoing session stops, so it could name the
      // next session. Captured here, so a finish held across an account change replays this session.
      // Mid account change (a sign-out, BOI-33) the finish is held: dropped if the account changes
      // (it belonged to the account that left), delivered here if the change fails.
      runSessionCompletion(() =>
        completeSession(lessonId, snap, finishedRef.current, pathnameRef.current, talkFinishedRef.current),
      );
    });
  }, []);
}

/** Records a naturally finished session for the live account and opens its reflection. */
function completeSession(
  lessonId: string | null,
  snap: NowPlayingSnapshot | null,
  onFinished: ((lessonId: string) => void) | undefined,
  pathname: string,
  onTalkFinished?: TalkFinished,
) {
  if (!lessonId) return;
  // A talk (SAT-130) is recorded like any session, but it is not the day's meditation and has no
  // reflection: the session it opens continues with its meditation.
  const isTalk = !!snap && snap.lessonId === lessonId && snap.kind === 'talk';
  if (!isTalk) onFinished?.(lessonId);
  recordFinishedSession(lessonId, snap);
  if (isTalk) {
    onTalkFinished?.(lessonId, pathname);
    return;
  }
  if (claimReflectionNavigation()) {
    router.push({
      pathname: '/reflection/[lessonId]',
      params: { lessonId, popPlayer: pathname.startsWith('/player/') ? 'true' : 'false' },
    });
  }
}

/** Records a finished session (meditation or talk) once per clientSessionId; failures reach Sentry. */
function recordFinishedSession(lessonId: string, snap: NowPlayingSnapshot | null) {
  // Record the completed session — independent of the reflection-nav
  // claim so it fires whether or not the reflection sheet opens. The
  // clientSessionId comes from the persisted snapshot (minted once at
  // load), so a re-fired finish callback collapses on the unique key.
  // Skip a pre-v5 rehydrated session (clientSessionId backfilled to '')—
  // sending '' would collide distinct sessions on (user_id, '') and is
  // worse than dropping the at-most-one in-flight session per upgrade.
  if (USE_SUPABASE && snap && snap.lessonId === lessonId && snap.clientSessionId) {
    // Not awaited here, so the reflection opens at once. Idempotent on the clientSessionId: the
    // Supabase upsert ignores a duplicate (user_id, client_session_id), and the device store
    // (Shanks, SAT-135) awaits its write and keeps the first record for an id.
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
