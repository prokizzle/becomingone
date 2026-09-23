# Feature: Today's Practice

## What

The Today tab is the daily entry point. It greets the person by time of day, suggests one
practice for today, and, when a session was started but not reflected on, offers a card to
continue it. The suggested practice is the first lesson the person has not yet reflected
on, walking the courses in their curated order. The card shows the lesson's title, length,
course, position in the course and how many lessons of that course are done.

## Why

Choosing what to listen to is a small decision that is easy to put off. One clear
suggestion, placed where the person lands, removes that decision and keeps them moving
through the courses in the intended order. The continue card lets someone pick up an
interrupted session instead of starting over.

## Acceptance Criteria

- [x] The greeting changes with the time of day: morning before noon, afternoon until
      5 pm, evening after that.
- [x] Today's practice is the first lesson, in course order, that the person has not
      reflected on.
- [x] When every lesson has been reflected on, today's practice falls back to the first
      lesson of the first course.
- [x] The card shows the lesson title, its length in minutes, the course title, the
      lesson's position in the course and the course's completed count.
- [x] The begin button stays unavailable until the catalog has loaded and a real lesson
      has been chosen.
- [x] The suggestion is not computed until the person's reflections have loaded, so a
      finished lesson is never briefly suggested on launch; if the reflections cannot be
      loaded, the suggestion still appears.
- [x] A continue card appears for the last lesson the person started, including one from
      before the app was closed, and disappears once they have reflected on that lesson.
- [x] The continue card shows the time left when the person had made progress, and
      tapping it reopens the player for that lesson.
- [x] The day counter always reads day 1, and the "From your system" note is fixed text.
- [x] The settings and profile buttons on this screen do nothing yet.

## Related

- [Project Intent](project-intent.md)
- [Feature: Guided Session Playback](feature-guided-session-playback.md)
- [Decision: Playback Manager Singleton and Persisted Resume State](../decisions/007-playback-manager-singleton.md)
- [Decision: Reflections as the Completion Signal](../decisions/009-reflection-as-completion.md)
- [Decision: Thin Routes and Presentational Screens](../decisions/016-thin-routes-presentational-screens.md)
- [Pattern: Async Result Hook](../knowledge/patterns/async-result-hook.md)
- [Pattern: Pure TypeScript Helper Module](../knowledge/patterns/pure-typescript-helper.md)
- [Pattern: Named Store Selectors](../knowledge/patterns/named-store-selectors.md)
- [Anti-pattern: Treating a Loading Played Set as Empty](../knowledge/anti-patterns/loading-as-empty-played-set.md)

## Status

- **Created**: 2026-09-23 (Phase: Intent)
- **Status**: Active
- **Note**: Documented from existing implementation
