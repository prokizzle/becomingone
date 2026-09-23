# Decision: Encrypted On-Device Audio Cache

## Context

Session audio is streamed from remote URLs: signed Firebase Storage URLs, or absolute URLs
from the Supabase content tables. Each chunk is downloaded before playback, and a cached
copy saves the download next time. Audio left on disk in plain form could be copied out of
the app.

## Decision

Both platforms download each lesson chunk into a cache that stores it encrypted with a
per-device key, and decrypt it to a temporary file only for playback. The ambient
soundscape is not encrypted: `AmbientPlayer` on both platforms keeps its own plain file
cache and passes `file://` URLs through.

- iOS `EncryptedAudioCache` is a Swift `actor` singleton. It encrypts with AES-GCM
  (CryptoKit) using a key kept in the Keychain (service `com.feelingmindful.audiocache`),
  names cache files by the hex SHA-256 of the URL, writes them with `.completeFileProtection`, and
  returns a decrypted temporary file URL from `getPlayableURL(for:)`. `AudioEngine` calls it
  before creating each `AVAudioPlayer`.
- Android `EncryptedAudioCache` uses AES-256-GCM with a key in the AndroidKeyStore, names
  files by the hex SHA-256 of the URL, and stores each file as IV, ciphertext and tag.
  `MeditationPlaybackEngine` feeds the decrypted files into its composed timeline.

## Rationale

The iOS header states the intent: "Manages encrypted caching of audio content to prevent
unauthorized access … Downloaded audio is encrypted before saving to disk and decrypted only
during playback." It uses actor isolation "to serialize concurrent access, preventing
duplicate downloads and partial-write corruption".

The Android design records the scope of the protection as parity invariant 10: "Encrypted
cache: **local at rest only** (per-device key), NOT a shared server key — Android picks its
own scheme". Its Kotlin header repeats that this is "local at-rest protection, NOT a shared
server key".

## Alternatives Considered

The Android design rules out one option: a shared server key. Other alternatives are not
documented in existing codebase.

## Outcomes

Outcomes to be documented as project evolves.

## Related

- [Project Intent](../intent/project-intent.md)
- [Feature: Guided Session Playback](../intent/feature-guided-session-playback.md)
- [Decision: Local Expo Native Modules with iOS and Android Parity](005-local-native-modules.md)
- [Decision: Composed Chunk Playback in the Native Engine](006-composed-chunk-playback.md)

## Status

- **Created**: 2026-09-23 (Phase: Intent)
- **Status**: Accepted
- **Note**: Documented from existing implementation
