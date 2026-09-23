# Decision: Local Expo Native Modules with iOS and Android Parity

## Context

The session player needs things no Expo module offers together: several audio segments
played as one timed session, a looping ambient layer, lock-screen and headphone controls,
an encrypted on-device cache, and a write to the platform health store when a session
finishes. The popup bar and sheet that the design called for also need native hosting on
iOS.

## Decision

Keep native code in two local Expo modules under `packages/`, linked with `file:` in
`package.json` and resolved by Metro from `watchFolders = [packages/]`:

| Package | JS contract | iOS | Android |
|---|---|---|---|
| `@feelingmindful/meditation-audio` | `prepare`, `play`, `pause`, `stop`, `seek`, `startAmbient`, `stopAmbient`, `setAmbientVolume`, `requestHealthKitAuthorization`; events `progress`, `state`, `finished` | Swift, AVFoundation, MediaPlayer, HealthKit, CryptoKit | Kotlin, Media3 ExoPlayer and `MediaSessionService`, Health Connect |
| `@feelingmindful/meditation-popup` | `mount`, `dismiss`, `open`, `close`, `setProgress`; event `state` | Swift, LNPopupController | Kotlin, `ReactHost.createSurface` in a `BottomSheetBehavior` |

- Both `expo-module.config.json` files declare `apple` and `android`. One TypeScript
  contract in each package's `src/` serves both platforms.
- Each package ships its compiled JS in `build/`. `.claude/settings.json` blocks edits to
  `packages/*/build/` and points at `src/` instead.
- Pure logic sits in files with no Expo or popup-library dependency
  (`MeditationAudioWireFormat.swift`, `PopupRootResolver.swift`, `WireFormat.kt`,
  `ComposedTimeline.kt`, `PlaybackState.kt`, `PopupRootResolver.kt`) so standalone Tuist and
  JVM test targets can compile it.
- Host-app manifest entries that a library manifest cannot add come from the config plugin
  `plugins/withHealthConnectPermissions.js`.

The popup module is installed and linked, but no file in `app/` or `src/`, and none in
Shanks Awareness Training, imports it. The mini player the app shows is the JS primitive
`src/theme/primitives/MiniPlayer.tsx`.

## Rationale

The Android port records its reasons in
`docs/plans/2026-06-19-android-native-modules-design.md`: "matching the existing JS contract
exactly", full parity for both modules, Health Connect `MindfulnessSessionRecord` for
mindful minutes, a foreground Media3 `MediaSessionService` for lock-screen and Bluetooth
control, and hosting the named React Native components for the popup. It pins
`connect-client 1.2.0-alpha04` as "the only published line with `MindfulnessSessionRecord`",
which raises the app's Android `minSdkVersion` to 26.

Why the iOS side was built as local Expo modules in the first place is not recorded; it is
inferred from implementation. The JS side depends on one small, typed API per package, so
the playback manager and tests never touch AVFoundation or Media3 directly, and a platform
can change its engine without changing JS. Keeping the modules inside the app lets one
commit change native and JS code together.

## Alternatives Considered

The Android design lists the forks it chose between, each settled "with product owner":
scope (both modules, full parity), how to record mindful minutes, how to provide background
playback, and how to render the popup bar. Only the chosen option of each is written down.
Other alternatives are not documented in existing codebase.

## Outcomes

The Android plan says it could not be compiled where it was written and names the
activity-result API shape and the `connect-client` symbol names as the places to watch on
the first device build. The host-app manifest TODO it lists is now covered by
`plugins/withHealthConnectPermissions.js`, which still opens `MainActivity` in place of a
dedicated privacy-rationale screen.

## Related

- [Project Intent](../intent/project-intent.md)
- [Feature: Guided Session Playback](../intent/feature-guided-session-playback.md)
- [Feature: Mindful Minutes in Health](../intent/feature-mindful-minutes.md)
- [Decision: Technology Stack](001-tech-stack.md)
- [Decision: Composed Chunk Playback in the Native Engine](006-composed-chunk-playback.md)
- [Decision: Mindful Minutes Written by the Native Engine](008-mindful-minutes-health-write.md)
- [Decision: Testing Strategy](011-testing-strategy.md)
- [Decision: Encrypted On-Device Audio Cache](014-encrypted-audio-cache.md)
- [Decision: BecomingOne Source as the Shared Engine for Shanks](018-shared-engine-for-shanks.md)
- [Pattern: Pure Native Helper Namespace](../knowledge/patterns/pure-native-helper-namespace.md)

## Status

- **Created**: 2026-09-23 (Phase: Intent)
- **Status**: Accepted
- **Note**: Documented from existing implementation
