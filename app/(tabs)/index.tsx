import { useMemo } from 'react';
import { useRouter } from 'expo-router';
import {
  Home,
  type HomeContinueLesson,
  type HomeTodayPractice,
} from '../../src/screens/Home';
import type { Meditation } from '@prokizzle/meditation-catalog';
import {
  selectHasActiveSession,
  selectNowPlaying,
  selectSessionMeta,
} from '@prokizzle/meditation-playback';
import { beginSession } from '../../src/player/beginSession';
import { sessionControls } from '../../src/player/controls';
import { openSessionFor, selectMiniPlayerVisible } from '../../src/player/miniPlayer';
import { playbackStore } from '../../src/wiring';
import { useCourses, useMeditations } from '../../src/data/catalogHooks';
import { pickTodayCardData } from '../../src/data/progress';
import { usePlayedLessonIds } from '../../src/practiceLog/PlayedLessonsProvider';
import { coverKeyForTheme } from '../../src/theme/themes';
import config from '../../meditation.config';

export default function TodayRoute() {
  const router = useRouter();

  const nowPlaying = playbackStore(selectNowPlaying);
  // `selectHasActiveSession` composes hydrated + nowPlaying so each
  // surface doesn't have to repeat that guard separately.
  const hasActiveSession = playbackStore(selectHasActiveSession);
  // `selectSessionMeta` composes nowPlaying.meta + remainingLabel;
  // re-runs only when either slice changes, not on every render.
  const sessionMeta = playbackStore(selectSessionMeta);
  // The native bar shows on the same rule, so the scroll view reserves room exactly while it is up.
  const miniPlayerVisible = playbackStore(selectMiniPlayerVisible);

  const coursesResult = useCourses();
  const meditationsResult = useMeditations();
  const playedLessonIds = usePlayedLessonIds();

  const meditationsById = useMemo(() => {
    const map = new Map<string, Meditation>();
    if (meditationsResult.status === 'ready') {
      for (const m of meditationsResult.data) map.set(m.id, m);
    }
    return map;
  }, [meditationsResult]);

  // pickTodayCardData walks library-ordered courses and computes the
  // segmented progress for the Today card, with the surrounding context
  // (course title, lesson index, done count) the card needs to render.
  const todayCard = useMemo(() => {
    if (
      coursesResult.status !== 'ready' ||
      meditationsResult.status !== 'ready'
    ) {
      return undefined;
    }
    return pickTodayCardData(coursesResult.data, meditationsById, playedLessonIds);
  }, [coursesResult, meditationsResult, meditationsById, playedLessonIds]);

  const todayPractice = useMemo<HomeTodayPractice | undefined>(() => {
    if (!todayCard) return undefined;
    return {
      title: todayCard.title,
      durationLabel: `${todayCard.durationMin} min`,
      coverKind: coverKeyForTheme(todayCard.theme),
      courseTitle: todayCard.courseTitle,
      lessonIndex: todayCard.lessonIndex,
      lessonsTotal: todayCard.lessonsTotal,
      lessonsDone: todayCard.lessonsDone,
    };
  }, [todayCard]);

  const continueLesson = useMemo<HomeContinueLesson | undefined>(() => {
    if (!hasActiveSession || !nowPlaying) return undefined;
    // Hide Continue once the lesson is finished (a completed session in
    // the practice log).
    if (playedLessonIds.has(nowPlaying.lessonId)) return undefined;
    return {
      title: nowPlaying.title,
      meta: sessionMeta,
      coverKind: nowPlaying.coverKey ?? config.defaultCover,
    };
  }, [hasActiveSession, nowPlaying, sessionMeta, playedLessonIds]);

  // Begin Session is disabled until the catalog read resolves to a real
  // lessonId, so it never opens a placeholder lesson.
  const onBeginSession = todayCard ? () => void beginSession(todayCard.lessonId) : undefined;

  return (
    <Home
      onOpenSettings={() => router.push('/settings')}
      todayPractice={todayPractice}
      continueLesson={continueLesson}
      miniPlayerVisible={miniPlayerVisible}
      onBeginSession={onBeginSession}
      onResumeContinue={
        continueLesson && nowPlaying
          ? () => void openSessionFor(nowPlaying.lessonId, sessionControls)
          : undefined
      }
    />
  );
}
