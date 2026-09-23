# Pattern: Versioned Persisted Store Slice

## Description

The playback store persists a small, named slice of its state to AsyncStorage through
Zustand's `persist` middleware, under a version number. On rehydrate from an older version,
one migrator validates and normalises every persisted field, dropping or defaulting
malformed values instead of throwing, so an old or corrupt slot degrades to "no session".
Live state is never persisted.

## When to Use

- Adding a field that must survive an app restart (resume position, session identity).
- Changing the shape of a persisted field.
- Not for live session state (`playbackState`, `isPlaying`, `progress`, ambient flags), which
  must start fresh on launch.

## Pattern

1. List the persisted fields explicitly in `partialize`.
2. Bump `version` whenever the persisted shape changes.
3. Write one pure migrator per field (`migrateNowPlaying`, `migrateLastProgressByLesson`) that
   accepts `unknown`, validates types, clamps numbers and falls back to a safe default; compose
   them in `migratePlaybackState`.
4. Keep migrators deterministic: a new field without a value gets an empty default (the
   session id backfills to `''`), and the runtime code handles that default.
5. Track hydration with `hasHydrated`, set in `onRehydrateStorage`, and make readers wait for
   it (`selectHasActiveSession`, `ensureStoreHydrated`).

## Example

From `src/playback/store.ts`:

```ts
    {
      name: 'bo-playback-store',
      version: 5,
      storage: createJSONStorage(() => AsyncStorage),
      onRehydrateStorage: () => (state) => {
        if (state) {
          state.setHasHydrated(true);
        } else {
          usePlaybackStore.setState({ hasHydrated: true });
        }
      },
      migrate: migratePlaybackState,
      partialize: (state) => ({
        nowPlaying: state.nowPlaying,
        lastProgress: state.lastProgress,
        lastProgressByLesson: state.lastProgressByLesson,
      }),
    },
```

From `src/playback/utils/migrateNowPlaying.ts`:

```ts
  return {
    lessonId: snapshot.lessonId,
    title: snapshot.title,
    meta: snapshot.meta,
    coverKind: safeCoverKind(snapshot.coverKind),
    totalSeconds:
      typeof snapshot.totalSeconds === 'number' && Number.isFinite(snapshot.totalSeconds)
        ? snapshot.totalSeconds
        : 0,
    // Deterministic backfill — no randomness in a pure migrator. Keep an
    // existing id, else empty. The manager generates a fresh id at load.
    clientSessionId: typeof snapshot.clientSessionId === 'string' ? snapshot.clientSessionId : '',
  };
```

## Files Using This Pattern

- `src/playback/store.ts` — the `persist` config: name `bo-playback-store`, version 5.
- `src/playback/utils/migratePlaybackState.ts` — the top-level migrator, which also moves a
  legacy top-level `lastProgress` into the per-lesson map.
- `src/playback/utils/migrateNowPlaying.ts` — snapshot validation, cover-kind fallback and
  the `clientSessionId` backfill.
- `src/playback/utils/migrateLastProgressByLesson.ts` — per-lesson map clean-up.
- `src/playback/store.test.ts` — tests the migrators.
- `src/navigation/useSessionLifecycle.ts` — skips a backfilled empty session id.

## Related

- [Decision: Playback Manager Singleton and Persisted Resume State](../../decisions/007-playback-manager-singleton.md)
- [Decision: Idempotent Session Records](../../decisions/010-idempotent-session-records.md)
- [Feature: Guided Session Playback](../../intent/feature-guided-session-playback.md)
- [Pattern: Named Store Selectors](named-store-selectors.md)

## Status

- **Created**: 2026-09-23 (Phase: Intent)
- **Status**: Active
- **Note**: Documented from existing implementation
