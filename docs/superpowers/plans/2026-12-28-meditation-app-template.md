# Meditation App Template Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn `becomingone` into `meditation-app-template`: a neutral, config-driven Expo meditation app (Today, Library, Course, Player, History, Settings) built on the published `@prokizzle/*` kit packages, usable as a GitHub template and with `npx create-expo-app --template`.

**Architecture:** Work on branch `template` in a clone of `prokizzle/becomingone` (history kept). Strip IFS and product features first, then move config and branding into `meditation.config.ts`, then replace the local catalog, Firebase and Supabase code with `@prokizzle/meditation-catalog`, then replace the local playback engine and JS mini player with `@prokizzle/meditation-playback` and the native `@prokizzle/expo-meditation-player`. Last, package it for `create-expo-app` and rebuild CI. Each task leaves typecheck and Jest green.

**Tech Stack:** Expo SDK 58 (`expo ~58.1.5`), React Native 0.88.2, React 19.3.0, expo-router 58.1.x, TypeScript, Jest 30 + jest-expo, zustand 5, the five `@prokizzle/*@^0.1.0` packages, AsyncStorage, biome.

**Spec:** `/Users/nicholasprokesch/repos/expo-meditation-kit/docs/superpowers/specs/2026-12-27-expo-meditation-kit-design.md` (Goal 2, Decided shape 4, settled call "Template scope").

**Code map** (line-level, read before each task): `/private/tmp/claude-501/s/773427866180/scratchpad/tmplmap/{screens,brand,services,infra,critic}.md`. Where `critic.md` corrects another map, `critic.md` wins. The working wiring reference is `/Users/nicholasprokesch/repos/expo-meditation-kit/apps/example` (`index.ts`, `src/wiring.ts`, `src/playSession.ts`, `src/FullPlayer.tsx`, `src/MiniPlayerBar.tsx`, `src/registerPlayerViews.tsx`, `src/bundledCatalog.ts`, `app/_layout.tsx`).

## Global Constraints

- License AGPL-3.0-only, copyright Nick Prokesch. The README says generated apps inherit AGPL.
- Dependencies: `expo ~58.1.5`, `react-native 0.88.2`, `react 19.3.0`, `@prokizzle/meditation-catalog`, `meditation-health`, `meditation-playback`, `expo-meditation-audio`, `expo-meditation-player` all at `^0.1.0`. No `file:` dependencies, no `workspaces`.
- Strict peer install: delete `.npmrc` (`legacy-peer-deps`). `npm install` must succeed without it.
- No Firebase, Supabase, Sentry, auth, accounts, paywall, onboarding, reflections, dialogue or Parts. No web target.
- No `BecomingOne`, `Becoming One`, `becomingone`, `feelingmindful`, `com.feelingmindful.*`, `goodparts`, `GoodParts`, `Susanna`, the old teacher's name, `SAT-`/`BOI-`/`GOO-` tracker ids, or IFS terms (`IFS`, `Internal Family Systems`, `protector`, `exile`, `firefighter`, `Self-energy`, "parts work") in the tree outside `docs/superpowers/`. Git history is kept as is (spec non-goal: no rewrite of `becomingone` history).
- iOS deployment target 17.0, Android minSdk 26, CocoaPods, because `expo-meditation-player` needs the `LNPopupController` pod. Prebuild uses CocoaPods by default. Do not set `ios.useCocoaPods`: no package reads it and the SDK 58 schema rejects it, so `expo-doctor` fails (ratified in Task 9; `app.config.test.ts` guards it).
- The player is the native `expo-meditation-player` (map option B). There is no `app/player/[id]` route and no JS `MiniPlayerHost`.
- No closing bell: becomingone never rang one (`critic.md` 1.15). This revises the spec's settled call. Sessions use `targetDurationMs = recordedMs`.
- Storage keys all start with `config.storageNamespace` (default `meditation-app`).
- Commits as Nick Prokesch <nick@prokes.ch> on branch `template`. Never commit on `main` (a hook blocks it; never use `ALLOW_MAIN_COMMIT`). Never push, rename repos, change GitHub settings or publish; Task 10 asks Nick first.

## Review Focus

1. First launch with no network, or with an unreachable `catalog.url`: the bundled sample catalog shows and plays; no crash, no empty Library. Test in Task 6.
2. A project generated with `create-expo-app --template ./` installs with strict peers, has its placeholders replaced, and typechecks. Test in Task 8.
3. A catalog theme or `coverKey` the config does not know: the default cover renders; no crash. Test in Task 3.
4. Relaunch with a saved session: the mini player shows, and tapping play reloads and resumes the session through `startSession`. Test in Task 5.
5. "Start fresh" in Settings clears playback state, the practice log and the catalog cache, and dismisses the native player. Tests in Tasks 2 and 5.

---

### Task 1: Strip IFS, product and account features

**Files:**
- Delete: `app/(tabs)/parts.tsx`, `app/reflection/`, `app/dialogue/`, `app/onboarding/`, `app/modal.tsx`, `app/+html.tsx`; screens for Parts, Dialogue, Reflection and onboarding (`screens.md` §2 "drop" table); `src/state/onboardingStore*`, `src/navigation/{OnboardingGate*,onboardingGate*,reflectionGuard*,useNavigateOnce*}`; `src/observability/`; `src/account/` except reset (`becomingOneReset*`); `components/`, `constants/`; `context/`, `docs/supabase-backend-spec.md`, `docs/*` other than `docs/superpowers/`; `fastlane/`; `tools/`; `.claude/`; web deps `react-native-web`, `react-dom`; `@sentry/react-native`; `expo-status-bar`, `expo-web-browser`, `xstate`, `@xstate/react`, `semver`, `expo-updates`
- Modify: `app/_layout.tsx`, `app/(tabs)/_layout.tsx`, `app/settings.tsx`, `app/+not-found.tsx`, `src/navigation/useSessionLifecycle.ts`, `src/screens/{Home,Player,Settings}.tsx` and their parts, `src/practiceLog/{store,deviceLog}.ts` comments, `jest.config.js`, `package.json`

**Interfaces:**
- Produces: routes `app/_layout.tsx`, `app/(tabs)/{_layout,index,library,you}.tsx`, `app/course/[id].tsx`, `app/player/[id].tsx` (until Task 5), `app/settings.tsx`, `app/+not-found.tsx`. `useSessionLifecycle()` keeps only the finished-session → `recordSession` path.

- [ ] **Step 1: Write the failing test** `src/stripped.test.ts`: reads every tracked file under `app/` and `src/` (not tests) and asserts none imports `@sentry/react-native`, `src/observability`, `onboarding`, `reflection`, `dialogue` or `Parts`; and that `app/(tabs)/_layout.tsx` declares exactly the tabs `index`, `library`, `you`.
- [ ] **Step 2:** Run `npx jest src/stripped.test.ts`; it fails.
- [ ] **Step 3:** Delete and edit per `screens.md` §1 "Route-level strip list" and §5, `services.md` §4 (Sentry) and §3 (auth, deletion), `critic.md` 1.6 to 1.8 and 1.13. Settings keeps "Start fresh" and the licenses screen; "Delete my data" goes. `useSessionLifecycle` drops auth, account holds, the reflection push and the talk branch (`critic.md` §4 lines). Remove `HomeNoteCard`, the `PlayerSessionLengthController` and the `kind: 'talk'` prop. Remove tests that only cover deleted code; keep the rest passing.
- [ ] **Step 4:** Run `npx tsc --noEmit` and `npx jest`; both pass. `git grep -n -i 'sentry\|onboarding\|reflection' -- app src ':!*.test.*'` returns only the practice log's reflection API, which Task 2 removes.
- [ ] **Step 5: Commit:** `refactor: remove IFS, onboarding, reflection and account features`.

### Task 2: Practice log, History tab and "Start fresh"

**Files:**
- Modify: `src/practiceLog/{deviceLog,records,store,router}.ts` (+ tests), `app/(tabs)/you.tsx` → rename to `app/(tabs)/history.tsx`, `src/screens/You*` → `src/screens/History*`, `src/navigation/useSessionLifecycle.ts`
- Create: `src/practiceLog/appLog.ts`, `src/practiceLog/PlayedLessonsProvider.tsx`, `src/device/reset.ts` (+ tests)
- Delete: `src/firebase/{AccountPlayedLessonIdsProvider,PlayedLessonIdsContext,usePlayedLessonIds,useRecentReflections,reflections}*`, `src/account/becomingOneReset*`

**Interfaces:**
- Produces:
  - `appPracticeLog: DevicePracticeLog` in `appLog.ts`, created with prefix `` `${NAMESPACE}:log-v1:` `` where `NAMESPACE = 'meditation-app'` until Task 3 swaps in `config.storageNamespace`
  - `DevicePracticeLog` methods: `recordSession(s: { lessonId: string; durationSeconds: number; completed: boolean; clientSessionId: string }): Promise<void>`, `subscribeFinishedLessons(cb: (ids: ReadonlySet<string>) => void): () => void`, `subscribeRecentSessions(limit: number, cb: (sessions: StoredSession[]) => void): () => void`, `clearAll(): Promise<void>`
  - `<PlayedLessonsProvider>` and `usePlayedLessonIds(): ReadonlySet<string>` (finished lessons, not reflected ones)
  - `resetDevice(deps: { clearPlayback(): Promise<void>; clearLog(): Promise<void>; clearCatalogCache(): Promise<void> }): Promise<void>` and `RESET_COPY: { title: string; message: string; confirm: string }`
  - History screen props: `{ stats: { sessions: number; minutes: number; streakDays: number }; calendar: CalendarDay[]; recent: { lessonId: string; title: string; minutes: number; at: Date }[] }`

- [ ] **Step 1: Write failing tests:** `deviceLog.test.ts`: `subscribeRecentSessions returns newest first and at most limit`; `subscribeFinishedLessons includes a lesson after a completed session and not after an incomplete one`; the reflection tests are deleted. `reset.test.ts`: `resetDevice calls all three clears, and a failing clear does not stop the others but rejects afterwards`. `history.test.tsx`: `streakDays counts consecutive days ending today; a gap resets it` and `stats sum sessions and minutes from the log`.
- [ ] **Step 2:** Run them; they fail.
- [ ] **Step 3: Implement** per `critic.md` 1.3 to 1.5 and §3. Remove the reflection API (`saveReflection`, `subscribePlayedLessons`, `subscribeRecentReflections`, `StoredReflection`, mood limits, the `reflection:` key). Rename the tab to History (icon `calendar`), drop the profile row and the sample data in `youData.ts`. Settings' "Start fresh" calls `resetDevice` with the current playback and catalog clears (Task 4 and Task 5 rewire them), then `router.replace('/')`.
- [ ] **Step 4:** `npx tsc --noEmit` and `npx jest` pass.
- [ ] **Step 5: Commit:** `feat: history tab and played lessons from the on-device practice log`.

### Task 3: `meditation.config.ts`, app config, theme and branding

**Files:**
- Create: `meditation.config.ts`, `app.config.ts`, `app.config.test.ts`, `src/theme/themes.ts` (+ test), `src/theme/fonts.ts`, `assets/icon.png`, `assets/adaptive-icon.png`, `assets/splash.png` (neutral placeholders)
- Modify: `app.json` (minimal), `src/theme/{tokens,coverFromTheme,Cover,Icon,iconNames,interFace}.ts(x)`, `src/screens/library/libraryFilters.ts`, every kept file with a brand string (`brand.md` §6.1, `critic.md` §4), `eas.json` (generic profiles, no ids), `plugins/`
- Delete: `assets/app-icon.icon/`, `plugins/withLegacyAppIcon.js`, branded assets, `scripts/shared/withMobileNotices.cjs` and its notice scripts and `mobile-license-sources.json`, `GoogleService-Info.plist`/`google-services.json` references

**Interfaces:**
- Produces `meditation.config.ts` default export of type `MeditationConfig` = `brand.md` §7's type with these changes: no `fonts.*.file` (fonts are fixed files, below), no `icons.ios`/`icons.favicon`, `catalog: { url: string | null; name: string; floor: 'standard' | 'none' }`, and `library: { sequentialCourses: boolean }`. Placeholder values (Task 7 relies on them): `app.name: 'Hello App Display Name'`, `app.slug: 'helloworld'`, `app.scheme: 'helloworld'`, `ids.ios: 'com.example.helloworld'`, `ids.android: 'com.example.helloworld'`, `storageNamespace: 'helloworld'`, `catalog: { url: null, name: 'sample', floor: 'standard' }`, `library.sequentialCourses: true`, health strings built from `app.name`.
- `src/theme/themes.ts`: `coverKeyForTheme(theme: string | null | undefined, seed?: string): string` (unknown → `config.defaultCover`), `themeLabelFor(theme: string): string`, `THEME_FILTERS: readonly string[]` (`['All', ...config.themes.map(t => t.label)]`).
- `src/theme/fonts.ts`: static `require`s of `assets/fonts/{Serif-Regular,Serif-Italic,Sans-Regular,Sans-Medium,Sans-SemiBold,Sans-Bold}.ttf|otf` (Lora and Inter, OFL, with their license files in `assets/fonts/`); the families named in `config.fonts`.
- `BO` in `tokens.ts` stays as the export name, built from `config.colors` (44 importers unchanged).

- [ ] **Step 1: Write failing tests:** `app.config.test.ts`: calling the default export returns `ios.bundleIdentifier === 'com.example.helloworld'`, `android.package === 'com.example.helloworld'`, plugins include `@prokizzle/expo-meditation-audio`, `@prokizzle/meditation-health`, `react-native-legal`, and `expo-build-properties` with iOS `17.0`/Android `26`; no plugin name contains `firebase`, `sentry` or `supabase`; no `web` key. `themes.test.ts`: `an unknown theme falls back to the default cover`; `every configured theme maps to a defined cover`; `THEME_FILTERS starts with All`. `tokens.test.ts` drops its IFS role assertions.
- [ ] **Step 2:** Run them; they fail.
- [ ] **Step 3: Implement** per `brand.md` §1 to §8 and `critic.md` 1.10 to 1.14. Neutral default theme: calm blue-grey palette, themes `focus`, `sleep`, `breath`, `body` with matching covers. `app.config.ts` spreads the incoming `config` first, then applies `meditation.config.ts`, and does not set `ios.useCocoaPods` (see Global Constraints; amended in Task 9). Ship `app.json` = `{"expo":{"name":"Hello App Display Name","slug":"helloworld"}}`. Prove `npx expo config --type public` loads the `.ts` import (fallback: `meditation.config.js` with JSDoc types). Replace every brand string in kept files.
- [ ] **Step 4:** `npx tsc --noEmit`, `npx jest`, and `npx expo config --type public` pass; `git grep -n -i -E 'becoming ?one|feelingmindful|goodparts|susanna' -- . ':!docs/superpowers' ':!package-lock.json'` returns nothing.
- [ ] **Step 5: Commit:** `feat: one config file for name, ids, colors, themes and catalog`.

### Task 4: Expo upgrade and the kit catalog

**Files:**
- Create: `src/wiring.ts`, `src/data/{asyncResult,catalogHooks,progress}.ts` (+ tests), `jest.setup.ts` mocks
- Modify: `package.json`, `package-lock.json` (regenerated), the screens and routes that import `src/firebase` (`services.md` §11b, §11c), `src/playback/*` type imports (`Meditation`, `Chunk`, … now from `@prokizzle/meditation-catalog`), `metro.config.js` (drop `watchFolders`), `app/settings.tsx` (catalog clear)
- Delete: `.npmrc`, `src/firebase/`, `src/supabase/`, `src/catalog/`, Firebase and Supabase deps, `react-native-url-polyfill`, `src/firebase/talkAsMeditation*`, `pickNextUnplayedLessonId*`, `sortCoursesByPublishedAt*`

**Interfaces:**
- Consumes: `createCatalogReader`, `createCatalogContent`, `STANDARD_FLOOR`, `NO_FLOOR`, `Course`, `Meditation`, `Chunk`, `CatalogContent` from `@prokizzle/meditation-catalog`.
- Produces in `src/wiring.ts` (Task 5 adds the playback exports): `storage: KeyValueStorage` (AsyncStorage), `env: AppEnvironment`, `catalogReader`, `content: CatalogContent`, `clearCatalogCache(): Promise<void>`. The catalog URL is `process.env.EXPO_PUBLIC_CATALOG_URL ?? config.catalog.url`; when both are null, Task 6's bundled catalog is used (until then, `fixtures/catalog.json` from `@prokizzle/meditation-catalog`).
- `src/data/catalogHooks.ts`: `useCourses(): AsyncResult<Course[]>`, `useMeditations(): AsyncResult<Meditation[]>`, `useSingleMeditations(): AsyncResult<Meditation[]>` (meditations in no course), `useCourseDetail(id: string): AsyncResult<{ course: Course; lessons: Meditation[] }>`, `useMeditationDetail(id: string): AsyncResult<{ meditation: Meditation; chunks: Chunk[] }>`. `AsyncResult<T> = { status: 'loading' } | { status: 'error'; error: Error } | { status: 'ready'; data: T }`.
- `src/data/progress.ts`: `pickTodayCardData`, `computeCourseLocks` (honours `config.library.sequentialCourses`), `countDoneInCourse`, `sortCoursesForLibrary`, `computeLessonStatuses`, signatures unchanged from `src/firebase`.

- [ ] **Step 1: Write failing tests:** `catalogHooks.test.tsx` against an in-memory `CatalogContent`: `useSingleMeditations excludes course members`; `useCourseDetail returns lessons in course order`; `a reader error gives status error, not a crash`. `progress.test.ts`: the ported tests from `src/firebase` plus `sequentialCourses false unlocks every course`.
- [ ] **Step 2:** Run them; they fail.
- [ ] **Step 3: Implement.** Upgrade with `npx expo install expo@~58.1.5` then `npx expo install --fix`; set `react-native` 0.88.2 and `@expo/ui ^58.2.1` (`critic.md` 1.9); add the five kit packages; delete `.npmrc` and reinstall strictly. Add `jest.mock('@prokizzle/expo-meditation-player')` and `jest.mock('@prokizzle/expo-meditation-audio')` in `jest.setup.ts`. Repoint screens to `src/data`. The old `src/playback` keeps working on the old local `packages/meditation-*` until Task 5, with its catalog types now imported from the kit.
- [ ] **Step 4:** `rm -rf node_modules && npm install` (no legacy flag) succeeds; `npx tsc --noEmit`, `npx jest` and `npx expo-doctor` pass (or each doctor warning is explained in the report).
- [ ] **Step 5: Commit:** `feat: read the catalog through @prokizzle/meditation-catalog`.

### Task 5: Kit playback and the native player

**Files:**
- Create: `index.ts`, `src/player/{viewNames,registerPlayerViews,startSession,FullPlayer,MiniPlayerBar,useNativePlayerDock}.ts(x)` (+ tests)
- Modify: `package.json` (`main: "index.ts"`), `src/wiring.ts`, `app/_layout.tsx`, `app/(tabs)/{_layout,index,library}.tsx`, `app/course/[id].tsx`, `src/navigation/useSessionLifecycle.ts`, `src/screens/Player.tsx`, `src/screens/player/{Scrubber,scrubberMath}.ts(x)`, `src/theme/primitives` `MiniPlayer` (`coverKey`), Home and Library mini-player insets
- Delete: `src/playback/` (all, including `PlayerRoute.tsx` and `MiniPlayerHost.tsx`), `app/player/`, `packages/`

**Interfaces:**
- Consumes: `createPlaybackStore`, `createPlaybackManager`, `forgetPlayback`, `resolveChunkSpecs`, selectors, `isMiniPlayerVisible`, `miniPlayerToggleAction`, `clampProgress`, `formatClock` from `@prokizzle/meditation-playback`; `MeditationAudio` from `@prokizzle/expo-meditation-audio`; `MeditationPlayer` from `@prokizzle/expo-meditation-player`; `content` from Task 4.
- Produces:
  - `src/wiring.ts` adds `playbackStore` (key `` `${config.storageNamespace}:playback` ``), `playbackManager` (`engine: MeditationAudio`, `randomId: randomUUID` from expo-crypto, no reporter), `clearPlayback(): Promise<void>` (= `forgetPlayback` + `MeditationPlayer.dismiss()`)
  - `startSession(meditationId: string): Promise<void>`: detail via `content`, `resolveChunkSpecs`, `loadSession` with `targetDurationMs = recordedMs`, then `MeditationPlayer.mount({ barComponent, playerComponent })` and `open()`
  - `PLAYER_BAR = 'MeditationPlayerBar'`, `PLAYER_FULL = 'MeditationPlayerFull'` in `viewNames.ts`; both registered in `index.ts` before `import 'expo-router/entry'`
  - `useNativePlayerDock()`: mounts the bar when `isMiniPlayerVisible(...)` turns true after hydration, dismisses it when false, and forwards `progress` to `MeditationPlayer.setProgress`

- [ ] **Step 1: Write failing tests:** `startSession.test.ts` with a fake content and manager: `loads the session with targetDurationMs equal to the recorded length`; `mounts and opens the native player`; `an unknown meditation id rejects without mounting`. `useNativePlayerDock.test.tsx`: `a hydrated store with a saved session mounts the bar`; `a finished session dismisses it`. `miniPlayer.test.ts`: `after relaunch, tapping play with no loaded session calls startSession for the saved lesson`. `reset.test.ts` (extend): `Start fresh dismisses the native player`.
- [ ] **Step 2:** Run them; they fail.
- [ ] **Step 3: Implement** per `screens.md` §3 to §6 (option B) and `critic.md` 1.1, 1.2, 1.15 and §3, following the kit example's files. Today, Library and Course call `startSession` instead of `router.push('/player/…')`. `FullPlayer` renders `src/screens/Player.tsx` from the store and looks up mantra and course label with `content.getMeditation`. `useSessionLifecycle` uses `playbackManager.addFinishedListener` to call `appPracticeLog.recordSession`.
- [ ] **Step 4:** `npx tsc --noEmit` and `npx jest` pass; `git grep -n "src/playback\|packages/meditation\|@feelingmindful" -- . ':!docs/superpowers' ':!package-lock.json'` returns nothing.
- [ ] **Step 5: Commit:** `feat: play sessions through @prokizzle/meditation-playback and the native player`.

### Task 6: Bundled sample catalog

**Files:**
- Create: `assets/catalog/` (catalog.json + generated tone mp3s named by sha256), `scripts/gen-sample-catalog.mjs`, `src/data/bundledCatalog.ts` (+ test), `src/data/catalogAssets.generated.ts`
- Modify: `src/wiring.ts`, `package.json` (`expo-file-system`, `expo-asset`)

**Interfaces:**
- Produces `bundledCatalogUrl(): Promise<string>` (a `file://` URL to `catalog.json` with its audio beside it). `src/wiring.ts` uses it when the configured URL is null, and falls back to it when a configured URL fails and there is no cached copy.

- [ ] **Step 1: Write failing tests:** `bundledCatalog.test.ts`: `with no catalog URL the reader reads the bundled catalog`; `when the configured URL fails and nothing is cached, the bundled catalog is used`; `when the configured URL fails but a cached copy exists, the cache is used`.
- [ ] **Step 2:** Run them; they fail.
- [ ] **Step 3: Implement** following the kit example's `bundledCatalog.ts` and `gen-tones.mjs`: two courses of two lessons and two singles in the four default themes, short sine tones only (no voice, no third-party audio), validated with Meditation Studio's catalog check as in the kit plan's Task 2 Step 4.
- [ ] **Step 4:** `npx jest` and `npx tsc --noEmit` pass.
- [ ] **Step 5: Commit:** `feat: bundled sample catalog for first launch`.

### Task 7: create-expo-app and GitHub template packaging

**Files:**
- Create: `gitignore` (template copy of `.gitignore`), `.create-expo.json`, `scripts/init.mjs` (+ test), `README.md` (rewrite), `AGENTS.md` and `CLAUDE.md` (short, template-focused)
- Modify: `package.json` (`name: "meditation-app-template"`, `scripts.start: "expo start --dev-client"`, `ios`/`android` = `expo run:*`, `init`), `.gitignore`

**Interfaces:**
- `.create-expo.json` = `{ "renamePatterns": ["!**/node_modules", "app.json", "meditation.config.ts"] }`.
- `npm run init -- --name "My App" --id com.me.myapp`: replaces the placeholder tokens (`Hello App Display Name`, `HelloWorld`, `helloworld`, `com.example.helloworld`) in `app.json` and `meditation.config.ts` for GitHub-template users, then deletes `.create-expo.json` and `gitignore`.

- [ ] **Step 1: Write failing test** `scripts/init.test.mjs` (node:test): on a temp copy, `init` with name `My App` and id `com.me.myapp` leaves no placeholder token in either file and sets `ids.ios` to `com.me.myapp`; running it twice changes nothing the second time.
- [ ] **Step 2:** Run `node --test scripts/init.test.mjs`; it fails.
- [ ] **Step 3: Implement.** README: what it is, the two ways to start (`npx create-expo-app my-app --template https://github.com/prokizzle/meditation-app-template`, or "Use this template" then `npm run init`), editing `meditation.config.ts`, pointing `catalog.url` at a Meditation Studio catalog, `npx expo run:ios` (no Expo Go), mindful minutes, AGPL and what it means for apps built from it, links to the kit and Meditation Studio.
- [ ] **Step 4:** `node --test scripts/` passes; `cmp gitignore .gitignore` succeeds.
- [ ] **Step 5: Commit:** `feat: package for create-expo-app and GitHub templates`.

### Task 8: Tooling, CI and brand gate

**Files:**
- Create: `scripts/check-brand.mjs` (+ test, adapted from the kit's), `scripts/smoke-template.sh`, `.github/workflows/ci.yml` (replaces the three old workflows)
- Modify: `jest.config.js`, `biome.json`, `tsconfig.json`, `package.json` scripts (`typecheck`, `lint`, `test`, `check:brand`, `smoke:template`)
- Delete: `scripts/shared/*` no longer used (`infra.md` §5), `.github/workflows/*` old files, `__mocks__/` entries for removed modules

**Interfaces:**
- `scripts/smoke-template.sh`: `npx create-expo-app@5.1.11 "$TMP/gen" --template ./ --no-install`, then in `gen`: `npm install` (strict), `npx expo config --type public`, `npx tsc --noEmit`, and assert that no placeholder token and no `.create-expo.json` remain and that `check:brand` passes on the generated tree.

- [ ] **Step 1: Write failing tests:** `check-brand.test.mjs` with the term list from Global Constraints (the teacher's name stored reversed, as in the kit); `a clean tree passes`; each term is caught.
- [ ] **Step 2:** Run them; they fail.
- [ ] **Step 3: Implement.** CI on ubuntu: `npm ci`, typecheck, lint, jest with coverage, `check:brand`, `node --test scripts/`, `smoke:template`; on macos: `npx expo prebuild -p ios --clean` and an `xcodebuild` simulator build; on ubuntu with Java 17: `npx expo prebuild -p android --clean` and `./gradlew assembleDebug`. No secrets. Actions pinned by commit SHA. Typecheck runs `npx expo customize tsconfig.json` first or excludes `.expo/types` (`critic.md` §5.9).
- [ ] **Step 4:** All of Step 3's ubuntu commands pass locally; `bash scripts/smoke-template.sh` passes; `gitleaks dir . --redact` finds nothing.
- [ ] **Step 5: Commit:** `ci: one workflow, template smoke test and brand gate`.

### Task 9: Native builds and a run on device

- [ ] **Step 1:** `npx expo prebuild --clean`, then `npx expo run:android --variant debug` builds, and `xcodebuild` builds the iOS app for the simulator (the local Simulator runtime may be too old to run it; then record that and rely on CI).
- [ ] **Step 2:** Where a simulator or emulator can run: launch, check Today, Library and Course list the sample catalog, play a single to the end, see it in History, relaunch and see the mini player, tap play and resume, use Start fresh. Record each result, or "not run" with the reason.
- [ ] **Step 3:** `npx expo-doctor` passes.
- [ ] **Step 4: Commit** any fixes: `fix: issues found on device`.

### Task 10: Hand-off (each step needs Nick's yes)

- [ ] Ask Nick: push `template` and open a PR into `becomingone` `main` (never `--draft`); merge after CI passes.
- [ ] Ask Nick: rename `prokizzle/becomingone` to `prokizzle/meditation-app-template` (`gh repo rename`), set the template flag (`gh repo edit --template`), update the description and topics. GitHub redirects the old URL, so SAT's pinned submodule keeps working (prokizzle/private-app issue #2 covers moving SAT off it).
- [ ] Ask Nick: run `npx create-expo-app test-app --template https://github.com/prokizzle/meditation-app-template` from GitHub and report the result.
