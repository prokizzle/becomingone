# Feature: Mindful Minutes in Health

## What

When a session plays to its end, the app records it as a mindful session in the phone's
health app, with the time the person started listening and the time the session ended.
The person is asked for permission when they open the player; if they decline, sessions
are simply not recorded there.

## Why

Many people track their wellbeing in one place on their phone. Having meditation time
appear alongside sleep and activity there makes the practice visible and counts it towards
the goals they already follow, without asking them to log anything by hand.

## Acceptance Criteria

- [x] Opening the player asks for permission to record mindful sessions when it has not
      been granted. On iPhone the question appears only once; on Android it is asked again
      on later opens until permission is granted.
- [x] Declining permission never blocks playback, and no error is shown.
- [x] A session that plays to its end is recorded once, from the moment it first started
      playing to the moment it ended.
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
