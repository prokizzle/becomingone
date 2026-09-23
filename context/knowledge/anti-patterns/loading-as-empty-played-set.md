# Anti-Pattern: Treating a Loading Played Set as Empty

## Description

The set of lessons a person has reflected on arrives asynchronously, from a Firestore
snapshot or a seeded Supabase feed. It is tempting to read it as
`status === 'ready' ? data : new Set()` and compute from that straight away. During the
loading window, the empty set says "nothing is complete", so every rule built on it gives a
wrong answer for the first moments after launch.

The code records the failure in four places where it is guarded against: the Today card,
the Continue card, the Library and the mini player.

## Why It Is Wrong

Comments at each guarded site name the visible symptom:

- Today card: "an empty-set fallback during load would let pickTodayCardData surface stale
  lessons on cold start" (`app/(tabs)/index.tsx`).
- Continue card: "the empty-set fallback during loading would otherwise briefly resurrect a
  completed lesson on cold launch" (`app/(tabs)/index.tsx`).
- Library strip: "the empty-set fallback would otherwise cause a layout shift on cold start
  when the lesson turns out to be already reflected on" (`app/(tabs)/library.tsx`).
- Mini player: "otherwise the empty-set fallback briefly resurrects a completed lesson on
  cold start" (`src/playback/MiniPlayerHost.tsx`).

## Pattern

What to do instead:

1. Keep the `Async<T>` value from `usePlayedLessonIdsCtx()` and branch on its `status` before
   computing anything that depends on completion.
2. While `loading`, return `undefined` so the surface renders nothing or its placeholder.
3. Decide `error` separately: the Today card and Library proceed with an empty set so
   browsing still works; the mini player and Continue card stay hidden unless `ready`.
4. Gate the whole live catalog on one flag when several inputs must be ready together
   (`liveCatalogReady` in the Library), so real and sample entries never mix.

## Example

From `app/(tabs)/index.tsx`:

```tsx
  // Wait for the played-set subscription to leave the loading state
  // before computing — an empty-set fallback during load would let
  // pickTodayCardData surface stale lessons on cold start. If the
  // reflections query errors, we degrade gracefully with an empty set
  // rather than disabling the Today CTA entirely.
  const todayCard = useMemo(() => {
    if (
      coursesResult.status !== 'ready' ||
      meditationsResult.status !== 'ready' ||
      playedResult.status === 'loading'
    ) {
      return undefined;
    }
    return pickTodayCardData(coursesResult.data, meditationsById, playedLessonIds);
  }, [coursesResult, meditationsResult, meditationsById, playedResult, playedLessonIds]);
```

From `src/playback/MiniPlayerHost.tsx`:

```tsx
  if (!hasHydrated || !nowPlaying) return null;
  // Wait for the reflections subscription before deciding whether to
  // show the pill — otherwise the empty-set fallback briefly resurrects
  // a completed lesson on cold start.
  if (played.status !== 'ready') return null;
  if (played.data.has(nowPlaying.lessonId)) return null;
```

## Files Using This Pattern

The guarded sites:

- `app/(tabs)/index.tsx` — Today card and Continue card.
- `app/(tabs)/library.tsx` — `liveCatalogReady` and the now-playing strip.
- `src/playback/MiniPlayerHost.tsx` — mini player visibility.

One site still reads the set with the empty fallback and no loading check:

- `app/course/[id].tsx` — lesson statuses are computed from an empty set until the
  subscription delivers.

The Shanks Awareness Training app reads the same shared set:

- `apps/shanks-awareness/app/(tabs)/library.tsx` (repo-root path) — computes course locks
  and lesson statuses from an empty set and renders the course list while the played set is
  still loading. Its only guard, `locks[index] || played.status !== 'ready'`, draws every
  course locked until the set is ready. Its Today and course screens wait for
  `played.status === 'ready'`.

## Related

- [Decision: Reflections as the Completion Signal](../../decisions/009-reflection-as-completion.md)
- [Feature: Today's Practice](../../intent/feature-todays-practice.md)
- [Feature: Meditation Library](../../intent/feature-meditation-library.md)
- [Feature: Persistent Mini Player](../../intent/feature-mini-player.md)
- [Pattern: Async Result Hook](../patterns/async-result-hook.md)
- [Feature: Library and Courses](../../../../shanks-awareness/context/intent/feature-library-and-courses.md)
  — Shanks mesh

## Status

- **Created**: 2026-09-23 (Phase: Intent)
- **Status**: Active
- **Note**: Documented from existing implementation
