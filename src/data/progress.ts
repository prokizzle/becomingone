// Pure progress helpers over the catalog and the set of played lesson ids: which lesson Today
// offers, which courses are locked, and how far along each course is.
import config from '../../meditation.config';

export type LessonStatus = 'done' | 'current' | 'lock';

export interface TodayCardData {
  lessonId: string;
  title: string;
  durationMin: number;
  theme?: string;
  courseId: string;
  courseTitle: string;
  lessonIndex: number;
  lessonsTotal: number;
  lessonsDone: number;
}

/** The kit's `TimestampLike`, loosened so a test can pass only one of the two fields. */
export interface PublishedAtLike {
  toMillis?: () => number;
  seconds?: number;
}

export interface HasPublishedAt {
  publishedAt?: PublishedAtLike;
}

export interface HasOrder {
  order?: number;
}

/** Epoch millis of `publishedAt`; MAX_SAFE_INTEGER when absent, so the course sorts last. */
export function publishedMillis(course: HasPublishedAt): number {
  const p = course.publishedAt;
  if (!p) return Number.MAX_SAFE_INTEGER;
  if (typeof p.toMillis === 'function') return p.toMillis();
  if (typeof p.seconds === 'number') return p.seconds * 1000;
  return Number.MAX_SAFE_INTEGER;
}

/**
 * Library order: editorial `order` ascending, then `publishedAt` ascending. Courses without an
 * `order` sort to the end.
 */
export function sortCoursesForLibrary<T extends HasOrder & HasPublishedAt>(courses: readonly T[]): T[] {
  return [...courses].sort((a, b) => {
    const ao = a.order ?? Number.MAX_SAFE_INTEGER;
    const bo = b.order ?? Number.MAX_SAFE_INTEGER;
    if (ao !== bo) return ao - bo;
    return publishedMillis(a) - publishedMillis(b);
  });
}

/** How many of a course's lessons have been played. */
export function countDoneInCourse(meditationIds: readonly string[], playedLessonIds: ReadonlySet<string>): number {
  let n = 0;
  for (const id of meditationIds) if (playedLessonIds.has(id)) n += 1;
  return n;
}

/** Every lesson played. An empty course counts as played, so it never blocks the next one. */
export function isCourseFullyPlayed(meditationIds: readonly string[], playedLessonIds: ReadonlySet<string>): boolean {
  if (meditationIds.length === 0) return true;
  return countDoneInCourse(meditationIds, playedLessonIds) === meditationIds.length;
}

/**
 * A `locked` flag per library-ordered course. With `sequential` (default:
 * `config.library.sequentialCourses`) the first course is open and each later one opens once the
 * one before it is fully played; without it every course is open.
 */
export function computeCourseLocks<T extends { meditationIds: readonly string[] }>(
  orderedCourses: readonly T[],
  playedLessonIds: ReadonlySet<string>,
  sequential: boolean = config.library.sequentialCourses,
): boolean[] {
  if (!sequential) return orderedCourses.map(() => false);
  let previousFullyPlayed = true;
  return orderedCourses.map((course) => {
    const locked = !previousFullyPlayed;
    previousFullyPlayed = isCourseFullyPlayed(course.meditationIds, playedLessonIds);
    return locked;
  });
}

/** Played lessons are `done`, the first unplayed one is `current`, the rest are `lock`. */
export function computeLessonStatuses(
  meditationIds: readonly string[],
  playedLessonIds: ReadonlySet<string>,
): LessonStatus[] {
  let currentAssigned = false;
  return meditationIds.map((id) => {
    if (playedLessonIds.has(id)) return 'done';
    if (!currentAssigned) {
      currentAssigned = true;
      return 'current';
    }
    return 'lock';
  });
}

interface TodayMeditation {
  id: string;
  title: string;
  duration: number;
  theme?: string;
}

interface TodayCourse extends HasOrder, HasPublishedAt {
  id: string;
  title: string;
  meditationIds: readonly string[];
}

/**
 * The Today card: the first unplayed lesson, walking courses in library order. Falls back to the
 * first lesson once everything is played; undefined for an empty catalog.
 */
export function pickTodayCardData(
  courses: readonly TodayCourse[],
  meditationsById: ReadonlyMap<string, TodayMeditation>,
  playedLessonIds: ReadonlySet<string>,
): TodayCardData | undefined {
  const ordered = sortCoursesForLibrary(courses);

  const make = (course: TodayCourse, lessonId: string, lessonIndex: number): TodayCardData | undefined => {
    const m = meditationsById.get(lessonId);
    if (!m) return undefined;
    return {
      lessonId,
      title: m.title,
      durationMin: Math.max(1, Math.round(m.duration / 60)),
      theme: m.theme,
      courseId: course.id,
      courseTitle: course.title,
      lessonIndex,
      lessonsTotal: course.meditationIds.length,
      lessonsDone: countDoneInCourse(course.meditationIds, playedLessonIds),
    };
  };

  for (const course of ordered) {
    for (let i = 0; i < course.meditationIds.length; i += 1) {
      const lessonId = course.meditationIds[i];
      if (!playedLessonIds.has(lessonId)) {
        const card = make(course, lessonId, i);
        if (card) return card;
      }
    }
  }
  const first = ordered[0];
  if (first && first.meditationIds.length > 0) return make(first, first.meditationIds[0], 0);
  return undefined;
}
