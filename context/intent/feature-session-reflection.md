# Feature: Post-Session Reflection

## What

When a session plays to its end, a reflection sheet slides over the player. The person can
write a few words about what came up and tag how they feel from six moods: Tender,
Clearer, Tired, Settled, Curious and Spacious. "Save reflection" keeps the entry against
that lesson; "Dismiss" closes the sheet without saving. The same sheet can also be opened
by hand from the player. A saved reflection is what marks a lesson as completed across the
app.

## Why

The value of a practice is often in what surfaced during it. Writing it down straight
away, while it is fresh, turns a passive listen into something that accumulates. Keeping
the step light, with optional text and one-tap moods, and never trapping the person on an
error after a contemplative session, protects the calm the session created.

## Acceptance Criteria

- [x] The sheet opens by itself when a session plays to its end, and only once per ending.
- [x] The sheet can be opened by hand from the player at any point in the session.
- [x] The person can write free text and toggle any of the six moods on and off.
- [x] Saving closes the sheet at once; the entry is stored in the background.
- [x] A reflection with no text and no moods is not stored.
- [x] Surrounding blank space is trimmed from the text before it is stored.
- [x] If storing fails, the person is not interrupted; the failure is reported for
      investigation with the lesson and the shape of the entry, never its text.
- [x] "Dismiss" closes the sheet without storing anything.
- [x] When a session ends while the full player is open, closing the sheet also closes the
      player, so the person lands back on the screen they were browsing before.
- [x] When a session ends while the person is elsewhere in the app, the sheet opens over
      that screen and closing it returns there.
- [x] A stored reflection marks its lesson as completed everywhere in the app as soon as it
      is stored.

## Related

- [Project Intent](project-intent.md)
- [Feature: Guided Session Playback](feature-guided-session-playback.md)
- [Feature: Reflection History](feature-reflection-history.md)
- [Decision: Firebase by Default, Supabase Behind a Flag](../decisions/002-firebase-default-supabase-flag.md)
- [Decision: Reflections as the Completion Signal](../decisions/009-reflection-as-completion.md)
- [Decision: Sentry Error Reporting with Redacted Telemetry](../decisions/015-sentry-observability.md)
- [Pattern: Flag-Branched Backend Entry Point](../knowledge/patterns/flag-branched-entry-point.md)
- [Pattern: Claim and Release Navigation Guard](../knowledge/patterns/claim-release-navigation-guard.md)
- [Pattern: Redacted Playback Telemetry](../knowledge/patterns/redacted-telemetry.md)

## Status

- **Created**: 2026-09-23 (Phase: Intent)
- **Status**: Active
- **Note**: Documented from existing implementation
