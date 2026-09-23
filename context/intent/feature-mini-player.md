# Feature: Persistent Mini Player

## What

While a session is unfinished, a compact player floats above the tab bar on every main tab.
It shows the lesson title, the teacher and theme, and a cover image. Its play button pauses
or resumes the session in place, and tapping the rest of it reopens the full player. It
disappears once the person has reflected on that lesson.

## Why

People browse while they listen, and they come back to an interrupted session hours later.
A small, always-visible control lets them pause without leaving the screen they are on and
return to the full player with one tap, without hunting for the lesson again.

## Acceptance Criteria

- [x] The mini player appears on the Today, Library, Parts and You tabs while there is an
      unfinished session, including one from before the app was last closed.
- [x] It stays hidden until the saved session and the person's reflections have both
      loaded, so a completed lesson never flashes on screen at launch.
- [x] It hides for a lesson the person has already reflected on.
- [x] It shows the lesson title with its teacher and theme; unlike the continue card on
      the Today tab, it does not show the time left.
- [x] The play button pauses or resumes the session when that lesson is loaded; after a
      relaunch, when nothing is loaded yet, it opens the full player instead.
- [x] Tapping the mini player opens the full player for that lesson.
- [x] It is covered by the full player and the reflection sheet while they are open.
- [x] The Today and Library tabs leave room at the bottom while it shows, so it does not
      cover their last item.

## Related

- [Project Intent](project-intent.md)
- [Feature: Guided Session Playback](feature-guided-session-playback.md)
- [Decision: Playback Manager Singleton and Persisted Resume State](../decisions/007-playback-manager-singleton.md)
- [Decision: Reflections as the Completion Signal](../decisions/009-reflection-as-completion.md)
- [Pattern: Playback Manager Outside the React Tree](../knowledge/patterns/out-of-tree-playback-manager.md)
- [Pattern: Named Store Selectors](../knowledge/patterns/named-store-selectors.md)
- [Anti-pattern: Treating a Loading Played Set as Empty](../knowledge/anti-patterns/loading-as-empty-played-set.md)

## Status

- **Created**: 2026-09-23 (Phase: Intent)
- **Status**: Active
- **Note**: Documented from existing implementation
