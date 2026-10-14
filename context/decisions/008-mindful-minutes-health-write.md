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
  to the finish time. Failures are logged and swallowed. When access is not decided yet,
  `HealthKitWriter` keeps that session (`pendingSession`) and writes it once
  `requestHealthKitAuthorization` is granted. Every sample carries `HKMetadataKeySyncIdentifier`
  (the app's `clientSessionId`, passed as `SessionMetadata.sessionId`) and
  `HKMetadataKeySyncVersion` 1, so a repeat write of one session never adds a second sample.
- Android (`HealthConnectWriter.kt`): writes a Health Connect `MindfulnessSessionRecord` when
  write permission is granted, with the session id as its client record id (version 1). It
  keeps no pending session.
- One keeper per platform for a session that finished before the grant: iOS native, so the JS
  backlog in `healthPrompt.ts` is off there (`healthPendingAuthority.ts`); on Android the JS
  backlog keeps it for a build with a JS-callable write.
- A re-signed recovery prepares again with `SessionMetadata.resume: true`. Native keeps the
  session's start only for a `resume` prepare of the same chunk ids; any other prepare starts a
  fresh sample.
- The playback manager asks once per install, after the first finished meditation (never a
  talk), and only in the foreground (`healthPrompt.ts`). Settings' Connect asks on demand. iOS
  shows the system sheet only on the first request. The manager turns any error into `false`.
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
