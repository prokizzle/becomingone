# Decision: Technology Stack

## Context

BecomingOne is a mobile meditation app whose core is long-running audio: multi-segment
sessions that must keep playing in the background, show lock-screen controls, cache audio
on disk and write mindful minutes to the platform health store. It targets iOS first and
also builds for Android. It began as its own repository (`feeling-mindful/becomingone`)
and was folded into this monorepo at `apps/becomingone/`, where it keeps its own
`package.json` and `package-lock.json`.

## Decision

An Expo managed app in strict TypeScript, with native code only where Expo has no module
for the job, kept in two local Expo modules under `packages/`.

| Area | Choice | Declared in `package.json` | Resolved in `package-lock.json` |
|---|---|---|---|
| Framework | Expo SDK 56 | `expo ~56.0.11` | 56.0.12 |
| Runtime | React Native, New Architecture | `react-native 0.85.3` | 0.85.3 |
| UI | React | `react 19.2.3` | 19.2.3 |
| Routing | expo-router, typed routes | `expo-router ~56.2.10` | 56.2.10 |
| Language | TypeScript, `strict: true` | `typescript ~6.0.3` | 6.0.3 |
| State | Zustand (with `persist`) | `zustand ^5.0.15` | 5.0.15 |
| Derived state | reselect | `reselect ^5.3.0` | 5.3.0 |
| Local storage | AsyncStorage | `@react-native-async-storage/async-storage 2.2.0` | 2.2.0 |
| Default backend | React Native Firebase: app, auth, firestore, functions, storage | `^26.4.0` each | 26.4.0 |
| Alternate backend | Supabase JS client | `@supabase/supabase-js 2.117.3` (exact, the repo-wide pin; GOO-1080) | 2.117.3 |
| Sign-in providers | Apple, Google | `expo-apple-authentication ~56.0.4`, `@react-native-google-signin/google-signin ^16.1.5` | 56.0.4, 16.1.5 |
| Errors | Sentry | `@sentry/react-native ~7.11.0` | 7.11.0 |
| OTA | expo-updates, fingerprint runtime | `expo-updates ~56.0.19` | 56.0.19 |
| License list | react-native-legal | `react-native-legal 1.8.1` | 1.8.1 |
| Animation runtime | react-native-reanimated, imported by `app/_layout.tsx` for its side effects (with react-native-worklets) | `react-native-reanimated 4.3.1`, `react-native-worklets 0.8.3` | 4.3.1, 0.8.3 |
| Native SwiftUI views | Expo UI | `@expo/ui ~56.0.17` | 56.0.17 |
| Audio | local module `@feelingmindful/meditation-audio` | `file:./packages/meditation-audio` | — |
| Popup host | local module `@feelingmindful/meditation-popup` | `file:./packages/meditation-popup` | — |
| Unit tests | Jest with `babel-jest` and jsdom (`jest-expo` is installed but `jest.config.js` sets no preset) | `jest ^29.7.0`, `jest-expo ~56.0.5` | 29.7.0, 56.0.5 |
| Lint | ESLint 9 flat config, typescript-eslint, unicorn | `eslint ^9.39.4` | 9.39.4 |

Native build settings come from `expo-build-properties` in `app.json`: iOS deployment
target `26.0`, `useFrameworks: "static"`, `newArchEnabled: true`; Android
`minSdkVersion: 26`. `app.json` also sets `userInterfaceStyle: "light"`,
`supportsTablet: false`, the `audio` background mode, and the HealthKit and Sign in with
Apple entitlements.

The iOS app icon is an iOS 26 Liquid Glass icon bundle: `ios.icon` is
`./assets/app-icon.icon`. The local config plugin `plugins/withLegacyAppIcon.js`, registered
in `app.json` with `assets/icon.png` as its source, copies a 1024×1024 PNG into the legacy
`AppIcon.appiconset` after prebuild. Its header records why: with a `.icon` folder, prebuild
leaves that set empty and Xcode warns "missing icon for primary app icon set". Because the
deployment target is 26.0 the backfill is "purely a belt + suspenders silence: if the
deployment target ever drops, the fallback is already wired."

Native code in the local modules:

- iOS: Swift, AVFoundation, MediaPlayer, HealthKit, CryptoKit; LNPopupController `~> 2.10`
  in the popup module. Both podspecs declare iOS `17.0`.
- Android: Kotlin, Media3 `1.5.1` (ExoPlayer and session), Health Connect
  `connect-client 1.2.0-alpha04`, Kotlin coroutines `1.8.1`, JUnit `4.13.2`.
- Native unit tests: Tuist projects (`Project.swift`) with XCTest targets, and JVM JUnit
  tests under each module's `android/src/test/`.

`xstate` (`^5.33.0`) and `@xstate/react` are installed but no file in `app/` or `src/`
imports them. The popup module is installed and linked but no app screen imports it.

## Rationale

Rationale not documented in existing codebase, inferred from implementation.

Expo gives file-based routing, over-the-air updates and config plugins for native setup,
so native work is limited to what no Expo module provides: composed, gap-padded audio with
a background session, an encrypted cache and health writes. Those live in local Expo
modules so both platforms keep one JS contract (see
[Decision: Local Expo Native Modules with iOS and Android Parity](005-local-native-modules.md)).
The React Native Firebase packages match the Firebase project the app was built against;
the Supabase client was added later for the shared backend
([Decision: Firebase by Default, Supabase Behind a Flag](002-firebase-default-supabase-flag.md)).

The separate lockfile follows the monorepo rule that app dependencies are not hoisted, so
another surface's dependency bump cannot move this app's fingerprint; the reason is
recorded in the root [CLAUDE.md](../../../../CLAUDE.md) ("Dependencies are NOT hoisted").
`metro.config.js` resolves modules only from this app's `node_modules`, watches only
`packages/`, and disables hierarchical lookup.

## Alternatives Considered

Alternatives not documented in existing codebase.

## Outcomes

Outcomes to be documented as project evolves.

## Related

- [Project Intent](../intent/project-intent.md)
- [Decision: Firebase by Default, Supabase Behind a Flag](002-firebase-default-supabase-flag.md)
- [Decision: Local Expo Native Modules with iOS and Android Parity](005-local-native-modules.md)
- [Decision: Testing Strategy](011-testing-strategy.md)
- [Decision: Fingerprint Runtime Version with License Notices](012-fingerprint-runtime-version.md)
- [Decision: EAS Build and Submit, Fastlane for Metadata Only](013-release-tooling.md)
- [Decision: Sentry Error Reporting with Redacted Telemetry](015-sentry-observability.md)
- [Decision: In-House Design Tokens and Primitives](017-design-tokens-primitives.md)
- [Decision: Per-Surface Dependencies with No Hoisting](../../../../context/decisions/004-per-surface-dependencies.md)
  — root mesh.
- [Decision: Per-Surface Dependabot with SDK-Owned Packages Excluded](../../../../context/decisions/011-dependabot-per-surface.md)
  — root mesh: this app receives weekly Dependabot PRs, and their range changes need the
  Shanks mirror refresh.

## Status

- **Created**: 2026-09-23 (Phase: Intent)
- **Status**: Accepted
- **Note**: Documented from existing implementation
