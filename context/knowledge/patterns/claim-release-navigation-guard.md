# Pattern: Claim and Release Navigation Guard

## Description

A module-level boolean guards a navigation that more than one caller may trigger at nearly
the same moment. A caller must `claim` the flag before pushing the route and skips the push
if the flag is already held. The flag is reset when the pathname leaves the guarded route,
and force-released if the push throws, so it can never stay stuck.

## When to Use

- A route can be opened both by an event listener outside React and by a user tap, and two
  opens would stack duplicate screens.
- The event can fire more than once (the native `finished` event can repeat across
  remounts).

## Pattern

1. Keep one `let inFlight = false` in a plain module with no React imports.
2. `claim()` returns `false` if already held; otherwise sets it and returns `true`.
3. Every caller that navigates calls `claim()` first and does nothing on `false`.
4. A pathname effect in the root layout calls `reset(pathname)`, which clears the flag once the
   pathname is no longer the guarded route.
5. Wrap the push in `try`/`catch` and call `release()` if it throws, since the pathname
   effect will never see the route.

## Example

From `src/navigation/reflectionGuard.ts`:

```ts
let reflectionNavigationInFlight = false;

export function claimReflectionNavigation(): boolean {
  if (reflectionNavigationInFlight) return false;
  reflectionNavigationInFlight = true;
  return true;
}

export function resetReflectionNavigation(pathname: string): void {
  if (!pathname.startsWith('/reflection/')) {
    reflectionNavigationInFlight = false;
  }
}

/**
 * Force-release the claim when a navigation attempt fails before the
 * pathname effect ever sees /reflection/. Without this, a failed
 * router.push leaves the flag stuck and every subsequent attempt is
 * blocked.
 */
export function releaseReflectionNavigation(): void {
  reflectionNavigationInFlight = false;
}
```

From `src/navigation/useSessionLifecycle.ts`:

```ts
  useEffect(() => {
    pathnameRef.current = pathname;
    resetReflectionNavigation(pathname);
  }, [pathname]);
      // ...
      if (lessonId && claimReflectionNavigation()) {
        const shouldPopPlayer = pathnameRef.current.startsWith('/player/');
        router.push({
          pathname: '/reflection/[lessonId]',
          params: { lessonId, popPlayer: shouldPopPlayer ? 'true' : 'false' },
        });
      }
```

From `src/playback/PlayerRoute.tsx`:

```tsx
  const openReflection = () => {
    if (!claimReflectionNavigation()) return;
    try {
      router.push(`/reflection/${id}`);
    } catch (err) {
      // router.push doesn't normally throw, but if it does the global
      // guard would otherwise stay claimed permanently and block every
      // subsequent reflection open.
      releaseReflectionNavigation();
      throw err;
    }
  };
```

## Files Using This Pattern

- `src/navigation/reflectionGuard.ts` — the flag and its `claim`, `reset`, `release`
  functions.
- `src/navigation/useSessionLifecycle.ts` — resets on pathname change and claims before the
  automatic push on a natural finish.
- `src/playback/PlayerRoute.tsx` — claims before the manual push from the player's more
  button, releasing on a thrown push.
- `src/navigation/reflectionGuard.test.ts` — tests the claim and reset rules.

## Related

- [Decision: Playback Manager Singleton and Persisted Resume State](../../decisions/007-playback-manager-singleton.md)
- [Feature: Post-Session Reflection](../../intent/feature-session-reflection.md)
- [Pattern: Playback Manager Outside the React Tree](out-of-tree-playback-manager.md)

## Status

- **Created**: 2026-09-23 (Phase: Intent)
- **Status**: Active
- **Note**: Documented from existing implementation
