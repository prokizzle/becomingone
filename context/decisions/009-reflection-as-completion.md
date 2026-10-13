# Decision: Reflections as the Completion Signal

> **Amended by [decision 020](020-anonymous-only-practice-on-device.md) (BOI-42, 2026-10-13).** A
> reflection still marks a lesson done, but reflections now live in the practice log on the phone,
> not in Firestore or Supabase.

## Context

Several surfaces need to know which lessons a person has finished: the Today card picks the
first unfinished lesson, the Library locks courses until the previous one is complete, the
course screen marks lessons done, current or locked, and the mini player and Continue card
hide once a lesson is complete. The app has no separate completion record in Firestore.

## Decision

A lesson is complete when the person has saved a reflection for it. The set of reflected
lesson ids is the single input to every progression rule.

- `usePlayedLessonIds()` keeps a live set of `lessonId`s from the user's reflections: a
  Firestore `onSnapshot` on `users/{uid}/reflections`, or a Supabase Realtime feed over
  `reflections` in Supabase mode.
- `PlayedLessonIdsProvider` in the root layout holds one subscription for the whole app;
  screens read it through `usePlayedLessonIdsCtx()`.
- Pure helpers in `src/firebase/nextLesson/` derive everything from that set:
  `computeLessonStatuses` (done, current, lock), `computeCourseLocks` (each course locked
  until the previous one is fully played; an empty course counts as played),
  `countDoneInCourse`, `pickTodayCardData`, `pickNextUnplayedLessonId`, and
  `sortCoursesForLibrary` for the order they walk in:

From `src/firebase/nextLesson/computeCourseLocks.ts`:

```ts
export function computeCourseLocks<T extends { meditationIds: readonly string[] }>(
  orderedCourses: readonly T[],
  playedLessonIds: ReadonlySet<string>,
): boolean[] {
  let previousFullyPlayed = true;
  return orderedCourses.map((course) => {
    const locked = !previousFullyPlayed;
    previousFullyPlayed = isCourseFullyPlayed(course.meditationIds, playedLessonIds);
    return locked;
  });
}
```

- The Today card and the Library wait for the set to leave `loading`, then treat an `error`
  as an empty set so browsing still works. The mini player and the Continue card stay hidden
  unless the set is `ready`. The course screen does not wait: it uses an empty set until the
  subscription delivers.

## Rationale

The code records the choice in several comments. `usePlayedLessonIds.ts`: the set "drives
course completion + lock state + MiniPlayer visibility + Today/Continue card visibility", and
it is a live subscription "so the moment a reflection write lands every surface re-renders
without a tab remount". `MiniPlayerHost.tsx` calls submitting a reflection "the implicit
completion signal we use across Home + Library + Course". The Supabase spec (§2 "Key gap")
confirms the state of the data: "Completion is binary (presence of a reflection doc)".
`PlayedLessonIdsContext.tsx` records why the subscription is hoisted: without it, each screen
opened "one Firestore onSnapshot listener per mount".

## Alternatives Considered

Alternatives not documented in existing codebase.

## Outcomes

A session that plays to its end but gets no saved reflection does not count as complete. A
reflection with neither text nor moods is not saved, so dismissing the sheet also leaves the
lesson incomplete. In Supabase mode a separate `meditation_sessions` row records finished
sessions, but no progression rule reads it
([Decision: Idempotent Session Records](010-idempotent-session-records.md)).

## Related

- [Project Intent](../intent/project-intent.md)
- [Feature: Today's Practice](../intent/feature-todays-practice.md)
- [Feature: Meditation Library](../intent/feature-meditation-library.md)
- [Feature: Course Progression](../intent/feature-course-progression.md)
- [Feature: Persistent Mini Player](../intent/feature-mini-player.md)
- [Feature: Post-Session Reflection](../intent/feature-session-reflection.md)
- [Feature: Reflection History](../intent/feature-reflection-history.md)
- [Decision: Firebase by Default, Supabase Behind a Flag](002-firebase-default-supabase-flag.md)
- [Decision: Idempotent Session Records](010-idempotent-session-records.md)
- [Pattern: Async Result Hook](../knowledge/patterns/async-result-hook.md)
- [Pattern: Pure TypeScript Helper Module](../knowledge/patterns/pure-typescript-helper.md)
- [Pattern: Subscribe-Then-Seed Realtime Feed](../knowledge/patterns/subscribe-then-seed-realtime.md)
- [Anti-pattern: Treating a Loading Played Set as Empty](../knowledge/anti-patterns/loading-as-empty-played-set.md)
- [Feature: Library and Courses](../../../shanks-awareness/context/intent/feature-library-and-courses.md)
  — Shanks mesh
- [Feature: Daily Reflection](../../../shanks-awareness/context/intent/feature-daily-reflection.md)
  — Shanks mesh
- [Feature: Daily Practice Plan](../../../shanks-awareness/context/intent/feature-daily-practice-plan.md)
  — Shanks mesh

## Status

- **Created**: 2026-09-23 (Phase: Intent)
- **Status**: Accepted
- **Note**: Documented from existing implementation
