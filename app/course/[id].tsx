import { useMemo } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Course, type CourseData, type Lesson, type LessonStatus } from '../../src/screens/Course';
import { computeLessonStatuses, useCourseDetail } from '../../src/firebase';
import { usePlayedLessonIds } from '../../src/practiceLog/PlayedLessonsProvider';
import type { Course as FirestoreCourse, Meditation } from '../../src/firebase';
import config from '../../meditation.config';
import { coverKeyForTheme } from '../../src/theme/themes';

function meditationToLesson(m: Meditation, status: LessonStatus): Lesson {
  const minutes = Math.max(1, Math.round(m.duration / 60));
  return {
    id: m.id,
    title: m.title,
    duration: `${minutes} min`,
    status,
  };
}

function mapToCourseData(
  course: FirestoreCourse,
  meditations: readonly Meditation[],
  playedLessonIds: ReadonlySet<string>,
): CourseData {
  // Status is derived from the practice log — finished lessons are
  // 'done', the first unfinished is 'current', and
  // everything after the current is 'lock'.
  const statuses = computeLessonStatuses(
    meditations.map((m) => m.id),
    playedLessonIds,
  );
  const lessons = meditations.map((m, i) =>
    meditationToLesson(m, statuses[i] as LessonStatus),
  );
  const totalSeconds = meditations.reduce((sum, m) => sum + m.duration, 0);
  const totalMinutes = Math.max(1, Math.round(totalSeconds / 60));

  return {
    id: course.id,
    eyebrow: 'Course',
    title: course.title,
    author: config.app.name,
    totalLessons: meditations.length,
    totalMinutes,
    description:
      course.description ??
      'A grounded series of practices for noticing what arises and meeting it with curiosity.',
    coverKind: coverKeyForTheme(meditations[0]?.theme, course.id),
    lessons,
  };
}

export default function CourseRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const detail = useCourseDetail(id);
  const playedLessonIds = usePlayedLessonIds();

  const courseData = useMemo<CourseData | undefined>(() => {
    if (detail.status !== 'ready') return undefined;
    if (detail.data.meditations.length === 0) return undefined;
    return mapToCourseData(detail.data.course, detail.data.meditations, playedLessonIds);
  }, [detail, playedLessonIds]);

  return (
    <Course
      courseId={id}
      course={courseData}
      onBack={() => router.back()}
      onOpenLesson={(lessonId) => router.push(`/player/${lessonId}`)}
    />
  );
}
