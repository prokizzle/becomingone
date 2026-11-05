// Picks the next lessonId the user hasn't reflected on yet.
//
// Walks courses in library order so the Home CTA always points at the
// next playable lesson without leaking into a locked course.
//
// The played set comes from the practice log on this phone, as a subscription, so after the user
// finishes a lesson and writes a reflection this hook re-emits with the next unplayed id without a
// tab remount. The course catalog is fetched once on mount (it doesn't change at runtime).

import { useEffect, useState } from 'react';
import { getDocs } from '@react-native-firebase/firestore';
import { ensureAnonymousAuth } from './auth';
import { coursesCollection, type Course } from './firestore';
import { courseFromDoc } from './courseFromDoc';
import { pickNextUnplayedLessonId } from './nextLesson';
import { failed, loading, ready, type Async } from './asyncResult';
import { USE_FIREBASE_CATALOG } from '../supabase/config';
import { listCourses } from '../catalog/content';
import { subscribePlayedLessons } from '../practiceLog/router';

export function useNextUnplayedMeditation(): Async<string | undefined> {
  const [result, setResult] = useState<Async<string | undefined>>(loading);

  useEffect(() => {
    let cancelled = false;
    let unsubscribe: (() => void) | null = null;
    let courses: readonly Course[] = [];

    (async () => {
      try {
        // The catalog comes from this build's backend; the played set from the practice log on this
        // phone (SAT-135, BOI-42).
        if (!USE_FIREBASE_CATALOG) {
          courses = await listCourses();
        } else {
          await ensureAnonymousAuth();
          const coursesSnap = await getDocs(coursesCollection());
          courses = coursesSnap.docs
            .map(courseFromDoc)
            .filter((course): course is Course => course != null);
        }
        if (cancelled) return;
        const unsub = await subscribePlayedLessons((played) => {
          if (!cancelled) setResult(ready(pickNextUnplayedLessonId(courses, played)));
        });
        if (cancelled) { unsub(); return; }
        unsubscribe = unsub;
      } catch (err) {
        if (!cancelled) setResult(failed(err));
      }
    })();

    return () => {
      cancelled = true;
      if (unsubscribe) unsubscribe();
    };
  }, []);

  return result;
}
