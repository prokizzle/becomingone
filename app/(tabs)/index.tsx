import { useMemo } from 'react';
import { useRouter } from 'expo-router';
import {
  Home,
  type HomeContinueLesson,
  type HomeTodayPractice,
} from '../../src/screens/Home';
import { usePlaybackStore } from '../../src/playback/store';
import {
  selectHasActiveSession,
  selectNowPlaying,
  selectSessionMeta,
} from '../../src/playback/selectors';
import {
  pickTodayCardData,
  useCourses,
  useMeditations,
} from '../../src/firebase';
import { usePlayedLessonIds } from '../../src/practiceLog/PlayedLessonsProvider';
import type { Meditation } from '../../src/firebase';
import { coverKindForTheme } from '../../src/theme/coverFromTheme';

export default function TodayRoute() {
  const router = useRouter();
  const openPlayer = (lessonId: string) => router.push(`/player/${lessonId}`);

  const nowPlaying = usePlaybackStore(selectNowPlaying);
  // `selectHasActiveSession` composes hydrated + nowPlaying so each
  // surface doesn't have to repeat that guard separately.
  const hasActiveSession = usePlaybackStore(selectHasActiveSession);
  // `selectSessionMeta` composes nowPlaying.meta + remainingLabel;
  // re-runs only when either slice changes, not on every render.
  const sessionMeta = usePlaybackStore(selectSessionMeta);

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

  // pickTodayCardData walks library-ordered courses + computes the
  // segmented progress for the Today card. Same source of truth as
  // useNextUnplayedMeditation, just returns the surrounding context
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
      coverKind: coverKindForTheme(todayCard.theme),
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
      coverKind: nowPlaying.coverKind,
    };
  }, [hasActiveSession, nowPlaying, sessionMeta, playedLessonIds]);

  // Begin Session is disabled until the catalog read resolves to a real
  // lessonId. The hardcoded 'meeting-protector' slug the route used to
  // push was a placeholder that no Firestore doc matched.
  const onBeginSession = todayCard ? () => openPlayer(todayCard.lessonId) : undefined;

  // Match the MiniPlayerHost's render condition so the scroll view
  // reserves bottom space exactly when the pill is on screen.
  const miniPlayerVisible =
    hasActiveSession &&
    nowPlaying != null &&
    !playedLessonIds.has(nowPlaying.lessonId);

  return (
    <Home
      onOpenSettings={() => router.push('/settings')}
      todayPractice={todayPractice}
      continueLesson={continueLesson}
      miniPlayerVisible={miniPlayerVisible}
      onBeginSession={onBeginSession}
      onResumeContinue={
        miniPlayerVisible && nowPlaying
          ? () => openPlayer(nowPlaying.lessonId)
          : undefined
      }
    />
  );
}
