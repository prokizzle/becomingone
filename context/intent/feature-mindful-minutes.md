# Feature: Mindful Minutes in Health

## What

When a session plays to its end, the app records it as a mindful session in the phone's
health app, with the time the person started listening and the time the session ended.
The person is asked for permission once, after their first meditation plays to its end,
never when the player opens; if they decline, sessions are simply not recorded there.

## Why

Many people track their wellbeing in one place on their phone. Having meditation time
appear alongside sleep and activity there makes the practice visible and counts it towards
the goals they already follow, without asking them to log anything by hand. Asking after a
finished meditation, rather than as the first session starts, keeps the system sheet from
covering the practice and asks at the moment the request makes sense.

## Acceptance Criteria

- [x] The app asks for permission once per install, after the first meditation plays to
      its end. It never asks when the player opens, never after a talk, and never while the
      app is in the background: a session that finishes with the screen locked waits for the
      person to come back to the app before asking.
- [x] Settings can ask for permission again at any time.
- [x] The session that finished just before the person granted permission is still
      recorded, once. On iPhone the phone keeps that session and records it as soon as
      permission is granted; each session carries its own identity, so recording it again
      never adds a second entry. On Android the app keeps it for the first version that can
      record it.
- [x] Declining permission never blocks playback, and no error is shown.
- [x] A session that plays to its end is recorded once, from the moment it first started
      playing to the moment it ended. When the audio failed and the app recovered the
      session, the record still starts when the session first played; reopening a lesson
      later starts a new record.
- [x] Pausing and resuming does not restart the recorded start time.
- [x] A session ended early by the person is not recorded.
- [x] Recording works on both iPhone and Android phones that provide a health app.

## Related

- [Project Intent](project-intent.md)
- [Feature: Guided Session Playback](feature-guided-session-playback.md)
- [Decision: Local Expo Native Modules with iOS and Android Parity](../decisions/005-local-native-modules.md)
- [Decision: Mindful Minutes Written by the Native Engine](../decisions/008-mindful-minutes-health-write.md)

## Status

- **Created**: 2026-09-23 (Phase: Intent)
- **Status**: Active
- **Note**: Documented from existing implementation
