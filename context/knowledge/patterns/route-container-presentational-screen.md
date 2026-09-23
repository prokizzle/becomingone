# Pattern: Route Container and Presentational Screen

## Description

Each expo-router route file is a container: it reads hooks and the playback store, maps
domain models into a view-model type that the screen exports, and passes data and callbacks
down. The matching component in `src/screens/` is presentational: it renders props, holds
only local UI state, and has defaults that render design sample content when data is absent.

## When to Use

- Every new route under `app/`.
- Any time a screen would otherwise import a data hook, the playback manager or the router.

## Pattern

1. In `src/screens/<Screen>.tsx`, export the screen and its prop types (`Reflection`,
   `LibraryCourse`, `CourseData`, `HomeTodayPractice`), with every callback optional.
2. Split the screen into sub-components under `src/screens/<screen>/`, each with its own
   `StyleSheet`, and keep its data and rules in a pure `*Data.ts` or helper file with a test.
3. In `app/<route>.tsx`, call hooks, build the view model in `useMemo`, and pass `undefined`
   while data is not ready.
4. Wire navigation and side effects in the route (`router.push`, `saveReflection`,
   `playbackManager`), never in the screen.
5. For a screen another app reuses, make the route itself configurable instead
   (`PlayerRoute` takes a `PlayerView` component).

## Example

From `app/(tabs)/you.tsx`:

```tsx
export default function YouRoute() {
  const reflectionsResult = useRecentReflections(5);

  const reflections = useMemo<readonly Reflection[] | undefined>(() => {
    if (reflectionsResult.status !== 'ready') return undefined;
    return reflectionsResult.data.map(recordToDisplay);
  }, [reflectionsResult]);

  return <You recentReflections={reflections} onOpenSettings={() => router.push('/settings')} />;
}
```

From `src/screens/You.tsx`:

```tsx
export function You({
  recentReflections,
  displayName = 'Susanna',
  joinedSince = 'March',
  totalSessions = 21,
  onOpenSettings,
  onAdd,
  onOpenReflection,
}: YouProps) {
  const insets = useSafeAreaInsets();
  const reflections = recentReflections ?? RECENT_REFLECTIONS;
```

## Files Using This Pattern

- `app/(tabs)/index.tsx` and `src/screens/Home.tsx` — Today.
- `app/(tabs)/library.tsx` and `src/screens/Library.tsx` — Library.
- `app/(tabs)/you.tsx` and `src/screens/You.tsx` — You.
- `app/(tabs)/parts.tsx` and `src/screens/Parts.tsx` — Parts.
- `app/course/[id].tsx` and `src/screens/Course.tsx` — course detail.
- `app/reflection/[lessonId].tsx` and `src/screens/Reflection.tsx` — reflection sheet.
- `app/dialogue/[partId].tsx` and `src/screens/Dialogue.tsx` — part dialogue.
- `app/onboarding/*.tsx` and `src/screens/onboarding/*.tsx` — onboarding steps.
- `app/player/[id].tsx`, `src/playback/PlayerRoute.tsx` and `src/screens/Player.tsx` — the
  player, with the container shared with Shanks.

## Related

- [Decision: Thin Routes and Presentational Screens](../../decisions/016-thin-routes-presentational-screens.md)
- [Decision: Testing Strategy](../../decisions/011-testing-strategy.md)
- [Feature: Onboarding Introduction](../../intent/feature-onboarding-introduction.md)
- [Feature: Meditation Library](../../intent/feature-meditation-library.md)
- [Feature: Parts Explorer Preview](../../intent/feature-parts-preview.md)
- [Pattern: Async Result Hook](async-result-hook.md)
- [Pattern: Pure TypeScript Helper Module](pure-typescript-helper.md)
- [Pattern: Injected Player View](../../../../shanks-awareness/context/knowledge/patterns/injected-player-view.md)
  — the Shanks view injected into the shared container (Shanks mesh).

## Status

- **Created**: 2026-09-23 (Phase: Intent)
- **Status**: Active
- **Note**: Documented from existing implementation
