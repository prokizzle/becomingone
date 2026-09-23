# Pattern: Named Store Selectors

## Description

Components read the playback store through named selector functions in
`src/playback/selectors.ts`. The one exception is `PlayerRoute`, which reads `playbackState`
with an inline selector (`s => s.playbackState`) although `selectPlaybackState` exists. Atomic selectors return one field. Derived selectors combine
atomic ones with `reselect`'s `createSelector`, so an object or string built from several
fields is recomputed only when an input changes. Every selector is typed against the full
store state, so a renamed field is a compile error rather than a silent `undefined`.

## When to Use

- Any component or route that reads `usePlaybackStore`.
- Any value derived from more than one store field, or formatted from one (remaining time,
  session meta line, "has an active session").
- Not for writes: the playback manager writes with `usePlaybackStore.setState`.

## Pattern

1. Add an atomic selector per field: `(s: PlaybackStoreState) => s.field`.
2. Build derived values with `createSelector([inputs…], combine)`, composing atomic and other
   derived selectors.
3. Put guards that several surfaces share into a derived selector
   (`selectHasActiveSession` is "hydrated and has a snapshot").
4. In components, call `usePlaybackStore(selectX)`, one selector per value.
5. Keep formatting helpers (`remainingLabel`, `formatClock`) pure in `src/playback/utils/` so
   selectors and screens share them.

## Example

From `src/playback/selectors.ts`:

```ts
export const selectHasActiveSession = createSelector(
  [selectHasHydrated, selectNowPlaying],
  (hydrated, nowPlaying): boolean => hydrated && nowPlaying !== null,
);
// ...
export const selectSessionMeta = createSelector(
  [selectNowPlaying, selectLastProgress, selectTotalSeconds],
  (nowPlaying, lastProgress, totalSeconds): string => {
    if (!nowPlaying) return '';
    if (lastProgress > 0 && totalSeconds > 0) {
      return `${nowPlaying.meta} · ${remainingLabel(lastProgress, totalSeconds)}`;
    }
    return nowPlaying.meta;
  },
);
```

From `app/(tabs)/index.tsx`:

```tsx
  const nowPlaying = usePlaybackStore(selectNowPlaying);
  // `selectHasActiveSession` composes hydrated + nowPlaying so each
  // surface doesn't have to repeat that guard separately.
  const hasActiveSession = usePlaybackStore(selectHasActiveSession);
  // `selectSessionMeta` composes nowPlaying.meta + remainingLabel;
  // re-runs only when either slice changes, not on every render.
  const sessionMeta = usePlaybackStore(selectSessionMeta);
```

## Files Using This Pattern

- `src/playback/selectors.ts` — the atomic and derived selectors.
- `src/playback/selectors.test.ts` — tests the derived selectors.
- `app/(tabs)/index.tsx` — Continue card and mini player spacing.
- `app/(tabs)/library.tsx` — the Library's now-playing strip.
- `src/playback/MiniPlayerHost.tsx` — the mini player's visibility and play state.
- `src/playback/PlayerRoute.tsx` — play state, progress and ambient availability; its
  `playbackState` read is inline, not through `selectPlaybackState`.

## Related

- [Decision: Playback Manager Singleton and Persisted Resume State](../../decisions/007-playback-manager-singleton.md)
- [Feature: Today's Practice](../../intent/feature-todays-practice.md)
- [Feature: Persistent Mini Player](../../intent/feature-mini-player.md)
- [Pattern: Playback Manager Outside the React Tree](out-of-tree-playback-manager.md)
- [Pattern: Versioned Persisted Store Slice](versioned-persisted-slice.md)

## Status

- **Created**: 2026-09-23 (Phase: Intent)
- **Status**: Active
- **Note**: Documented from existing implementation
