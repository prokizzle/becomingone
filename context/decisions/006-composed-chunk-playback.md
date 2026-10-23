# Decision: Composed Chunk Playback in the Native Engine

## Context

Lesson audio is stored as ordered segments ("chunks") with a function: `intro`, `body`,
`rescue` or `closing` (`src/firebase/firestore.ts`, the `chunks` collection, and the
`chunks` table in Supabase mode). Some meditations have no chunks and a single `audioUrl`
instead. The person should hear one session with one progress bar and one total time,
whichever shape the lesson has.

## Decision

The JS side resolves each chunk to a playable URL and hands the native engine an ordered
list of `ChunkSpec` plus a target session length. The engine composes them into one session.

- `sessionChunks()` turns a meditation without chunks into a single `body` chunk, so both
  shapes take the same path:

From `src/playback/sessionChunks.ts`:

```ts
/** Standalone recordings use the same native composition path as chunked lessons. */
export function sessionChunks(meditation: Meditation, chunks: readonly Chunk[]): readonly Chunk[] {
  if (meditation.hasChunks || chunks.length > 0) return chunks;
  if (!meditation.audioUrl || !Number.isFinite(meditation.duration) || meditation.duration <= 0) return [];
  return [{ id: meditation.id, meditationId: meditation.id, order: 0, function: 'body', text: '', audioUrl: meditation.audioUrl, duration: meditation.duration }];
}
```

- `PlayerRoute` sets the target to the meditation's own audio length, falling back to the
  sum of chunk durations and then to ten minutes.
- The engine spreads any time left over between the chunks as silence:
  `(target - total audio) / (chunk count - 1)`, never below zero, and zero for fewer than two
  chunks. The formula is `computeSilenceMs` in each platform's pure helper
  (`MeditationAudioWireFormat.swift`, `WireFormat.kt`), which
  [Pattern: Pure Native Helper Namespace](../knowledge/patterns/pure-native-helper-namespace.md)
  quotes on both platforms.

- Progress is one fraction of the whole session, emitted about ten times a second; it keeps
  advancing through silence gaps. Seek takes a fraction of the whole session and resolves the
  chunk natively; a seek into a silence gap snaps to the next chunk's start.
- iOS plays one `AVAudioPlayer` per chunk through `ComposedStrategy`, with a 0.5 s fade at
  the end of each chunk, an `.playback` audio session, the `audio` background mode, and
  `MPRemoteCommandCenter` play, pause, toggle and scrub handlers.
- Android builds one ExoPlayer timeline from a `ConcatenatingMediaSource2` of decrypted chunk
  files with `SilenceMediaSource` gaps, hosted by a foreground `MediaSessionService`. A
  single-chunk session has no gap, so it gets one trailing `SilenceMediaSource` up to the
  target length, as iOS pads it with `computeTrailingSilenceMs` (SAT-153).
- A chunk whose URL cannot be resolved is dropped in `PlayerRoute` and reported to Sentry;
  the remaining chunks still play.
- The ambient layer is a separate looping player in the same module (default volume 0.25 in
  the engine; the playback manager starts it at 0.3), with a 1 s fade-out on stop. It is not
  part of the composed timeline.

## Rationale

The Android design (`docs/plans/2026-06-19-android-native-modules-design.md`) records why
its implementation differs from iOS: with one composed ExoPlayer window, "`MediaSession` lock-screen seek /
position / duration map to the whole session for free". It lists the parity invariants
both platforms keep: 0.1 s progress, the silence formula, input order as play order, the
0.5 s chunk fade, the ambient loop and fade, mid-silence seek snapping, and the state
machine in which `idle`, `finished` and `failed` need a fresh `prepare()`.

The per-chunk `try`/`catch` in `toChunkSpecs` records why one bad chunk must not abort the
session: otherwise "a single malformed Firestore doc or a Storage path that no longer exists
would reject the whole Promise.all and abort prepare()".

Why the composition happens in the native engine rather than in JS is not recorded; it is
inferred from implementation. Composing natively keeps timing, lock-screen position and
background playback inside the platform audio stack, where they keep working when JS is
suspended.

## Alternatives Considered

Alternatives not documented in existing codebase.

## Outcomes

Because the target length equals the lesson's own audio length, the silence gap is normally
zero today. The `PlayerRoute` comment keeps the padding for "a future per-user session
length preference".

## Related

- [Project Intent](../intent/project-intent.md)
- [Feature: Guided Session Playback](../intent/feature-guided-session-playback.md)
- [Feature: Ambient Soundscape](../intent/feature-ambient-soundscape.md)
- [Decision: Local Expo Native Modules with iOS and Android Parity](005-local-native-modules.md)
- [Decision: Playback Manager Singleton and Persisted Resume State](007-playback-manager-singleton.md)
- [Decision: Encrypted On-Device Audio Cache](014-encrypted-audio-cache.md)
- [Pattern: Pure Native Helper Namespace](../knowledge/patterns/pure-native-helper-namespace.md)

## Status

- **Created**: 2026-09-23 (Phase: Intent)
- **Status**: Accepted
- **Note**: Documented from existing implementation
