# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project overview

BecomingOne — an IFS-based meditation app. Expo SDK 58, React Native 0.88 (New Architecture enabled). iOS first; both native modules also ship Android (Kotlin) implementations. File-based routing via expo-router with typed routes. Firebase backend by default (anonymous auth, Firestore, Functions, Storage); `src/supabase/` is used instead when `EXPO_PUBLIC_USE_SUPABASE=true` or the catalog is `shanks`, so Shanks Awareness always runs on Supabase. This repository was split out of the goodparts monorepo (where it lived at `apps/becomingone`) with its history; CI is `.github/workflows/ci.yml`.

## Commands

```bash
npm run typecheck          # tsc --noEmit
npm test                   # Jest unit tests
npm run test:coverage      # Jest with coverage gates
npm run lint               # Biome (BOI-40; run `npm ci` in tools/biome first)
npx expo start             # dev server
npx expo run:ios           # build + run on simulator
npx expo run:ios --device  # build + run on physical device

# Native module Swift unit tests (iOS simulator, macOS-only)
cd packages/meditation-audio && tuist generate && tuist test
cd packages/meditation-popup && tuist generate && tuist test
```

CI (`.github/workflows/ci.yml`, GitHub-hosted Linux) runs on every pull request and push to main: the license gate and `node --test scripts/shared/*.test.mjs`, install, the shared dependency guard, the fingerprint check, typecheck, iOS/Android exports with source-map license coverage, and Jest with coverage; a second job runs Biome. `AGENTS.md` has the full description. Tuist tests run locally only — they need macOS + Xcode and aren't wired into CI.

The scripts the build and CI use live in `scripts/shared/` (license notices, fingerprint check, shared dependency guard, local iOS store build). The meditation content pipeline is in `tools/meditation-pipeline/` (Python; see its README).

## Architecture

### Audio playback (critical path)

`PlaybackManager` (`src/playback/manager.ts`) is a module-level singleton that owns the native audio SDK lifecycle. It lives **outside the React tree** — audio survives navigation. Route files bind to it via the Zustand store; they never own `prepare()`/`stop()` directly.

The native module `@feelingmindful/meditation-audio` wraps a Swift `AudioEngine` with chunk-based composed playback, ambient layer, HealthKit mindful-minutes writing, and encrypted audio cache. Its JS interface is in `packages/meditation-audio/src/index.ts`.

Session flow: user taps "Begin session" → route pushes `/player/[id]` → Player screen calls `playbackManager.loadSession()` → SDK events flow through `MeditationAudio.addStateListener/addProgressListener/addFinishedListener` → the manager writes into `usePlaybackStore` (Zustand) → on natural finish, root layout listener pushes `/reflection/[lessonId]`.

The native popup module `@feelingmindful/meditation-popup` hosts a SwiftUI popup bar + expanded sheet; JS controls it via `MeditationPopup.mount/dismiss/open/close/setProgress`.

### State management

- **Zustand** — `usePlaybackStore` (playback state + persisted resume metadata via AsyncStorage, versioned migration), `useOnboardingStore` (ephemeral onboarding flow)
- **XState v5** — available in dependencies but not yet wired into screens
- **Firebase hooks** (`src/firebase/hooks.ts`) — one-shot reads with tri-state `Async<T>` result (`loading | ready | error`). All hooks await `ensureAnonymousAuth()` before querying.

### Routing

```
app/
  _layout.tsx            # Root: fonts, anonymous auth, warm theme, Stack navigator
  (tabs)/
    _layout.tsx          # Tab bar (Today / Library / Parts / You)
    index.tsx            # Home screen
    library.tsx
    parts.tsx
    you.tsx
  onboarding/            # Linear onboarding flow (welcome → premise → primer → intentions → rhythm → auth)
  course/[id].tsx
  player/[id].tsx        # Modal presentation
  reflection/[lessonId].tsx  # Transparent modal, fades in on session finish
  dialogue/[partId].tsx  # Modal
```

Route files are thin — they pull data via hooks and render a screen component from `src/screens/`.

### Firestore data model

```
meditations/{id}         # Catalog entries (title, theme, duration, mantra, author, coverAsset)
chunks/{id}              # Audio segments (meditationId, order, function, text, audioUrl, duration)
courses/{id}             # Ordered meditation groupings (meditationIds[], description)
users/{uid}/reflections/{autoId}  # Post-session journal entries (lessonId, body, moods, createdAt)
```

Firebase Auth starts anonymous; `ensureAnonymousAuth()` caches the in-flight sign-in promise per session. Apple/Google sign-in (`src/firebase/auth.ts`, onboarding `auth` step) upgrades that account via `linkWithCredential`, with Supabase equivalents when `USE_SUPABASE`.

### Theme

Design tokens in `src/theme/tokens.ts` (`BO` object — palette, fonts, part roles) and `COVER_PALETTES` (8 painterly radial gradient presets). Primitives in `src/theme/primitives.tsx`: `Cover`, `Eyebrow`, `Serif`, `Sans`, `PrimaryButton`, `Chip`, `MiniPlayer`, `ProgressBar`, `Screen`. Fonts: Lora (serif) + Inter (sans), loaded via `expo-font` in root layout.

### Native modules (local packages)

Both live under `packages/` and are linked via `file:` in `package.json`. Metro watches `packages/` for changes. Each is a standard expo-module with iOS Swift implementation, built JS output in `build/`, and a `src/` entry point.

Each package has a Tuist `Project.swift` + `Tests/` directory for fast on-simulator Swift unit testing without the full Expo app build. Pure helpers are deliberately extracted out of the ExpoModulesCore/LNPopupController-coupled bridge files (`MeditationAudioWireFormat.swift`, `PopupRootResolver.swift`) so production code and the standalone Tuist test target share the same code path — keep new pure logic in those namespaces.

Both packages also ship an `android/` Kotlin implementation (package `expo.modules.{meditationaudio,meditationpopup}`) matching the same `src/` JS contract: meditation-audio uses Media3/ExoPlayer (`ConcatenatingMediaSource2` + `SilenceMediaSource` for the composed timeline), a foreground `MediaSessionService`, AES-256-GCM encrypted cache (AndroidKeyStore), and Health Connect `MindfulnessSessionRecord` for mindful minutes; meditation-popup hosts the RN bar/sheet components via `ReactHost.createSurface` inside a `BottomSheetBehavior`. The same pure-helper discipline applies — pure logic (`WireFormat`, `ComposedTimeline`, `PlaybackState`, `PopupRootResolver`) lives in plain Kotlin with JVM JUnit tests under `android/src/test/`, mirroring the Tuist tests. Health Connect forces app `android.minSdkVersion` ≥ 26 (set in `app.json` build-properties). Design notes: `docs/plans/2026-06-19-android-native-modules-design.md`.

## Key patterns

- Screens are presentational — they receive data/functions as props and own no side effects. Routes fetch data via hooks and pass it down.
- `Async<T>` discriminated union for every data-fetching hook: `{ status: 'loading' } | { status: 'ready', data: T } | { status: 'error', error: Error }`.
- `ReflectionGuard` (`src/navigation/reflectionGuard.ts`) — claim/reset pattern prevents duplicate reflection navigation from rapid finished-listener fires.
- Playback store persists only resume metadata (`nowPlaying`, `lastProgress`, `lastProgressByLesson`); live session state (`playbackState`, `isPlaying`, `progress`) is in-memory only.
- Immutable patterns throughout — Zustand `set` always returns new state objects, `ReadonlyArray` on public interfaces.

## Shared application engine

Shanks Awareness Training, a separate private repository that includes this one as a git
submodule, imports the existing service and native module implementations by relative path, so
keep module paths and export names stable. The shared player controller lives in `src/playback/PlayerRoute.tsx`
and accepts a presentational `PlayerView` and fallback app name. The root lifecycle hook is
`src/navigation/useSessionLifecycle.ts`. Catalog selection is explicit in `src/supabase/catalog.ts`;
legacy BecomingOne names and behavior remain the default.
Every non-SDK runtime dependency here must also be in Shanks' `dependencies` with the same range;
`file:` links match when they resolve to the same directory. The shared dependency guard
(`node scripts/shared/check-meditation-shared-deps.mjs --shanks <Shanks app dir>`, GOO-795) fails
otherwise, because Shanks bundles this source against its own `node_modules`; without a Shanks
checkout it skips. SDK-owned packages (expo's
`bundledNativeModules.json`, `expo`, `expo-*`, `@expo/*`, `@react-native/*`, `react`,
`react-dom`, `react-native`) are exempt: `npx expo install --check` governs them per app. So are the
five `@react-native-firebase/*` packages, which Shanks must not declare: it resolves them to stubs
and links no Firebase (GOO-1014).
