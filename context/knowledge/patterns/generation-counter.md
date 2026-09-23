# Pattern: Generation Counter for Superseded Async Work

## Description

An integer counter is bumped each time a new request supersedes the previous one. An async
operation captures the counter when it starts and, after every `await`, compares it with the
current value. If they differ, a newer request (or a stop) owns the state now, and the stale
operation returns without writing anything.

## When to Use

- A long async sequence (hydrate, stop the old session, prepare the new one) can be
  overtaken by a newer call or by a cancel before it finishes.
- A toggle starts audio asynchronously and the user can change or stop it in the meantime.
- Prefer it over a boolean when several generations can overlap: only the newest may commit.

## Pattern

1. Keep a private counter next to the state it protects (`loadGeneration`,
   `ambientGeneration`, `fadeToken`).
2. At the start of the operation, bump it (or snapshot it if a later step bumps it) into a
   local constant.
3. Any cancel path (`stop()`, `setAmbientUrl()` with a new URL, a newer `play()`) also bumps
   it.
4. After each `await`, `return` if the local no longer equals the field.
5. In `finally`, clear shared markers only if this operation is still the newest.

## Example

From `src/playback/manager.ts`:

```ts
    // Snapshot the generation BEFORE the hydration await. stop() (and any newer load) bumps
    // it, so a load still waiting here when the user ends the session gives up instead of
    // claiming the lesson and preparing audio afterwards.
    const entryGeneration = this.loadGeneration;
    await this.ensureStoreHydrated();
    if (this.loadGeneration !== entryGeneration) return;
    // ...
    const loadGeneration = this.loadGeneration + 1;
    this.loadGeneration = loadGeneration;
    this.inFlightLessonId = args.lessonId;

    if (this.currentLessonId) {
      await MeditationAudio.stop().catch(() => {});
      // Stop ambient playback for the outgoing lesson only. Do not
      // clearAvailability here — expo-router reuses this Player route
      // when switching lessons, so setAmbientUrl is not guaranteed to
      // run again unless the player effects key off `id`. Clearing
      // availability races with that republication and leaves the
      // toggle hidden for the rest of the session.
      await this.stopAmbientLayer();
      // A newer loadSession started while the stop was awaited. It owns the session now;
      // continuing would claim currentLessonId for this stale lesson.
      if (this.loadGeneration !== loadGeneration) return;
    }
```

From `src/playback/manager.ts`:

```ts
  async stop(): Promise<void> {
    // Invalidate every pending loadSession, including one still awaiting hydration: they all
    // compare against loadGeneration before claiming the lesson or finishing prepare.
    this.loadGeneration += 1;
    this.inFlightLessonId = null;
```

From `packages/meditation-audio/android/src/main/java/expo/modules/meditationaudio/AmbientPlayer.kt`:

```kotlin
  fun play(url: String, onResult: (Throwable?) -> Unit = {}) {
    val token = fadeToken.incrementAndGet() // cancel any in-flight fade/build
    val settled = AtomicBoolean(false)
    val settle = { error: Throwable? -> if (settled.compareAndSet(false, true)) onResult(error) }
    scope.launch {
      releaseInternal() // stop any current ambient immediately (main thread)
      // Download/cache off the main thread — HttpURLConnection on the main looper
      // throws NetworkOnMainThreadException.
      val local = withContext(Dispatchers.IO) { resolveLocal(url) }
      if (local == null) {
        settle(CacheException("ambient audio could not be downloaded"))
        return@launch
      }
      if (token != fadeToken.get()) {
        settle(IllegalStateException("ambient start superseded"))
        return@launch
      }
```

## Files Using This Pattern

- `src/playback/manager.ts` — `loadGeneration` guards `loadSession` against a newer load or a
  `stop()`; `ambientGeneration` guards `ambientToggle` against a URL change or stop.
- `packages/meditation-audio/android/src/main/java/expo/modules/meditationaudio/AmbientPlayer.kt`
  — `fadeToken` cancels a superseded ambient start or fade.
- `src/playback/manager.test.ts` — tests the ambient toggle and volume behaviour with the
  native module mocked.

## Related

- [Decision: Playback Manager Singleton and Persisted Resume State](../../decisions/007-playback-manager-singleton.md)
- [Feature: Guided Session Playback](../../intent/feature-guided-session-playback.md)
- [Feature: Ambient Soundscape](../../intent/feature-ambient-soundscape.md)
- [Pattern: Playback Manager Outside the React Tree](out-of-tree-playback-manager.md)

## Status

- **Created**: 2026-09-23 (Phase: Intent)
- **Status**: Active
- **Note**: Documented from existing implementation
