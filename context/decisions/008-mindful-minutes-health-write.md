# Decision: Mindful Minutes Written by the Native Engine

## Context

A completed session should appear as mindful minutes in Apple Health on iOS and in Health
Connect on Android. The write needs the time the session first started playing and the time
it ended, and it must happen on a natural finish only.

## Decision

The audio module writes the health record itself, inside the native engine, rather than
from JS.

- `SessionMetadata.writeHealthKit` (default `true`) is passed with `prepare()`. `PlayerRoute`
  does not set it, so every session is eligible.
- iOS (`MeditationAudioModule.swift`, `HealthKitWriter.swift`): the start time is captured on
  the first `playing` state of a session, so pauses do not reset it. On `finished`, the module
  emits the event and schedules an `HKCategoryType(.mindfulSession)` sample from that start
  to the finish time. Failures are logged and swallowed.
- Android (`HealthConnectWriter.kt`): writes a Health Connect `MindfulnessSessionRecord` when
  write permission is granted.
- `PlayerRoute` calls `playbackManager.requestHealthKitAuthorization()` each time the player
  mounts. iOS shows the system sheet only on the first request; the Android module launches
  the Health Connect permission request whenever permission is not yet granted. The
  manager turns any error into `false`.
- `app.json` declares the HealthKit entitlement and the `NSHealthShareUsageDescription` and
  `NSHealthUpdateUsageDescription` strings. Android's host-app manifest entries come from
  `plugins/withHealthConnectPermissions.js`; the module's own manifest declares the
  mindfulness permissions.

## Rationale

The `HealthKitWriter.swift` header states the intent: "ask once for authorization, write on
finish if granted, swallow failures (HK is opt-in and best-effort)". The `PlayerRoute` comment
repeats it: "Failure is silent — HK is opt-in and the SDK no-ops the mindful write when
access is denied." The Android design picks `MindfulnessSessionRecord` for parity and names
invariant 9: "On first `playing` of a session, capture start time; on `finished` emit both
`state:finished` and `finished`, and (if `writeHealthKit`) write the session."

Writing in the engine rather than in JS is not explained in the code. The inferred reason is
that the engine already owns the session's start and finish moments, and a finish can arrive
while JS is suspended in the background.

## Alternatives Considered

Alternatives not documented in existing codebase.

## Outcomes

The Supabase spec (§2 "Key gap") notes that HealthKit receives minutes but the app never
reads them back, so health minutes are not a durable record the app can use. The
`meditation_sessions` row written in Supabase mode is that record
([Decision: Idempotent Session Records](010-idempotent-session-records.md)).

## Related

- [Project Intent](../intent/project-intent.md)
- [Feature: Mindful Minutes in Health](../intent/feature-mindful-minutes.md)
- [Decision: Local Expo Native Modules with iOS and Android Parity](005-local-native-modules.md)
- [Decision: Idempotent Session Records](010-idempotent-session-records.md)
- [Feature: Guided Meditation Playback](../../../shanks-awareness/context/intent/feature-guided-meditation-playback.md)
  — Shanks mesh

## Status

- **Created**: 2026-09-23 (Phase: Intent)
- **Status**: Accepted
- **Note**: Documented from existing implementation
