export { ensureAnonymousAuth, useAuthUser } from './auth';
export {
  meditationsCollection,
  chunksCollection,
  coursesCollection,
  getCourse,
  getMeditation,
  getChunksForMeditation,
} from './firestore';
export type { Meditation, Chunk, Course, ChunkFunction, CourseSession, Talk } from './firestore';
export { getDownloadURL } from './storage';
export { callable } from './functions';

// Async-result primitives — every Firestore hook returns one of these.
export { loading, ready, failed } from './asyncResult';
export type { Async } from './asyncResult';

// Hooks — one per file, re-exported here so callers don't have to know
// the internal layout.
export { useCourses } from './useCourses';
export { useCourseDetail } from './useCourseDetail';
export { useTalkDetail } from './useTalkDetail';
export type { CourseDetail } from './useCourseDetail';
export { useMeditations } from './useMeditations';
export { useMeditationDetail } from './useMeditationDetail';
export type { MeditationDetail } from './useMeditationDetail';
export { useSingleMeditations } from './useSingleMeditations';

// Pure progression helpers — live in nextLesson.ts because they're
// shared by the hooks above and the screen routes.
export {
  computeCourseLocks,
  computeLessonStatuses,
  countDoneInCourse,
  isCourseFullyPlayed,
  pickNextUnplayedLessonId,
  pickTodayCardData,
  sortCoursesByPublishedAt,
  sortCoursesForLibrary,
} from './nextLesson';
export type { LessonStatus, TodayCardData } from './nextLesson';
