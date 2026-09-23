# Feature: Meditation Library

## What

The Library tab lists every course under "Begin Here" and every meditation that is not
part of a course under "Single Meditations". Courses appear in the order the content team
set, each with its lesson count and how many lessons the person has completed. Courses
unlock one at a time: each course after the first stays locked until every lesson in the
course before it has been reflected on. A row of theme chips filters both lists, and a
single meditation can be played straight from its card.

## Why

A library gives people a choice on days when the suggested lesson is not what they need,
while the ordering and locks keep newcomers on the foundational material first. Single
meditations cover moments that call for one practice rather than a course.

## Acceptance Criteria

- [x] Courses are ordered by their curated position first and by publish date when two
      positions match; courses without a position come last.
- [x] Each course row shows its lesson count and the number of lessons the person has
      completed.
- [x] The first course is always open; each later course is locked until the previous
      course is fully completed, and a course with no lessons never blocks the next one.
- [x] A locked course is dimmed, announces that the previous course must be completed, and
      cannot be opened.
- [x] Meditations that belong to no course appear as single meditations with their length
      in minutes, and open the player directly.
- [x] Theme chips (All, Grounding, Parts Work, Protectors, Self Energy, Softening,
      Integration) filter courses and singles together.
- [x] Live content replaces the list only once courses, meditations, singles and the
      person's completion record have all loaded, so real and example entries never mix.
- [x] Until then, the screen shows a fixed example catalog; when the live catalog has no
      courses, the course list shows the example courses.
- [x] The list leaves room at the bottom while the mini player is showing.
- [x] The search button is visible but does nothing yet.

## Related

- [Project Intent](project-intent.md)
- [Feature: Course Progression](feature-course-progression.md)
- [Decision: Firebase by Default, Supabase Behind a Flag](../decisions/002-firebase-default-supabase-flag.md)
- [Decision: Catalog Selection by Explicit Table Map](../decisions/003-catalog-table-map.md)
- [Decision: Reflections as the Completion Signal](../decisions/009-reflection-as-completion.md)
- [Decision: Thin Routes and Presentational Screens](../decisions/016-thin-routes-presentational-screens.md)
- [Pattern: Async Result Hook](../knowledge/patterns/async-result-hook.md)
- [Pattern: Route Container and Presentational Screen](../knowledge/patterns/route-container-presentational-screen.md)
- [Pattern: Pure TypeScript Helper Module](../knowledge/patterns/pure-typescript-helper.md)
- [Anti-pattern: Treating a Loading Played Set as Empty](../knowledge/anti-patterns/loading-as-empty-played-set.md)

## Status

- **Created**: 2026-09-23 (Phase: Intent)
- **Status**: Active
- **Note**: Documented from existing implementation
