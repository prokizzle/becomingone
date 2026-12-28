// The screens' catalog reads, each a hook over the kit's CatalogContent from src/wiring.ts.
// Each hook reads once on mount (or when its id changes) and never throws: a failed read is an
// `error` result the screen can show.
import type { Chunk, Course, Meditation } from '@prokizzle/meditation-catalog';
import { useEffect, useState } from 'react';
import { content } from '../wiring';
import { type AsyncResult, failed, loading, ready } from './asyncResult';

export interface CourseDetail {
  course: Course;
  /** The course's meditations in `course.meditationIds` order; ids the catalog lacks are skipped. */
  lessons: Meditation[];
}

export interface MeditationDetail {
  meditation: Meditation;
  /** In play order; empty for a meditation recorded as one file. */
  chunks: Chunk[];
}

/**
 * Runs `load` when `key` changes and holds its result. A null key stays `loading` (a route param
 * that has not resolved yet). A result that arrives after the key changed is dropped.
 */
function useCatalogRead<T>(key: string | null, load: () => Promise<T>): AsyncResult<T> {
  const [result, setResult] = useState<AsyncResult<T>>(loading);
  // biome-ignore lint/correctness/useExhaustiveDependencies: `load` is rebuilt every render; `key` names what it reads.
  useEffect(() => {
    setResult(loading());
    if (key === null) return;
    let cancelled = false;
    load().then(
      (data) => {
        if (!cancelled) setResult(ready(data));
      },
      (err: unknown) => {
        if (!cancelled) setResult(failed(err));
      },
    );
    return () => {
      cancelled = true;
    };
  }, [key]);
  return result;
}

export function useCourses(): AsyncResult<Course[]> {
  return useCatalogRead('courses', () => content.listCourses());
}

export function useMeditations(): AsyncResult<Meditation[]> {
  return useCatalogRead('meditations', () => content.listMeditations());
}

/** Meditations that belong to no course. */
export function useSingleMeditations(): AsyncResult<Meditation[]> {
  return useCatalogRead('singles', async () => {
    const [courses, meditations] = await Promise.all([content.listCourses(), content.listMeditations()]);
    const inCourse = new Set(courses.flatMap((c) => c.meditationIds));
    return meditations.filter((m) => !inCourse.has(m.id));
  });
}

export function useCourseDetail(id: string | null | undefined): AsyncResult<CourseDetail> {
  return useCatalogRead(id ?? null, async () => {
    const courseId = id as string;
    const [course, meditations] = await Promise.all([content.getCourse(courseId), content.listMeditations()]);
    if (!course) throw new Error(`Course not found: ${courseId}`);
    const byId = new Map(meditations.map((m) => [m.id, m]));
    const lessons = course.meditationIds.flatMap((lessonId) => {
      const m = byId.get(lessonId);
      return m ? [m] : [];
    });
    return { course, lessons };
  });
}

export function useMeditationDetail(id: string | null | undefined): AsyncResult<MeditationDetail> {
  return useCatalogRead(id ?? null, async () => {
    const meditationId = id as string;
    const [meditation, chunks] = await Promise.all([
      content.getMeditation(meditationId),
      content.getChunksForMeditation(meditationId),
    ]);
    if (!meditation) throw new Error(`Meditation not found: ${meditationId}`);
    return { meditation, chunks };
  });
}
