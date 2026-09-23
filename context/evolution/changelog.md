# Changelog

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
