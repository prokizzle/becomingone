# Decision: Expo SDK 58 for BecomingOne and Shanks, With the Strict Fingerprint Preset

## Context

Apple requires the iOS 27 SDK (Xcode 27) for App Store submissions from April 2027, and the iOS 27
SDK requires the UIKit scene life cycle. SDK 56 has no scene support, and `expo-build-properties`
56 has no `ios.enableSceneSupport`. SDK 57 adds that property from 57.0.23; SDK 58 generates
`SceneDelegate.swift` and the scene manifest in its template (SAT-154). Shanks compiles
BecomingOne's source and native packages (decision 018), so the two apps move together.

The repository's Expo pin policy keeps every app on the current SDK's pins, and off-pin upgrades
wait for the next SDK. GoodParts and Simple Rituals are on SDK 57.

## Decision

- **BecomingOne and Shanks move from SDK 56 straight to SDK 58** (expo 58.0.19, React Native
  0.88.0, React 19.3.0), with every SDK-owned package on SDK 58's pins, jest 30 included. Nick
  chose this over 57 and over an interim Xcode 26 image (2026-10-24). It is an exception to the pin
  policy for these two apps only; GoodParts and Simple Rituals stay on 57. The SDK 57 beads
  (GOO-565, GOO-1078) are superseded by SAT-154.
- **No scene configuration of our own.** The SDK 58 template supplies the scene delegate and the
  manifest, and `ios.enableSceneSupport` is a no-op there. Neither app customises
  `AppDelegate.swift`. `meditation-popup` already resolves its window through `connectedScenes`.
- **`fingerprint.config.cjs` adds `preset: 'strict'` in both apps, beside the notices source.**
  SDK 58 made `balanced` the default. It hashes autolinked native modules and config plugins by package name and version, and
  skips `eas.json`. Our native packages are `file:` dependencies at a fixed 0.1.0, and our plugins
  live in the repo, so under `balanced` an edit to their Swift, Kotlin or plugin code would leave
  the runtime version unchanged. An OTA could then reach a binary without that native code.
  `strict` is the preset these apps already ran on, so every measured OTA-versus-store decision in
  the changelogs and AGENTS.md stays valid.
- **Android R8 stays off** (`android.enableMinifyInReleaseBuilds: false`). SDK 58 turns it on by
  default for release builds. Turning it on needs keep-rule checks for our Kotlin, Health Connect
  and RNFB, tested on Play internal testing, and has its own bead.
- **EAS images are pinned by full name**: iOS `macos-tahoe-26.6-xcode-27.1`, Android
  `ubuntu-26.04-jdk-17-ndk-r27b-sdk-58`, on every build profile. `latest` moved under Simple
  Rituals once and broke its launch.
- **Shanks keeps foreground reminders quiet.** SDK 58 shows a notification that arrives while the
  app is open unless a handler says otherwise; `keepRemindersQuietWhileOpen` keeps the SDK 56
  behaviour (Nick).
- **@react-native-firebase stays on 26.4 in BecomingOne.** 27.0 is Swift Package Manager only, and
  BecomingOne builds with CocoaPods (`disableSPM`).

## Rationale

`strict` costs some rebuilds that `balanced` would avoid, such as a version bump in `app.json`. It
keeps the one property the release process depends on: a native change always changes the runtime.
`balanced` with extra sources for our packages would need a list that every new native file or
plugin must join, and a missed entry fails silently.

## Alternatives Considered

- **SDK 57 with `ios.enableSceneSupport`.** It would need a second SDK upgrade before long, for no
  saving now.
- **Stay on SDK 56 and pin an Xcode 26 image.** It defers the April 2027 deadline instead of
  meeting it.
- **The `balanced` preset as shipped.** Rejected for the OTA risk above.

## Outcomes

- Fingerprints (strict preset), so this is a store build for both apps:
  - BecomingOne iOS `c5b72044` → `b85a1bd1`, Android `055f848a` → `e52353ed`.
  - Shanks iOS `316171d9` → `120a4a77`, Android `5d1c775f` → `3669796a`.
  - Measured on a clean tree at this change's last commit against the Biome change before it.
- The notices sweep (`scripts/mobile-license-sources.json`) gains version-pinned captures for the
  SDK 58 packages that ship no licence file, and drops the captures no lockfile installs any more.

## Related

- [Decision: BecomingOne Source as the Shared Engine for Shanks](018-shared-engine-for-shanks.md)
- [Decision: Bundled License Notices](019-bundled-license-notices.md)
- [Decision: Biome Instead of ESLint](021-biome-instead-of-eslint.md)

## Status

- **Created**: 2026-10-24
- **Status**: Accepted (SAT-154)
