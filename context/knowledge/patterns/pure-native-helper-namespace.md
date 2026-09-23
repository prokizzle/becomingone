# Pattern: Pure Native Helper Namespace

## Description

Each native module keeps its pure logic in one dependency-free namespace per platform: a
Swift `enum` or a Kotlin `object`. The bridge files, which depend on `ExpoModulesCore`,
`LNPopupController` or Android framework types, call into that namespace instead of holding
the logic themselves. The standalone test targets (Tuist and XCTest on iOS, JVM JUnit on
Android) compile only the namespace side, so production and tests run the same code.

## When to Use

- Adding a helper to `MeditationAudioModule.swift`, `MeditationPopupModule.swift`,
  `PopupHost.swift` or `RNViewControllerAdapter.swift` that uses none of their framework types.
- Adding a calculation or mapping to the Android module or engine that needs no Android
  framework type.
- Reviewing a native diff: the `expo-tuist-parity-checker` agent flags logic added to an
  excluded bridge file.

## Pattern

The iOS steps come from `.claude/skills/extract-pure-helper/SKILL.md`:

1. Identify pure logic: no `ExpoModulesCore.Record`, `Module`, `LNPopupController` or
   `UIApplication.shared` side effects.
2. Move it into the package's namespace: `MeditationAudioWireFormat` (audio) or
   `PopupRootResolver` (popup).
3. Call it from the bridge file as `Namespace.helper(...)`; never keep a copy in the bridge.
4. Reshape inputs to drop Expo-only types (for example `[ChunkSpec]` becomes `[Double]` of
   durations).
5. Add the file to the `sources` list in `Project.swift` if it is new; the Tuist target lists
   sources by hand.
6. Write XCTest cases for every branch.
7. Run `tuist generate && tuist test` in the package (the `tuist-native-test` skill).
8. Check that the Expo build path still compiles: `npm run typecheck`, plus
   `npx expo prebuild --clean && npx expo run:ios` when the change is risky.

Two further conventions come from elsewhere:

- **Android.** `docs/plans/2026-06-19-android-native-modules-design.md` gives each Android
  module the same split. The audio module's "Pure (JUnit-testable, no Android deps)" side
  mirrors the Swift pure split "so the Tuist-parity discipline carries over to Android (plain
  unit tests)"; in the code it is `WireFormat`, `PlaybackState` and `ComposedTimeline`. The
  popup's pure `PopupRootResolver` "mirrors the Swift pure helper + its tests". Each has a
  JUnit test in the package's `android/src/test/`.
- **Injectable global state.** When a helper reads global UI state, it takes that state as a
  parameter that defaults to `nil`, so tests can pass fixed values. `PopupRootResolver.swift`
  does this with `resolveKeyWindowRoot(in scenes: [UIWindowScene]? = nil)` and
  `resolveActiveScene(in:)`.

## Example

From `packages/meditation-audio/ios/MeditationAudioWireFormat.swift`:

```swift
enum MeditationAudioWireFormat {

    /// Computes silence gap (ms) to insert between chunks so total session
    /// duration matches the user-requested target. Returns 0 when there's
    /// fewer than 2 chunks (no gaps) or when audio already exceeds target.
    static func computeSilenceMs(audioDurationsMs: [Double], targetDurationMs: Double) -> Double {
        let totalAudioMs = audioDurationsMs.reduce(0, +)
        let count = audioDurationsMs.count
        guard count > 1 else { return 0 }
        return max(0, (targetDurationMs - totalAudioMs) / Double(count - 1))
    }
```

From `packages/meditation-audio/ios/MeditationAudioModule.swift`:

```swift
    @MainActor
    private func handlePrepare(chunks: [ChunkSpec], targetDurationMs: Double, metadata: SessionMetadata) async throws {
        cancellables.removeAll()
        strategy?.stop()
        strategy = nil
        // ...
        let silenceMs = MeditationAudioWireFormat.computeSilenceMs(
            audioDurationsMs: chunks.map(\.durationMs),
            targetDurationMs: targetDurationMs
        )
        let domainChunks = try Self.mapChunks(chunks)
```

From `packages/meditation-audio/Tests/MeditationAudioWireFormatTests.swift`:

```swift
    func testComputeSilenceMsDistributesGapEvenly() {
        // 3 chunks × 60s = 180s. Target 300s. 120s / 2 gaps = 60s each.
        XCTAssertEqual(
            MeditationAudioWireFormat.computeSilenceMs(
                audioDurationsMs: [60_000, 60_000, 60_000],
                targetDurationMs: 300_000
            ),
            60_000
        )
    }
```

From `packages/meditation-audio/android/src/main/java/expo/modules/meditationaudio/WireFormat.kt`:

```kotlin
object WireFormat {
  /**
   * Silence (ms) to insert between each adjacent pair of chunks so the composed
   * session reaches [targetDurationMs]. Returns 0 for fewer than 2 chunks, or
   * when the audio already meets/exceeds the target. Mirrors the Swift
   * `computeSilenceMs` exactly: `(target - totalAudio) / (count - 1)`.
   */
  fun computeSilenceMs(audioDurationsMs: List<Double>, targetDurationMs: Double): Double {
    val count = audioDurationsMs.size
    if (count < 2) return 0.0
    val totalAudio = audioDurationsMs.sum()
    val gap = (targetDurationMs - totalAudio) / (count - 1).toDouble()
    return if (gap > 0.0) gap else 0.0
  }
```

## Files Using This Pattern

- `packages/meditation-audio/ios/MeditationAudioWireFormat.swift` — `computeSilenceMs`,
  `wireState`.
- `packages/meditation-popup/ios/PopupRootResolver.swift` — key-window root, active scene
  and bar height, extracted from `PopupHost`.
- `packages/meditation-audio/android/src/main/java/expo/modules/meditationaudio/WireFormat.kt`
  and `ComposedTimeline.kt`, `PlaybackState.kt` — the Android pure side.
- `packages/meditation-popup/android/src/main/java/expo/modules/meditationpopup/PopupRootResolver.kt`
  — the Android popup pure side.
- `packages/meditation-audio/Project.swift`, `packages/meditation-popup/Project.swift` — the
  hand-picked Tuist source lists.
- `packages/meditation-audio/Tests/`, `packages/meditation-popup/Tests/`, and each package's
  `android/src/test/` — the tests that reach the namespace.

## Related

- [Decision: Local Expo Native Modules with iOS and Android Parity](../../decisions/005-local-native-modules.md)
- [Decision: Composed Chunk Playback in the Native Engine](../../decisions/006-composed-chunk-playback.md)
- [Decision: Testing Strategy](../../decisions/011-testing-strategy.md)
- [Feature: Guided Session Playback](../../intent/feature-guided-session-playback.md)
- [Pattern: Pure TypeScript Helper Module](pure-typescript-helper.md)

## Status

- **Created**: 2026-09-23 (Phase: Intent)
- **Status**: Active
- **Note**: Documented from existing implementation
