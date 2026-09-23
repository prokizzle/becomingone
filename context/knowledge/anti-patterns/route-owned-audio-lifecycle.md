# Anti-Pattern: Route-Owned Audio Lifecycle

## Description

A route component owns the native audio session: a hook inside the player route calls
`prepare()`, attaches the event subscriptions, and stops the engine in its effect cleanup.
The audio then lives exactly as long as the route stays mounted.

BecomingOne shipped this shape before `src/playback/manager.ts` existed. The file's header
records it: "the Player route owned `prepare()` / subscriptions via the usePlayback hook,
and the route's cleanup tore down the SDK on dismiss. Audio died when the user closed the
player."

## Why It Is Wrong

- Closing the player modal unmounts the route, and the cleanup stops a meditation the person
  meant to keep hearing.
- No other surface can control the session: the mini player cannot pause it and the Continue
  card cannot resume it without remounting the player and preparing the audio again.
- Event listeners registered by the route vanish with it, so a natural finish that happens
  while the person is on another tab has nobody to open the reflection sheet.
- The invariant list in `.claude/agents/playback-invariants-reviewer.md` treats it as a
  blocking regression: "No React component owns or constructs it. Route files bind via
  Zustand, never call `prepare()`/`stop()` directly on the manager from JSX."

## Pattern

What to do instead:

1. Keep the engine in the module-level `playbackManager`
   ([Pattern: Playback Manager Outside the React Tree](../patterns/out-of-tree-playback-manager.md)).
2. In the route, call `playbackManager.loadSession()` from an effect with no cleanup, and let
   the manager skip re-preparing a lesson that is already loaded.
3. Subscribe to app-wide playback events from the root layout (`useSessionLifecycle`), not
   from a screen.
4. End a session only on an explicit action (`End session` calls `playbackManager.stop()`).

## Example

The manager's header, which records the incident, and the route effect that replaced the
route-owned lifecycle, with its deliberate lack of cleanup, are quoted in
[Pattern: Playback Manager Outside the React Tree](../patterns/out-of-tree-playback-manager.md).
The mini player shows the other half of the fix: a surface outside the player route
controls the running session through the manager instead of remounting the player.

From `src/playback/MiniPlayerHost.tsx`:

```tsx
  const onTogglePlay = useCallback(() => {
    if (!lessonId) return;
    if (playbackManager.currentLesson === lessonId) {
      void playbackManager.toggle();
    } else {
      router.push(`/player/${lessonId}`);
    }
  }, [lessonId, router]);
```

## Files Using This Pattern

No file uses the anti-pattern today. These files hold the fix and the rule:

- `src/playback/manager.ts` — the header that records the incident.
- `src/playback/PlayerRoute.tsx` — the binding effect without cleanup.
- `src/playback/MiniPlayerHost.tsx` — pauses and resumes through the manager.
- `src/navigation/useSessionLifecycle.ts` — the root-level finished listener.
- `.claude/agents/playback-invariants-reviewer.md` — invariant 1.

## Related

- [Decision: Playback Manager Singleton and Persisted Resume State](../../decisions/007-playback-manager-singleton.md)
- [Feature: Guided Session Playback](../../intent/feature-guided-session-playback.md)
- [Pattern: Playback Manager Outside the React Tree](../patterns/out-of-tree-playback-manager.md)

## Status

- **Created**: 2026-09-23 (Phase: Intent)
- **Status**: Active
- **Note**: Documented from existing implementation
