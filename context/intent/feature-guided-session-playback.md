# Feature: Guided Session Playback

## What

The player plays one guided meditation. A lesson may be made of several recorded segments
(an introduction, the body of the practice, a closing) or be a single recording; either
way it plays as one continuous session with one progress bar. The person can play, pause,
drag to any point, close the player and keep listening, come back later and resume where
they left off, or end the session early. When a session reaches its natural end, the
reflection sheet opens.

## Why

Guided meditation only works if the audio does not get in the way. The session has to
keep playing while the person closes the player, locks the phone or browses for the next
practice, and it has to remember where they were if the app is closed. Ending a session on
its own terms, and moving straight into reflection when it finishes, turns listening into
a complete practice.

## Acceptance Criteria

- [x] A lesson made of several segments plays them in order as one session with a single
      progress bar and total time.
- [x] A lesson that is one recording plays through the same player.
- [x] The session length is the lesson's own audio length, or the total length of its
      segments when that is not recorded; only when neither is known is ten minutes used.
- [x] Play and pause work from the player, and dragging the progress bar moves to that
      point of the whole session.
- [x] Closing the player does not stop the audio; the session keeps playing while the
      person browses the app, and continues with the screen locked.
- [x] Reopening the player for the lesson that is already playing picks up the running
      session instead of restarting it.
- [x] The listening position is saved at least every few seconds and after every drag;
      reopening that lesson after the app was closed resumes from that position.
- [x] Each lesson keeps its own resume position, so switching lessons and switching back
      resumes each where it was left.
- [x] Ending a session stops the audio, clears that lesson's resume position and closes
      the player.
- [x] A session that plays to its end clears its resume position and opens the reflection
      sheet once.
- [x] A segment whose audio cannot be found is skipped and the rest of the session still
      plays; if no segment can be played, no audio starts and no error message is shown.
- [x] While the lesson is loading, or if it cannot be loaded, the player shows a fixed
      example lesson in place of the real one.
- [x] When no audio can be played, the play button changes only its own icon.
- [x] Lesson audio downloaded for playback is stored on the device in a form other apps
      cannot play.
- [x] The skip-back and skip-forward buttons are shown but do nothing yet; the favourite
      button changes its icon but saves nothing.
- [x] The "more" button opens the reflection sheet for the current lesson.

## Related

- [Project Intent](project-intent.md)
- [Feature: Today's Practice](feature-todays-practice.md)
- [Feature: Ambient Soundscape](feature-ambient-soundscape.md)
- [Feature: Persistent Mini Player](feature-mini-player.md)
- [Feature: Post-Session Reflection](feature-session-reflection.md)
- [Feature: Mindful Minutes in Health](feature-mindful-minutes.md)
- [Decision: Local Expo Native Modules with iOS and Android Parity](../decisions/005-local-native-modules.md)
- [Decision: Composed Chunk Playback in the Native Engine](../decisions/006-composed-chunk-playback.md)
- [Decision: Playback Manager Singleton and Persisted Resume State](../decisions/007-playback-manager-singleton.md)
- [Decision: Idempotent Session Records](../decisions/010-idempotent-session-records.md)
- [Decision: Encrypted On-Device Audio Cache](../decisions/014-encrypted-audio-cache.md)
- [Decision: Sentry Error Reporting with Redacted Telemetry](../decisions/015-sentry-observability.md)
- [Pattern: Pure Native Helper Namespace](../knowledge/patterns/pure-native-helper-namespace.md)
- [Pattern: Playback Manager Outside the React Tree](../knowledge/patterns/out-of-tree-playback-manager.md)
- [Pattern: Versioned Persisted Store Slice](../knowledge/patterns/versioned-persisted-slice.md)
- [Pattern: Redacted Playback Telemetry](../knowledge/patterns/redacted-telemetry.md)
- [Pattern: Generation Counter for Superseded Async Work](../knowledge/patterns/generation-counter.md)
- [Anti-pattern: Route-Owned Audio Lifecycle](../knowledge/anti-patterns/route-owned-audio-lifecycle.md)

## Status

- **Created**: 2026-09-23 (Phase: Intent)
- **Status**: Active
- **Note**: Documented from existing implementation
