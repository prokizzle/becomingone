# Decision: Thin Routes and Presentational Screens

## Context

The app uses expo-router with typed routes, so every screen has a file under `app/`. Screens
need data from Firebase or Supabase, state from the playback store, and callbacks into the
playback manager and router. Component rendering cannot run under Jest in this app
(`jest.setup.ts`), so logic inside a component is logic without tests.

## Decision

Route files under `app/` fetch data, compute view models and pass callbacks; the screen
components in `src/screens/` only render props.

- Each route reads hooks (`useCourses`, `useMeditations`, `usePlayedLessonIdsCtx`,
  `useRecentReflections`, store selectors) and maps domain models to the screen's own props
  types (`LibraryCourse`, `CourseData`, `HomeTodayPractice`, `Reflection`).
- Screens own only local UI state, such as the Library theme filter or the reflection draft.
  They import no Firebase or Supabase module and never call the playback manager. The one
  import from `src/playback/` is in `Scrubber.tsx`: the pure `clampProgress` and
  `formatClock` helpers, whose home is `src/playback/utils/`, imported through the
  re-export in `src/playback/store.ts`. Importing `Scrubber` therefore also loads the store
  module, which creates the persisted Zustand store.
- Each screen is split into sub-components under `src/screens/<screen>/`, each with its own
  `StyleSheet`, and a pure data module (`partsData.ts`, `libraryFilters.ts`,
  `reflectionMoods.ts`, `onboarding/*Data.ts`) with a test.
- When a prop is missing, many screens render built-in sample content from the design
  handoff: `Library` (`COURSES`, `SINGLES`), `Course` (`FOUNDATIONS`), `Player`
  (`LESSON_FALLBACK`), `You` (`RECENT_REFLECTIONS`, `STATS`, calendar), `Parts`
  (`SAMPLE_PARTS`) and `Dialogue` (`SAMPLE_THREAD`).
- `app/player/[id].tsx` re-exports the shared `PlayerRoute`, which takes the presentational
  player as a `PlayerView` prop.

## Rationale

`AGENTS.md` ("Screen pattern") records the reason: "Routes handle data fetching and side
effects, then pass everything down. This keeps screens testable without mocking Firebase or
the audio SDK." `CLAUDE.md` lists it under key patterns: "Screens are presentational — they
receive data/functions as props and own no side effects."

The sample fallbacks are not explained as a policy. The comments on them call them design
data that real lookups replace later ("Static Foundations data per design. Real lookup wires
later via course id.").

## Alternatives Considered

Alternatives not documented in existing codebase.

## Outcomes

Because screens take a presentational contract, Shanks Awareness Training could supply its
own `PlayerView` to the shared `PlayerRoute`. The same fallbacks mean a screen whose data
fails to load shows sample content rather than an error.

## Related

- [Project Intent](../intent/project-intent.md)
- [Feature: Onboarding Introduction](../intent/feature-onboarding-introduction.md)
- [Feature: Today's Practice](../intent/feature-todays-practice.md)
- [Feature: Meditation Library](../intent/feature-meditation-library.md)
- [Feature: Course Progression](../intent/feature-course-progression.md)
- [Feature: Parts Explorer Preview](../intent/feature-parts-preview.md)
- [Decision: Testing Strategy](011-testing-strategy.md)
- [Decision: In-House Design Tokens and Primitives](017-design-tokens-primitives.md)
- [Decision: BecomingOne Source as the Shared Engine for Shanks](018-shared-engine-for-shanks.md)
- [Pattern: Route Container and Presentational Screen](../knowledge/patterns/route-container-presentational-screen.md)
- [Pattern: Async Result Hook](../knowledge/patterns/async-result-hook.md)
- [Pattern: Injected Player View](../../../shanks-awareness/context/knowledge/patterns/injected-player-view.md)
  — Shanks mesh.

## Status

- **Created**: 2026-09-23 (Phase: Intent)
- **Status**: Accepted
- **Note**: Documented from existing implementation
