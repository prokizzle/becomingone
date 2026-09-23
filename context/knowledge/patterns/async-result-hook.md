# Pattern: Async Result Hook

## Description

Every data hook returns one tri-state value, `Async<T>`: `loading`, `ready` with data, or
`error` with an `Error`. The hook runs its read inside an effect, guards every state update
with a `cancelled` flag, and never throws or returns `null` for "not yet". Callers branch on
`status` and never juggle separate `isLoading` and `error` fields.

## When to Use

- Any hook that reads catalog data, reflections or other remote state for a screen.
- Subscriptions as well as one-shot reads: the subscription hooks set `ready` on each
  snapshot and `error` from the listener's error callback.
- Not for playback state, which lives in the Zustand store.

## Pattern

1. Start state at `loading()` (from `src/firebase/asyncResult`).
2. In `useEffect`, declare `let cancelled = false` and start an async IIFE.
3. Branch on `USE_SUPABASE` if the read has a Supabase sibling
   ([Pattern: Flag-Branched Backend Entry Point](flag-branched-entry-point.md)).
4. After every `await`, return early if `cancelled`.
5. On success call `setResult(ready(data))`; in `catch`, `setResult(failed(err))` unless
   cancelled.
6. The cleanup sets `cancelled = true` and removes any listener. For subscriptions, tear down
   a listener that finished attaching after cleanup already ran.
7. Callers derive view data in `useMemo` keyed on the result and decide explicitly what
   `loading` and `error` mean for them.

## Example

From `src/firebase/asyncResult/types.ts`:

```ts
// Tri-state async result type used by every Firestore hook in this
// directory so callers can render skeleton / data / error without
// inventing per-call-site loading semantics.

export type Async<T> =
  | { status: 'loading'; data?: undefined; error?: undefined }
  | { status: 'ready'; data: T; error?: undefined }
  | { status: 'error'; data?: undefined; error: Error };
```

From `src/firebase/useMeditations.ts`:

```ts
  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        if (USE_SUPABASE) {
          const meditations = await listMeditations();
          if (cancelled) return;
          setResult(ready(meditations));
          return;
        }
        await ensureAnonymousAuth();
        const snap = await getDocs(meditationsCollection());
        if (cancelled) return;
        const meditations = snap.docs.map((doc) => ({
          ...(doc.data() as Meditation),
          id: doc.id,
        }));
        setResult(ready(meditations));
      } catch (err) {
        if (!cancelled) setResult(failed(err));
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);
```

## Files Using This Pattern

- `src/firebase/asyncResult/` — `Async<T>` and the `loading`, `ready`, `failed` constructors.
- `src/firebase/useMeditations.ts` — every meditation, one-shot.
- `src/firebase/useCourses.ts` — every course, one-shot.
- `src/firebase/useSingleMeditations.ts` — meditations in no course, filtered client-side.
- `src/firebase/useCourseDetail.ts` — one course and its meditations in order.
- `src/firebase/useMeditationDetail.ts` — one meditation and its chunks.
- `src/firebase/usePlayedLessonIds.ts` — live set of reflected lesson ids.
- `src/firebase/useRecentReflections.ts` — live newest-first reflections.
- `app/(tabs)/index.tsx`, `app/(tabs)/library.tsx`, `app/course/[id].tsx` — callers that
  branch on `status`.

## Related

- [Decision: Firebase by Default, Supabase Behind a Flag](../../decisions/002-firebase-default-supabase-flag.md)
- [Decision: Reflections as the Completion Signal](../../decisions/009-reflection-as-completion.md)
- [Decision: Thin Routes and Presentational Screens](../../decisions/016-thin-routes-presentational-screens.md)
- [Feature: Today's Practice](../../intent/feature-todays-practice.md)
- [Feature: Meditation Library](../../intent/feature-meditation-library.md)
- [Feature: Course Progression](../../intent/feature-course-progression.md)
- [Feature: Reflection History](../../intent/feature-reflection-history.md)
- [Pattern: Flag-Branched Backend Entry Point](flag-branched-entry-point.md)
- [Pattern: Playback Manager Outside the React Tree](out-of-tree-playback-manager.md)
- [Pattern: Route Container and Presentational Screen](route-container-presentational-screen.md)
- [Pattern: Subscribe-Then-Seed Realtime Feed](subscribe-then-seed-realtime.md)
- [Anti-pattern: Treating a Loading Played Set as Empty](../anti-patterns/loading-as-empty-played-set.md)

## Status

- **Created**: 2026-09-23 (Phase: Intent)
- **Status**: Active
- **Note**: Documented from existing implementation
