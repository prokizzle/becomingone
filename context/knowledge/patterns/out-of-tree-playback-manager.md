# Pattern: Playback Manager Outside the React Tree

## Description

A plain class instance, created once at module load, owns a long-lived native resource
(the audio engine). React code never constructs or tears it down. The instance pushes its
state into a Zustand store that components subscribe to, and components call its methods to
act. Routes bind to whatever the manager already holds instead of owning it, so the resource
survives navigation.

## When to Use

- A resource must outlive the screen that started it: audio that keeps playing when the
  player closes, listeners that must fire whichever screen is showing.
- Several surfaces (player, mini player, Continue card) control or display the same
  resource.
- Not for per-screen data, which belongs in hooks
  ([Pattern: Async Result Hook](async-result-hook.md)).

## Pattern

1. Write the owner as a class with private fields, and export one instance:
   `export const playbackManager = new PlaybackManager();`.
2. Attach the native event listeners lazily, once, on first use.
3. Mirror native events into the store with `usePlaybackStore.setState`, so components
   re-render through selectors
   ([Pattern: Named Store Selectors](named-store-selectors.md)).
4. Make binding idempotent: `loadSession` for a lesson already loaded and playable only
   refreshes the snapshot.
5. Route effects call the manager but return no cleanup that stops it.
6. Expose app-wide events through a listener set (`addFinishedListener`) that a root-level
   hook subscribes to, and isolate listener errors so one failing subscriber does not stop
   the rest.

## Example

From `src/playback/manager.ts`:

```ts
// PlaybackManager — module-level singleton that owns the SDK lifecycle.
//
// Before this file existed, the Player route owned `prepare()` /
// subscriptions via the usePlayback hook, and the route's cleanup tore
// down the SDK on dismiss. Audio died when the user closed the player.
//
// Lifting the SDK out of the React tree means audio survives navigation:
// the Player route just *binds* to whatever the manager is currently
// playing, the Library MiniPlayer can pause without reopening the
// player, and the Home Continue row is a re-bind point, not a re-mount.
// ...
export const playbackManager = new PlaybackManager();
```

From `src/playback/PlayerRoute.tsx`:

```tsx
  // Bind the route to whatever lesson it's pointing at. The manager
  // no-ops if the SDK already has this lessonId loaded — relaunches +
  // re-opens via MiniPlayer reuse the same engine state.
  useEffect(() => {
    playbackLog('info', 'loadSession gate', { hasId: !!id, hasLesson: !!lesson, specs: chunkSpecs.length });
    if (!id || !lesson || chunkSpecs.length === 0) return;
    void playbackManager.loadSession({
      lessonId: lesson.id,
      snapshot: {
        lessonId: lesson.id,
        title: lesson.title,
        meta: `${lesson.author}${lesson.course ? ` · ${lesson.course}` : ''}`,
        coverKind: lesson.coverKind,
        totalSeconds: lesson.totalSeconds,
      },
      chunks: chunkSpecs,
      targetDurationMs,
      metadata: sessionMetadata,
    });
    // NB: no cleanup. Audio survives this route unmounting so the user
    // can keep listening while browsing Library / Home.
  }, [id, lesson, chunkSpecs, targetDurationMs, sessionMetadata]);
```

## Files Using This Pattern

- `src/playback/manager.ts` — the `PlaybackManager` class and its single instance.
- `src/playback/store.ts` — the store the manager writes.
- `src/playback/PlayerRoute.tsx` — binds the player route to the manager.
- `src/playback/MiniPlayerHost.tsx` — toggles playback through the manager, or opens the
  player when another lesson is loaded.
- `src/navigation/useSessionLifecycle.ts` — subscribes to finished events from the root
  layout.
- `apps/shanks-awareness/app/_layout.tsx` and `apps/shanks-awareness/src/Player.tsx`
  (repo-root paths) — the Shanks app uses the same instance.

## Related

- [Decision: Playback Manager Singleton and Persisted Resume State](../../decisions/007-playback-manager-singleton.md)
- [Feature: Guided Session Playback](../../intent/feature-guided-session-playback.md)
- [Feature: Ambient Soundscape](../../intent/feature-ambient-soundscape.md)
- [Feature: Persistent Mini Player](../../intent/feature-mini-player.md)
- [Pattern: Named Store Selectors](named-store-selectors.md)
- [Pattern: Generation Counter for Superseded Async Work](generation-counter.md)
- [Pattern: Claim and Release Navigation Guard](claim-release-navigation-guard.md)
- [Anti-pattern: Route-Owned Audio Lifecycle](../anti-patterns/route-owned-audio-lifecycle.md)

## Status

- **Created**: 2026-09-23 (Phase: Intent)
- **Status**: Active
- **Note**: Documented from existing implementation
