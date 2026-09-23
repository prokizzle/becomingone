# Decision: Testing Strategy

## Context

The app mixes three kinds of code: TypeScript routes, hooks and pure helpers; Swift in the
two iOS modules; and Kotlin in the two Android modules. CI runs on the monorepo's
self-hosted Linux pool, which has no Xcode or Android SDK.

## Decision

Test each layer where it can run, and put logic where its test runner can reach it.

- **Jest for TypeScript.** `jest.config.js` uses `jsdom`, `jest.setup.ts`, and `babel-jest`
  with `rootMode: 'upward'`, which resolves the app's own `babel.config.js`
  (`babel-preset-expo` and the Flow-strip plugin) because the repository root has no Babel
  config, plus the dynamic-import plugin. App tests are `.test.ts` files under
  `src/` and `plugins/`, mostly beside the code they cover. The exceptions: the
  `src/firebase/nextLesson/` helpers are tested from `src/firebase/` (for example
  `computeCourseLocks.test.ts`, `pickTodayCardData.test.ts`), with only
  `publishedMillis.test.ts` inside `nextLesson/`, and `src/firebase/hooks.test.ts` and
  `subscriptions.test.ts` each cover several hook files. There are no component render
  tests. Tests cover pure helpers (`nextLesson/*`, `sessionReuse`, `chunkUrl`, `redactUrl`,
  `catalog`, `mappers`, `identityConflict`, `channelReady`, screen data files), the store and
  its migrators, `playbackManager` with the native module mocked, the Firebase hooks, and the
  Health Connect config plugin.
- **Coverage is a floor, not a target.** `collectCoverageFrom` is `src/**/*.{ts,tsx}` minus
  four Supabase network files (`config.ts`, `content.ts`, `reflections.ts`, `auth.ts`). The
  global thresholds are 14% statements, 12% branches, 11% functions, 13% lines.
- **Tuist and XCTest for Swift.** Each package has a `Project.swift` whose framework target
  lists its sources by hand and leaves out the Expo and LNPopupController bridge files, plus a
  `Tests/` target. Run locally with `tuist generate && tuist test`; the `tuist-native-test`
  skill wraps this. `.claude/settings.json` runs `tuist build` after any edit to a `.swift`
  file under `packages/*/ios/`.
- **JVM JUnit for Kotlin.** Pure Kotlin (`WireFormat`, `ComposedTimeline`, `PlaybackState`,
  `PopupRootResolver`) has tests under `android/src/test/`.
- **CI.** `.github/workflows/becomingone.yml` runs a matrix over this app and Shanks
  Awareness Training: `npm ci --legacy-peer-deps`, `npm run typecheck`, an `expo export` for
  iOS and Android with source maps followed by the license-coverage check, and
  `npm run test:coverage`. It is path-filtered and not a required check. Swift and Kotlin
  tests and `npm run lint` are not run in CI.
- **Review agents.** `.claude/agents/playback-invariants-reviewer.md` and
  `.claude/agents/expo-tuist-parity-checker.md` audit changes to the playback path and to
  the Swift bridge files.

## Rationale

The reasons are recorded in several places:

- `jest.setup.ts`: component rendering is blocked in Node because React Native 0.85.3 ships
  Flow `import typeof` syntax, which explains why only non-render tests exist.
- `jest.config.js` and the Supabase plan: the excluded files are "integration-shaped (native
  client construction + module-load env throw), not pure units", tested "via the typed
  mappers and manual smoke", mirroring the GoodParts exclusion of its Supabase config.
- The `.github/workflows/becomingone.yml` comment: the thresholds are a ratchet from a low
  baseline ("131 tests, ~8% baseline"), to be raised "as coverage grows toward 100%".
- `CLAUDE.md` and the `extract-pure-helper` skill: pure helpers are extracted out of the
  bridge files "so production code and the standalone Tuist test target share the same code
  path"; Tuist tests "need macOS + Xcode and aren't wired into CI".
- The workflow header: path-filtered because it is not required, since "a skipped required
  check never reports and blocks the merge".

## Alternatives Considered

Alternatives not documented in existing codebase.

## Outcomes

The Supabase spec and plan call for keeping `.ts` sources at 100% coverage; the enforced
thresholds are far below that. See also
[Decision: Testing Strategy: 100% on Pure `.ts`, No Render Tests](../../../goodparts/context/decisions/011-testing-strategy.md)
in the GoodParts mesh, whose render-test position is similar and whose coverage gate is not.

## Related

- [Project Intent](../intent/project-intent.md)
- [Decision: Technology Stack](001-tech-stack.md)
- [Decision: Local Expo Native Modules with iOS and Android Parity](005-local-native-modules.md)
- [Decision: Thin Routes and Presentational Screens](016-thin-routes-presentational-screens.md)
- [Pattern: Pure Native Helper Namespace](../knowledge/patterns/pure-native-helper-namespace.md)
- [Pattern: Pure TypeScript Helper Module](../knowledge/patterns/pure-typescript-helper.md)
- [Pattern: Route Container and Presentational Screen](../knowledge/patterns/route-container-presentational-screen.md)
- [Decision: Testing and CI](../../../shanks-awareness/context/decisions/012-testing-and-ci.md)
  — Shanks mesh: the other half of the same CI matrix.
- [CLAUDE.md](../../../../CLAUDE.md) — "CI": required checks and path filters for the monorepo.
- [Decision: Unfiltered Required Checks with In-Job Skip Detection](../../../../context/decisions/008-required-checks-in-job-skip.md)
  — root mesh.

## Status

- **Created**: 2026-09-23 (Phase: Intent)
- **Status**: Accepted
- **Note**: Documented from existing implementation
