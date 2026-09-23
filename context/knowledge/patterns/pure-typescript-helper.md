# Pattern: Pure TypeScript Helper Module

## Description

Decisions that screens, hooks and the playback manager depend on are written as small pure
functions, one per file or one small module, each covered by a `.test.ts` file. They take plain
data (ids, sets, numbers, state names) and return plain data, with no React, network or
native imports. Routes and the manager call them; tests cover them without mocking anything.

## When to Use

- A rule that decides what the person sees or what the engine does: lesson status, course
  locks, the next lesson, whether a loaded session can be reused, whether a URL needs signing.
- Data a screen renders that is not fetched (onboarding options, mood list, theme filters).
- Any logic in a component that cannot be rendered under Jest in this app.

## Pattern

1. Write the function over the narrowest input type it needs (`readonly string[]`,
   `ReadonlySet<string>`, a `PlaybackState`), often a structural interface such as
   `HasOrder & HasPublishedAt` rather than a full model.
2. Return new values; do not mutate inputs.
3. Document the rule in a comment at the top of the file, including edge cases (an empty
   course counts as played; a terminal state cannot be resumed).
4. Put a `.test.ts` next to it and cover each branch.
5. Re-export through a barrel (`src/firebase/nextLesson/index.ts`, `src/playback/utils/index.ts`)
   when callers use several helpers.

## Example

From `src/firebase/nextLesson/computeLessonStatuses.ts`:

```ts
// Computes per-lesson status for an ordered list of meditation IDs.
//
// - Played → `'done'`
// - First unplayed → `'current'`
// - Everything after the current → `'lock'`

import type { LessonStatus } from './types';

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
```

From `src/playback/utils/sessionReuse.ts`:

```ts
export function isLoadedSessionReusable(
  currentLessonId: string | null,
  lessonId: string,
  playbackState: PlaybackState,
  inFlightLessonId: string | null = null,
): boolean {
  if (inFlightLessonId !== null && inFlightLessonId !== lessonId) return false;
  return currentLessonId === lessonId && !TERMINAL_STATES.has(playbackState);
}
```

## Files Using This Pattern

- `src/firebase/nextLesson/` — `computeLessonStatuses`, `computeCourseLocks`,
  `countDoneInCourse`, `isCourseFullyPlayed`, `pickTodayCardData`, `pickNextUnplayedLessonId`,
  `sortCoursesForLibrary`, `sortCoursesByPublishedAt`, `publishedMillis`; tests in
  `src/firebase/*.test.ts` and `nextLesson/publishedMillis.test.ts`.
- `src/playback/utils/` — `sessionReuse`, `clampProgress`, `formatClock`, `remainingLabel`,
  the store migrators.
- `src/playback/chunkUrl.ts`, `src/playback/redactUrl.ts`, `src/playback/sessionChunks.ts` —
  URL and chunk rules, each with a test.
- `src/supabase/catalog.ts`, `src/supabase/identityConflict.ts`, `src/supabase/mappers.ts` —
  backend rules, each with a test.
- `src/screens/libraryFilters.ts`, `reflectionMoods.ts`, `greeting.ts`, `partsRoles.ts`,
  `onboarding/*Data.ts` — screen data and rules, each with a test.

## Related

- [Decision: Reflections as the Completion Signal](../../decisions/009-reflection-as-completion.md)
- [Decision: Testing Strategy](../../decisions/011-testing-strategy.md)
- [Feature: Today's Practice](../../intent/feature-todays-practice.md)
- [Feature: Meditation Library](../../intent/feature-meditation-library.md)
- [Feature: Course Progression](../../intent/feature-course-progression.md)
- [Pattern: Pure Native Helper Namespace](pure-native-helper-namespace.md)
- [Pattern: Route Container and Presentational Screen](route-container-presentational-screen.md)

## Status

- **Created**: 2026-09-23 (Phase: Intent)
- **Status**: Active
- **Note**: Documented from existing implementation
