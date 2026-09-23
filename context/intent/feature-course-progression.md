# Feature: Course Progression

## What

Opening a course shows its title, total lesson count and total minutes, a description,
a progress summary and the ordered list of lessons. Each lesson is marked done, up next or
locked. Lessons the person has reflected on are done; the first lesson not yet reflected on
is up next; every lesson after it is locked. Tapping a lesson that is done or up next opens
the player.

## Why

A course is a path with a beginning and an end. Showing where the person is on that path,
and holding later lessons back until the earlier ones are complete, keeps the practices in
the order they were written to be heard, while leaving finished lessons open for a replay.

## Acceptance Criteria

- [x] Lessons appear in the course's own order.
- [x] Each lesson shows its title and its length in whole minutes, never less than one.
- [x] Lessons the person has reflected on are marked done.
- [x] Exactly one lesson, the first not yet reflected on, is marked up next.
- [x] Every lesson after the up-next lesson is locked and cannot be opened.
- [x] Done and up-next lessons open the player for that lesson.
- [x] The course header shows the total number of lessons and the total minutes.
- [x] A course without a description shows a short default description.
- [x] Lessons that are missing from the catalog are left out rather than causing an error.
- [x] While the course is loading, or when it has no playable lessons, the screen shows a
      fixed example course.

## Related

- [Project Intent](project-intent.md)
- [Feature: Meditation Library](feature-meditation-library.md)
- [Decision: Reflections as the Completion Signal](../decisions/009-reflection-as-completion.md)
- [Decision: Thin Routes and Presentational Screens](../decisions/016-thin-routes-presentational-screens.md)
- [Pattern: Async Result Hook](../knowledge/patterns/async-result-hook.md)
- [Pattern: Pure TypeScript Helper Module](../knowledge/patterns/pure-typescript-helper.md)

## Status

- **Created**: 2026-09-23 (Phase: Intent)
- **Status**: Active
- **Note**: Documented from existing implementation
