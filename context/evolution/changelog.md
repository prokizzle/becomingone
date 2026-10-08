# Changelog

## 2026-10-08 — iOS pod install: react-native-firebase resolves Firebase through CocoaPods

- EAS production iOS builds failed at Install pods with "[react-native-firebase] SPM + static
  linkage is not supported (target(s): Pods-BecomingOne)". Since RNFB 26.1.0, Firebase resolves
  through Swift Package Manager by default on React Native 0.75+, and RNFB 26.x refuses
  `pod install` when SPM meets `use_frameworks! :linkage => :static`. Dependabot's #372
  (2026-09-14) moved RNFB from 24.0.0, which had no SPM path, to 26.4.0. `useFrameworks:
  "static"`, Expo 56.0.12 and React Native 0.85.3 are unchanged since build #28.
- `app.json` passes `ios.disableSPM: true` to the `@react-native-firebase/app` plugin, the
  documented Expo opt-out. Prebuild writes `$RNFirebaseDisableSPM = true` just after
  `prepare_react_native_project!`, and Firebase 12.18.0 installs from CocoaPods as it did under RNFB 24.
  Static frameworks stay on. No `forceStaticLinking` entry is needed: Expo's precompiled-modules
  step already links every React-Core-dependent pod, the RNFB pods included, statically.
- `plugins/withRnFirebaseCocoaPods.js` writes the same Podfile block for Shanks Awareness, which
  links these pods but cannot run the RNFB app plugin because it has no GoogleService-Info.plist.
  Its test checks the output byte for byte against RNFB's own `setAppPodfileDisableSPM`.
- Runtime version: the iOS fingerprint moved `8d5ec594…` → `cffdb7d2…` and Android
  `e6c00020…` → `2c95b623…` (186/185 sources; only `expoConfig` changed; project-pinned
  @expo/fingerprint 0.19.4). This needs a store build. The fingerprint-policy runtime has not shipped yet, so no install loses OTA updates.
- Firebase publishes no new CocoaPods releases after October 2026 (the pod install warns
  about it). When RNFB needs a newer Firebase SDK, move to SPM with dynamic linkage.

## 2026-10-08 — Shanks sessions bind to app=shanks (GOO-1009)

- `src/supabase/sessionBind.ts` mirrors GoodParts' bind (#902). `bindMintedSession` calls the
  bind-session edge function and never throws. It retries a 503 once, records a 404 as a
  breadcrumb rather than an exception, and never sends the id_token to Sentry. It refreshes the
  session outside `onAuthStateChange`.
- Only when `catalog === 'shanks'`: after `ensureSupabaseAuth`'s anonymous sign-in (asserted), after
  `upgradeAnonymousWithIdToken`'s `linkIdentity`, and after its `identity_already_exists`
  `signInWithIdToken` fallback (Apple id_token and raw nonce). A launch check binds an anonymous
  session whose token has no `app` claim, at most once per session per install, skipped while a
  sign-in is in progress. BecomingOne's own catalog does not bind.
- Each call site has a test that fails if the call is removed, even though `auth.ts` and
  `config.ts` stay outside coverage. `auth.test.ts` covers both Apple bind sites and the raw nonce
  each one sends. `config.test.ts` covers the anonymous-mint notification. The launch chain moved
  into `src/navigation/launchAuth.ts`, which has a 100% coverage threshold.

## 2026-10-03 — Sentry scrubber preserves untouched event arrays

- `src/observability/sentryScrub.ts` takes the GoodParts authority's internal array mapper, as its
  parity test requires. Exception values, request query pairs, spans and breadcrumbs keep their
  original arrays whenever none of their children need filtering.

## 2026-10-02 — Anonymous accounts on Supabase are told the 12-month retention rule (BOI-32)

- `src/privacy/anonymousRetention.ts`: `ANONYMOUS_RETENTION_NOTE` and `anonymousRetentionNote()`.
  The shared Feeling Mindful Supabase project deletes an anonymous account after 12 months without
  use, like a self-serve account deletion (GOO-898's sweep). Opening the app or signing in keeps it.
- Onboarding's auth screen shows it under "Maybe later — explore first" only when
  `USE_SUPABASE` is on: a Firebase anonymous account is outside the sweep.
- Shanks Awareness reuses it (onboarding and Settings). JS only: both apps' fingerprints unchanged.

## 2026-10-01 — Scrubber filters `uid`

- `src/observability/sentryScrub.ts` adds `uid` to the content-key denylist, taking the GoodParts
  copy's change as its parity test requires. Exact key only; `sourceUid`, `documentId` and
  `ritualId` stay readable. Test: `uid`/`UID` are content and `scrubData` filters them.

## 2026-09-30 — Scrubber sanitizes spans and the transaction request; `email` is content (GOO-877)

- `src/observability/sentryScrub.ts` takes the GoodParts copy's change, which its parity test
  requires. It now also scrubs a transaction's spans: each span's description and attributes, the trace context's root-span
  `data`, and the request's `url` and `query_string`. In `url`, `http.url`, `url.full`,
  `http.target`, `url.path` (any key ending in `url`), and in `http.query`, `url.query`,
  `http.fragment` and `url.fragment`, the values of `user_id`, `uid`, `token`, `access_token`,
  `refresh_token`, `apikey`, `api_key`, `key`, `signature`, `sig`, `code`, `email`, `phone` (and
  any `…token`, `…signature`, `…credential`, `…secret`, `…password`, `…apikey` name, or a content
  key) become `[Filtered]`, credentials before the host go, and every UUID becomes `[Filtered]`.
  UUIDs are masked because Supabase storage paths start with the auth uid; Sentry's span grouping
  parameterises ids anyway, so grouping loses nothing. The path and other parameters stay. Span
  attributes also go through the content-key denylist at any depth, plus those sensitive keys.
  `email` joins the content-key denylist. Scanning stays linear (index scans, one split, a
  fixed-width UUID pattern, input cut at `MAX_SCAN_CHARS`), with hostile-input timing tests.
  `beforeSendTransactionEvent` already calls `scrubEventSafely`, for Shanks Awareness too. `src/`
  only: BecomingOne `8d5ec594` (iOS) / `e6c00020` (Android) and Shanks Awareness `6be7e947` /
  `2bb3c4ac`, unchanged before and after.
  Review follow-ups: `QUOTED_FIELD_START` starts a match only where a hyphenated word does
  (`(?<![\w-])`), since a bare `\b` made `a-a-a-…` quadratic once every span description and
  span-data string went through `scrubText`; 300 hostile 16K spans now scrub in about 120 ms.
  Email addresses are filtered in free text, URL paths and PostgREST filters (bounded index scans
  from each `@`), and any key ending in `email` or `emailAddress` is content. Fetch, xhr and http
  breadcrumbs get the span URL treatment for `url`, `http.query` and `http.fragment`; in span data,
  breadcrumb data and request headers any string that looks like a URL is URL-sanitized at any
  depth. The request's tuple-form `query_string` and its headers are scrubbed (`Authorization` and
  `Cookie` filtered). Span descriptions mask `<sensitive>=value` outside a query, keeping
  SQLSTATE/PostgREST codes. Span URLs mask Firestore document paths and hash-route parameters, the
  trace context's `data` gets only the span pass, `gen_ai.*` message and instruction attributes are
  filtered, and a transaction that cannot be scrubbed is dropped rather than sent as a skeleton.

## 2026-09-30 — Scrubber denylist covers Simple Rituals and Firestore (SIM-237)

- `src/observability/sentryScrub.ts` takes the GoodParts copy's additions, which its parity test
  requires: `ritual(s)`, `ritualName(s)`, `ritualTitle(s)`, `n`, `sub`, `subtitle(s)`, `document(s)`, `documentData`, `fields`, `stringValue`, `referenceValue` and `customData`, and Firestore document paths stripped from error text. BecomingOne shares
  the `goodparts-prod` Firestore project, so its own Firestore errors are covered too. No
  BecomingOne capture site sends a key the additions catch.
  It also filters Firestore's description of a rejected value (`but it was: …`, `Unsupported field
  value: …`), a bare `Failing row contains (…)` and the value of any `<content key>=`, each to the
  end of its line; completion notes are left to the `note` suffixes; and a fail-closed event keeps
  `debug_meta`, so it still symbolicates.

## 2026-09-30 — Sentry content scrubbing, replay off (BOI-25)

- `src/observability/sentryScrub.ts` is a copy of GoodParts' scrubber (GOO-865), identical below
  the header but for quote style; `sentryScrub.test.ts` ports its tests and checks that parity
  against `apps/goodparts/src/services/sentryScrub.ts`. `app/_layout.tsx` runs every breadcrumb,
  event and transaction through it (`beforeBreadcrumb`, `beforeSend`, `beforeSendTransaction`),
  failing closed. The concrete leak it closes: supabase-js rejects a reflection insert with a
  plain object, which the SDK sends as `extra.__serialized__`, and its `details` quotes the
  failing row, the reflection text included.
- Replay is off. It had been on for every session with an error (`replaysOnErrorSampleRate: 1`
  under `_experiments`, which the SDK copies to the top level); both rates are now 0 and the SDK's
  default `MobileReplay` integration is filtered out. Traces drop from 100% to 5%; profiling stays
  off, with no `profilesSampleRate` set at all, since any number, 0 included, makes the SDK add
  its Hermes profiler. No screenshot, view hierarchy or default PII is attached. Console breadcrumbs are dropped
  from release builds and HTTP breadcrumb URLs lose token and signature query values.
- The reflection save reports `bodyPresent` instead of `hasBody`, which the denylist's `body`
  suffix would now filter.
- `src/observability/` is held to 100% coverage in `jest.config.js`, and
  `sentryPrivacyContract.test.ts` checks the `Sentry.init` wiring statically.
- `.github/workflows/becomingone.yml` also runs when the GoodParts scrubber changes, since the
  parity test reads it.
- Fingerprint unchanged: iOS `8d5ec594`, 186 sources, and Android `e6c00020`, 185, before and
  after. OTA-safe. Owner step: server-side data scrubbing in the BecomingOne Sentry project
  covers native crashes, which never pass through `beforeSend`.

## 2026-09-30 — Babel back on 7, and Dependabot majors gated (GOO-794)

- **Babel 8 gone.** A grouped Dependabot PR (#372) had installed Babel 8 plugins and presets
  under `@babel/core` 7. `@babel/plugin-transform-flow-strip-types` (loaded by
  `babel.config.js`) is back on ^7.27.1. `@babel/preset-env`, `-react` and `-typescript` are
  removed, since nothing references them. One catch: preset-env was the only thing installing
  `@babel/plugin-transform-dynamic-import`, which `jest.config.js` loads for the lazy-native-import
  pattern, and it was installing the **8.x** version. That plugin is now declared directly at
  ^7.29.7. No `@babel/*` 8.x remains in the lockfile.
- `@testing-library/jest-native` (deprecated, imported nowhere) removed.
- **`npm run lint` works again.** Dependabot #542 had taken `eslint-plugin-unicorn` to 76, which
  needs eslint >= 10.4. Under this app's eslint 9 it crashed on start. It's back on ^65.0.1. The
  lint run now reports 10 errors and 29 warnings in existing code; CI doesn't lint this app, and
  the Biome move (phase 3) will re-baseline them.
- `react-test-renderer` pinned to 19.2.3 to match the SDK's react pin; it had drifted to ^19.2.7.
- `.npmrc` keeps `legacy-peer-deps=true`, with the reason written in the file. Strict resolution
  now passes with one override warning.
- `.github/dependabot.yml` ignores semver-major bumps for `@babel/*`, `@react-native-firebase/*`,
  google-signin, react-native-url-polyfill, eslint and eslint-plugin-unicorn.
- Fingerprint unchanged (iOS `24e7e78a`, 186 sources), because dev dependencies aren't inputs.
## 2026-09-30 — security dependency refresh

- Refreshed the lockfile for seven Dependabot security updates: `brace-expansion` 1.1.15→1.1.21,
  `js-yaml` 3.14.2→3.15.2, `@xmldom/xmldom` 0.8.13→0.8.15, `form-data` 4.0.5→4.0.6,
  `nanoid` 3.3.12→3.3.19, `postcss` 8.5.15→8.5.28, and `shell-quote` 1.8.4→1.11.0.

## [Current State] - Context Mesh Added

### Existing Features (documented)

- Onboarding Introduction — a short introductory tour of the IFS premise, intentions and a
  practice rhythm, ending at sign-in.
- Account Sign-In — an automatic private account, upgraded by Apple or Google sign-in
  without losing history.
- Today's Practice — one suggested next lesson and a continue card on the home screen.
- Meditation Library — ordered courses that unlock in turn, single meditations and theme
  filters.
- Course Progression — each course's lessons marked done, up next or locked.
- Guided Session Playback — one continuous session from several segments that survives
  navigation and resumes where it was left.
- Ambient Soundscape — an optional looping background sound under the spoken session.
- Persistent Mini Player — a compact player above the tab bar while a lesson is unfinished.
- Post-Session Reflection — a note and mood tags after a session, which also marks the lesson
  complete.
- Reflection History — the five most recent reflections on the You tab.
- Mindful Minutes in Health — finished sessions recorded in Apple Health or Health Connect.
- Parts Explorer Preview — the Parts tab and part dialogue, shown with example content.
- Open-Source Licenses — the bundled license list in Settings.

### Tech Stack (documented)

- Expo SDK 56 (`expo ~56.0.11`), React Native 0.85.3 with the New Architecture, React
  19.2.3, expo-router 56.2 with typed routes, TypeScript 6.0 in strict mode
- Zustand 5 with AsyncStorage persistence, and reselect for derived selectors
- React Native Firebase 26.4 (auth, Firestore, functions, storage) as the default backend
- Supabase JS 2.116 behind `EXPO_PUBLIC_USE_SUPABASE`, always on for the Shanks catalog
- Anonymous-first auth with Apple and Google linking
- Local Expo modules `@feelingmindful/meditation-audio` and `@feelingmindful/meditation-popup`
  in Swift and Kotlin (AVFoundation, HealthKit, Media3, Health Connect, LNPopupController)
- Composed chunk playback, an encrypted on-device audio cache and native mindful-minutes writes
- Sentry 7.11 with redacted playback telemetry
- Jest 29 with babel-jest and jsdom, Tuist and XCTest for Swift, JVM JUnit for Kotlin
- ESLint 9 flat config with typescript-eslint and unicorn
- EAS Build and Submit, EAS Update with a fingerprint runtime version that includes the
  bundled license notices, and fastlane for App Store metadata only
- react-native-legal for the bundled license screens
- In-house design tokens and primitives, Lora and Inter fonts, react-native-svg icons and
  `@expo/ui` SwiftUI buttons

### Patterns Identified

- Async Result Hook
- Claim and Release Navigation Guard
- Flag-Branched Backend Entry Point
- Generation Counter for Superseded Async Work
- Lazy Native Module Import
- Named Store Selectors
- Playback Manager Outside the React Tree
- Pure Native Helper Namespace
- Pure TypeScript Helper Module
- Redacted Playback Telemetry
- Route Container and Presentational Screen
- Shape-Preserving Row Mapper
- Subscribe-Then-Seed Realtime Feed
- Versioned Persisted Store Slice
- Anti-patterns:
  - Route-Owned Audio Lifecycle
  - Treating a Loading Played Set as Empty

---

*Context Mesh added: 2026-09-23*
*This changelog documents the state when Context Mesh was added.*
*Future changes will be tracked below.*
