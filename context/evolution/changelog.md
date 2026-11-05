# Changelog

## 2026-11-05 — A third catalog source, static files, for Shanks (goodparts-dfkb)

- `supabase/config.ts` exports `CATALOG_SOURCE` (`catalogSourceFor`: `static` for the Shanks
  catalog, `supabase` behind `EXPO_PUBLIC_USE_SUPABASE`, else `firebase`), `USE_FIREBASE_CATALOG`
  and `STATIC_CATALOG_URL`. `USE_SUPABASE` now means the Supabase path alone. The content hooks
  branch on `USE_FIREBASE_CATALOG` and read through `catalog/content.ts`, which dispatches to
  `catalog/staticContent.ts` (the seven reads over a parsed `catalog.json`, floored as before) or
  `supabase/content.ts`; `signCatalogAsset` passes a static https cover through.
- `catalog/staticCatalog.ts` parses the document and resolves its relative paths;
  `catalog/staticCatalogClient.ts` fetches once per run and keeps the last good document in
  AsyncStorage for offline reads.
- `account/localAccount.ts` is the device-only account the static path uses in `firebase/auth.ts`
  (`ensureAnonymousAuth`, `useAuthUser`, `hasPermanentAccount` false); it takes over a left-over
  supabase-js session's uid once. `deletionCopy` gains `storage: 'device'`, a confirm that names no
  account; `account/deletionReport.ts` is the shared Sentry report for a failed deletion step.
- BecomingOne's own behavior is unchanged on both paths; `jest.setup.ts` mocks `expo-crypto`.

## 2026-11-01 — Settings: Start fresh on this phone (goodparts-emf)

- Settings gains "Start fresh on this phone" above Delete my data: the on-phone half of the delete
  with the account kept. `account/becomingOneReset.ts` clears the practice log and the onboarding
  flag (`clearBecomingOneDevice`) and forgets playback, then the route lands on onboarding. No
  server call, so every build offers it, Firebase included; Delete my data stays gated on
  `USE_SUPABASE`. Copy approved by Nick 2026-11-01: button "Start fresh on this phone", title
  "Start fresh?", action "Start fresh"; the confirm names the same `WIPED_ON_PHONE` list as the
  delete confirm, so the two stay in step. A failed clear says "Couldn’t start fresh" and stays
  in Settings; no done dialog, landing on onboarding is the confirmation.
- `playback/forgetPlayback.ts` is the stop, store clear and resume-position reset that
  `supabase/deletionClient.ts` ran inline; both flows call it now.
- `Settings` takes a `reset` prop beside `deletion`. Both buttons lock while either runs.
- Investigation recorded on the bead: production builds (31-34) run on Supabase through the EAS
  `production` environment (`EXPO_PUBLIC_USE_SUPABASE=true`); only development and preview are
  Firebase. BOI-20's 2026-10-23 audit is corrected in a comment there.
- Tests: `becomingOneReset.test.ts`, `forgetPlayback.test.ts`, three new cases in
  `routes/settings.test.tsx`. Fingerprint unchanged (src only).

## 2026-10-28 — The device practice log reports finished lessons (SAT-147, Shanks)

- `DevicePracticeLog.subscribeFinishedLessons` emits the lesson ids with a completed session on the
  phone, now and after every change. `recordSession` now notifies subscribers when it writes a new
  record (a repeat delivery does not). Shanks reads a finished talk from it; BecomingOne has no
  caller yet. The reflection subscriptions are unchanged, apart from one extra reload after a new
  session record.

## 2026-10-28 — A minimum gap between chunks and a closing bell chunk (SAT-142, SAT-146, Shanks)

- `MIN_CHUNK_GAP_MS` is 5000 (SAT-142). It applies through `chunkMinGapMsFor`, which returns it for
  the Shanks catalog and 0 for BecomingOne, exposed as `CHUNK_MIN_GAP_MS` in `supabase/config.ts`.
  `chunkedRecordedMs` takes the gap explicitly. `flooredMeditation` takes each chunk's duration
  instead of a count, so a listed length includes the gaps. `content.ts` pages through
  `meditation_id,duration` to get them.
- `PlayerRoute` takes `findClosingBell` (SAT-146, Shanks only). It is called as a session loads,
  never for a talk, and appends the bell as a last `closing` chunk (`withClosingBell`). The session
  length counts it as one more chunk, so the gap before it equals the others. Its re-signer keeps the
  bell. The length control still counts spoken chunks only (`spokenChunkCount`). A bell that fails
  to load rings none and never fails the session. BecomingOne passes nothing, so its player is
  unchanged.
- No native change: both engines already play `file://` chunk URLs (`AudioEngine.resolveLocalURL`,
  `MeditationPlaybackEngine.resolveChunkFile`).
- Reopening the player for the session in progress keeps the bell it loaded with (`sessionBell`,
  `playbackManager.loadedChunks`), not the Settings switch as it reads now: the engine reuses the
  loaded chunks, so a re-read showed a length the audio did not have, and a length change then
  retargeted below the audio and dropped the gaps. Review of #1225.

## 2026-10-28 — A session's length can change while it plays (SAT-144, Shanks)

- `playbackManager.retargetSession` prepares the loaded session again at a new target length and
  resumes at the start of the chunk the listener was in (`chunkStartFraction`, 500 ms early so no
  word is clipped; in the silence after a chunk, the next chunk). It keeps the clientSessionId and
  the JS mindful window's start, and marks the prepare `resume` with the same chunks, so native
  keeps its start too: one finish, one recorded session, one mindful sample.
- `PlayerRoute` takes `adjustableLength` (Shanks only): the player view gets a `sessionLength`
  controller for a meditation of two or more chunks. A change sets the route's `minutes` param and
  retargets the session. BecomingOne passes nothing, so its player is unchanged.
- `NowPlayingSnapshot.sessionMinutes` records the chosen length, so a mini-player reopen keeps it.
- Opening the player for the session in progress keeps the length it plays at, even when the page
  that opened it pushed an older choice (`sessionMinutesOnOpen`); the engine is reused, not prepared
  again, so the picker, the scrubber and the snapshot now match the audio. Review of #1224.

## 2026-10-28 — Android: the ambient bed pauses with the meditation on an interruption (SAT-145)

- The bed's ExoPlayer takes no audio focus, so a call, another app's audio or unplugged headphones
  paused the meditation and left the bed playing, on the speaker after an unplug. iOS already
  followed the audio session's events.
- `MeditationPlaybackEngine` now reports the main player's own interruptions through
  `EngineListener.onInterruption`: a focus loss (`PLAY_WHEN_READY_CHANGE_REASON_AUDIO_FOCUS_LOSS`),
  becoming noisy (`…_AUDIO_BECOMING_NOISY`), a transient loss
  (`PLAYBACK_SUPPRESSION_REASON_TRANSIENT_AUDIO_FOCUS_LOSS`) and its end. A user's pause is none
  of these.
- `AmbientInterruptions` holds iOS `AmbientPlayer`'s rules, pure and unit-tested: pause on
  any of them; the end of a transient loss resumes; a lost output waits for the meditation to
  play again and sticks through a later interruption. `AmbientPlayer.handle` applies them, the
  module resumes a system-paused bed when the engine reports playing, and starting or stopping the
  bed clears a pending pause.
- A pause made during a transient loss fires no `onIsPlayingChanged`: playback had already
  stopped. The engine now also checks for a pause on `onPlayWhenReadyChanged`
  (`PlaybackState.reportsPause`, unit-tested). Before, the state stayed `playing`, JS never heard
  `paused`, and the next play emitted nothing, so the system-paused bed stayed silent.
- Two more gaps from review of #1223. An interruption that arrives while the bed is still
  downloading now holds it: the new player starts paused (`AmbientInterruptions.startsPlaying`;
  iOS clears the system pause before the download, not after it, and plays only if none arrived),
  and the meditation playing again resumes it. On Android the bed now handles becoming noisy
  itself (`setHandleAudioBecomingNoisy`) and records the unplug, so with the voice already paused an
  unplug no longer moves the bed to the speaker; iOS already hears it from the session's route
  change. `AudioInterruption.ofPlayWhenReadyChange` maps a pause to its interruption for both
  players. Kotlin and XCTest regression cases cover each.
- Native: Android's fingerprint moves (on this stack, Shanks android `5d1c775f` to `3493bde8`; iOS unchanged), so
  this needs a store build. It ships in the SDK 58 store build with the rest of stack #1227, with no OTA.

## 2026-10-28 — Expo SDK 58: React Native 0.88 and the iOS scene life cycle (SAT-154)

- BecomingOne moves from SDK 56 to SDK 58 (expo 58.0.19, React Native 0.88.0, React 19.3.0) with
  Shanks, every SDK-owned package on SDK 58's pins: reanimated 4.7.1 with worklets 0.13.0, screens
  4.30, `@sentry/react-native` 8.28 and jest 30 among them. An exception to the Expo-57 pin policy
  for these two apps only (Nick); it supersedes GOO-565. Decision 022.
- The SDK 58 template generates `SceneDelegate.swift` and the scene manifest, so the apps adopt the
  UIScene life cycle the iOS 27 SDK requires with no configuration of ours.
- `fingerprint.config.cjs` sets `preset: 'strict'`: SDK 58's default `balanced` preset would hash
  our in-repo native packages and plugins by name and version only.
- Android release builds keep R8 off (`enableMinifyInReleaseBuilds: false`); turning it on is
  goodparts-pow. EAS images are pinned by full name on every profile.
- `@react-native-firebase` stays on 26.4: 27.0 is Swift Package Manager only.
- `useColorScheme` drops its `'unspecified'` branch, which RN 0.88 no longer reports.
- `meditation-popup`'s Android module declares `react-android` itself: SDK 58's
  `expo-modules-core` no longer exports it, and `ReactSurface` failed to resolve.
- The first Android release build failed in `prepareLibraryDefinitionsRelease`: Firebase Auth's
  `play:integrity`, `play:core-common` and `re2j` name license ids whose text no POM or archive
  carries. `plugins/withFirebaseAuthLicenses.js` writes the captured texts (Play Integrity API
  terms, Play Core SDK terms, re2j's LICENSE at `re2j-1.6`). It is BecomingOne's own because the
  shared `androidLicenses` captures would move GoodParts' fingerprint, and Shanks links no Firebase.
- Fingerprints: iOS `c5b72044` → `b85a1bd1`, Android `055f848a` → `e52353ed`.
  Store build.

## 2026-10-28 — Biome replaces ESLint (BOI-40)

- BecomingOne, its two native packages and Shanks lint with the root Biome install. ESLint 9, which
  is end-of-life, leaves every one of their package.json files and both lockfiles, with every
  `eslint.config.*`. Rule mapping, what was dropped and the React Compiler choice are in decision 021.
- Biome's fixes: type-only `React` imports become `import type`, `Infinity`/`NaN` become `Number.*`
  (not in `sentryScrub.ts`, which must match GoodParts' copy), and `.at(-1)`. Two thenable test mocks
  and the web `+html.tsx` stylesheet carry a `biome-ignore` with its reason.
- Fingerprint moves (lockfile and scripts): ships in the SDK 58 store build with the rest of stack #1227, with no OTA.

## 2026-10-25 — The Supabase practice path is marked unreachable and server-refused (goodparts-eg0)

- `src/supabase/reflections.ts` notes that practiceLog/router.ts never reaches it (BOI-42). The
  server now refuses its writes too: no client INSERT or UPDATE on `reflections` and
  `meditation_sessions`, and neither table in `supabase_realtime`. Comment only; no behaviour change.

## 2026-10-19 — Android pads a single-chunk session to its length (SAT-153)

- Android `meditation-audio` now matches iOS `computeTrailingSilenceMs`. A session of one chunk
  whose target is longer than its audio gets one trailing `SilenceMediaSource` after the chunk.
  Before, `computeSilenceMs` returned 0 for fewer than two chunks, so the session ended with its
  speech, and a chosen session length (SAT-124) overstated it.
- `WireFormat.computeTrailingSilenceMs` is the pure rule, computed on the measured chunk length.
  `ComposedTimeline` takes the trailing silence: it counts toward `totalMs`, and a time inside it
  resolves to the last chunk at its end, in silence, at full volume. `ChunkDurations.fromPeriods`
  expects the extra period when re-reading durations from ExoPlayer.
- `MIN_FLOORED_CHUNKS` stays 2 in the app and `publish.py` until every supported store build has
  this. Only its comment changes.
- Tests: `WireFormatTest.kt`, `ComposedTimelineTest.kt` and `ChunkDurationsTest.kt` (JVM JUnit,
  29 pass with `PlaybackStateTest`), mirroring the Swift single-chunk padding tests. The engine was
  compiled against Media3 1.5.1 locally. Not run on a device.
- Native change: the fingerprint moves, so it ships with the next BecomingOne/Shanks store build.

## 2026-10-18 — Separate Sentry field policy from scrub traversal

- Move content-key and sensitive-parameter policy to `sentryScrubPolicy.ts`, matching the
  GoodParts authority. The existing Sentry scrubber exports remain unchanged.
- The parity test checks that this policy module stays byte-identical to GoodParts.

## 2026-10-16 — Decrypted chunks never outlive their playback (BOI-26)

- iOS `meditation-audio`:
  - The engine holds its decrypted file in a `TempFileSlot`. A repeated `load()` now stops the
    old player and deletes the old file before resolving the next one; before, it overwrote
    `currentTempFile` and orphaned the earlier `.tmp`.
  - Stop, a failed load and `deinit` still delete the file.
  - `EncryptedAudioCache` writes decrypted chunks into `tmp/DecryptedAudio/` instead of loose in
    `tmp/`. The first decrypt of each process empties that directory of what a crashed or killed
    run left there.
- Android:
  - The engine already deleted the previous temps on re-prepare, on errors, on stop and on
    release.
  - Decrypted chunks move to `cacheDir/DecryptedAudio/`, which is swept when the cache is created
    (once per module). `deleteOnExit`, which never runs on Android, is gone.
  - A failed write deletes its file.
- Tests: `DecryptedAudioFilesTests.swift` (10, XCTest via Tuist; the package suite is 173/173) and
  `DecryptedAudioFilesTest.kt` (5, JVM JUnit).
- Ships with the next store build: native code.

## 2026-10-16 — The chunk-built session floor, Shanks only (SAT-143)

- `src/playback/chunkFloor.ts`, new:
  - `CHUNK_SESSION_FLOOR_MS` (10:00).
  - `MIN_CHUNK_GAP_MS`, which is 0. That is today's behaviour; SAT-142 picks the value.
  - `MIN_FLOORED_CHUNKS` (2). A meditation with fewer chunks is not floored, because Android's
    `computeSilenceMs` adds silence only between chunks and a lone chunk ends with its speech.
  - `flooredMeditation`, which lifts a chunk-built meditation's duration to the floor when it has
    at least `MIN_FLOORED_CHUNKS` chunks.
  - `chunkedRecordedMs`, which grows a session so every gap gets the minimum, and caps a lone
    chunk's session at its speech.
- `catalog.ts` adds `chunkSessionFloorMsFor`, keyed by catalog: Shanks only, and null for
  BecomingOne.
- `config.ts` exports `CHUNK_SESSION_FLOOR_MS`.
- `content.ts` floors the meditations it maps. For Shanks it counts their chunks; BecomingOne,
  with no floor, skips it. The count pages through the chunk rows 1,000 at a time, ordered by
  meditation and id. PostgREST's `max_rows` (1,000) cuts a longer response short without saying
  so, and aggregates are off on the project. Without paging, a catalog past 1,000 chunks would
  list some meditations unfloored while their detail screen floored them.
- `PlayerRoute`'s target length goes through `chunkedRecordedMs`.
- BecomingOne behaviour is unchanged.

## 2026-10-16 — Each onboarding step navigates once per press (BOI-30)

- Reproduced in a route test: every onboarding handler navigated on each call, with no guard.
  `PrimaryButton` is a bare `Pressable`, `router.push` always adds a screen, and the stack fades
  for 220 ms, so a second tap before the next step covered the first stacked that step twice. A
  double tap on Ready's Back popped two screens, and on Begin it marked onboarding complete and
  replaced into the tabs twice. The FMA-67 note that "each screen calls `router.push` twice" is the
  Continue and Skip handlers, one push each.
- `useNavigateOnce` (`src/navigation/`) lets the first navigation through and drops the rest until
  the screen is focused again, so coming back to a step and continuing works. Welcome, Premise,
  Primer, Intentions, Rhythm and Ready use it for every push, replace and back.
- Shanks Awareness does not share these routes: its onboarding is one screen that steps in place
  and ends in a single `replace` behind its own `busy` guard.
- OTA-safe: `app/` and `src/` only, no lockfile change; the fingerprint hashes neither.

## 2026-10-15 — The anonymous-account note names what keeps an account (BOI-46)

- `ANONYMOUS_RETENTION_NOTE` now asks service providers to delete their copies "where they hold
  any", and adds one sentence: the account is kept longer only while a privacy request or appeal is
  still open, or while we have set it aside on purpose (a retention hold). The words match Shanks'
  note (GOO-1117). BecomingOne sells no subscription and has no sign-in, so the sweep's other two
  exclusions never apply. Nick decided this on 2026-10-15 and approves the wording in the PR. The
  sweep runs live from 2026-11-02 (GOO-1099). OTA-safe: src-only, no lockfile change.

## 2026-10-13 — Shared player fixes (Shanks playback pass)

- PlayerRoute autoplays a freshly prepared session (`LoadArgs.autoplay`); a re-bind keeps its
  play/pause state.
- A chunk that fails to resolve is signed again once, then fails the load with a visible error and
  a Sentry event naming the chunk (`resolveChunkSpecs.ts`); it no longer becomes silence.
- Re-signing after a failure moved from `useResignOnFailure` into the manager (`LoadArgs.resign`):
  it resumes at the prior position, plays if it was playing, and works with the player closed.
- HealthKit is requested once per install after the first finished meditation, never on open or
  after a talk (`healthPrompt.ts`); Settings' Connect still asks on demand.
- Scrubber: the track's children ignore touches (a grab on the thumb jumped to near 0:00), the drag
  keeps its gesture and reports scrubbing, a cut-off drag still seeks, and VoiceOver reads
  "m:ss of m:ss".
- A recovery prepare passes `SessionMetadata.resume`; native keeps the session start only for a
  resume of the same chunk ids (the iOS time-window guess is gone). Recovery ends once its prepare
  succeeds, so a failure during the resume seek or play is reported and handled.
- iOS native is the one keeper of a session that finished before the Health grant: the JS backlog
  runs only on Android (`healthPendingAuthority.ts`). Native samples carry the session id as their
  sync identifier (iOS) or client record id (Android), version 1.
- `EncryptedAudioCache` shares downloads through `SharedInFlightWork`: cancelling one waiter never
  cancels a download another caller waits on, and a download every waiter left is dropped at once.

## 2026-10-13 — Separate device-log record parsing

- Move persisted reflection and session validation, reflection conversion and sorting out of
  `src/practiceLog/deviceLog.ts` into `src/practiceLog/records.ts`. The device-log coordinator now
  focuses on storage, subscriptions and serialized writes; record shapes and validation stay the
  same.

## 2026-10-13 — Anonymous-only, with practice data on the phone (BOI-42, decision 020)

- Reflections and session history stay on the phone, on either backend.
  - The device practice log moves from Shanks into `src/practiceLog/deviceLog.ts`, and BecomingOne
    registers `becomingOneLog.ts` (`becomingone-log-v1:`).
  - `practiceStoreFor` returns `device` for both catalogs.
  - The save, the played set, the recent list, the next-lesson pick and the session record go
    through the switch. Firestore keeps only the catalog read on the Firebase path.
- Sign-in is removed from the shared code: Apple and Google sign-in, sign-out, account switching
  and merge claims (`accountLink*`, `signInBind`, `serialQueue`), the account state, screen and
  route, the sign-in error and feedback helpers, and `ACCOUNT_LINKING`.
- Onboarding:
  - The welcome screen loses "I already have an account".
  - The last step is `Ready.tsx`, "Your practice is ready" with one "Begin" and the Terms line.
  - Home loses its Account button.
- Settings' Account row becomes "Delete my data" (Supabase builds; the Firebase build shows only
  the licenses until BOI-20). It runs the shared deletion, clears the practice log and the
  onboarding flag, and returns to onboarding. `WIPED_ON_PHONE` builds its confirm.
- `app.json` drops the applesignin entitlement, both sign-in plugins and `googleWebClientId`. A new
  privacy manifest declares the linked anonymous user ID and unlinked Sentry crash and performance
  data, with no tracking.
- `expo-apple-authentication` and `@react-native-google-signin/google-signin` are uninstalled.
- The shared 12-month note uses the anonymous-only wording.
- New copy, approved by Nick on 2026-10-13:
  - Onboarding last step: "Your practice is ready." / "There’s nothing to sign up for. Your
    reflections and progress stay on this phone." / "Begin".
  - Settings: "Delete my data".
  - Confirm: "Delete your data?" / "This deletes your BecomingOne account and everything saved
    to it, and removes your reflections, session history and where you stopped in a meditation
    from this phone. The app then starts fresh, as on the day you installed it. This can’t be
    undone." / "Delete". The done and error messages are the shared ones Nick approved for
    Shanks.
  - Retention note: the wording approved for Shanks.
- Fingerprints move (store build): iOS `9e091c7882d5ddefb96e0bb46838b422e43494d0` →
  `81b17025a86e24b84e70bde9da103bee2cd47ea7`, Android `45d9bcc7d866be86b5f5f783c17bbfc3afb37037` →
  `39be2d5aac4d1cda722e94a705f49f0f6e7c2be9`.

## 2026-10-13 — Shared pieces for anonymous-only Shanks (SAT-139)

- `ACCOUNT_LINKING` (`accountLinkingFor` in `catalog.ts`, false for the Shanks catalog):
  `signInWithAppleSupabase` and `signInWithGoogleSupabase` refuse, and `redeemPendingMergeClaim` is
  a no-op. BecomingOne is unchanged.
- `src/account/deletion.ts`, `deletionCopy.ts`, `deletionDialog.ts` and
  `supabase/deletionClient.ts`: one "Delete my data" for an anonymous-only app. It re-reads the
  session, calls `delete_account()` pinned to the confirmed uid, then clears the phone (injected),
  signs out locally, starts a fresh anonymous account and stops playback. It is reused for
  BecomingOne under BOI-42. A failed local sign-out falls back to removing the stored session
  (`AUTH_STORAGE_KEY`, from `supabase/authStorageKey.ts`: supabase-js's default key, now passed
  explicitly so nothing moves). If that fails too, no new session starts ('stale').
- Fingerprints unchanged (iOS `9e091c78…`, Android `45d9bcc7…`).

## 2026-10-13 — Shared code for Shanks course sessions (SAT-130 client)

- `catalogTables`/`catalogColumns` name `shanks_talks` and `shanks_course_sessions` for the Shanks
  catalog only; BecomingOne gets `null` and never queries them. `listCourseSessions` and `getTalk`
  (`supabase/content.ts`) read them, treating a missing table (`isMissingTableError`: `PGRST205`,
  `42P01`) as none. `useCourseDetail` adds an optional `sessions`; `useTalkDetail` and
  `talkAsMeditation` present a talk as a whole-audio meditation.
- `PlayerRoute` takes `useDetail` (default `useMeditationDetail`) and `kind`. With `kind="talk"` it
  ignores the session length, hides the reflection action, sends `writeHealthKit: false`
  (`sessionMetadataFor`, so a talk is not logged as mindful minutes) and marks the snapshot `kind: 'talk'`,
  which `migrateNowPlaying` keeps. `useSessionLifecycle` takes `onTalkFinished`: a finished talk is
  recorded, but skips `onFinished` and the reflection.
- The manager hands each finish the finished session's own snapshot (`FinishedListener`), kept
  beside `currentLessonId`. The store's `nowPlaying` is replaced as soon as the next load starts,
  before the outgoing session stops, so a talk finishing in that window was read as the incoming
  meditation and recorded under its `clientSessionId` (Copilot on #1034).
  `manager.finish.test.ts` reproduces it.
- `assembleCourseSessions` leaves out a talk without a positive duration: `sessionChunks` cannot
  play one, so its session plays the meditation alone.
- BecomingOne passes neither, so its behaviour is unchanged. Fingerprints unchanged (iOS
  `9e091c78…`, Android `45d9bcc7…`).

## 2026-10-13 — Practice-log switch for Shanks (SAT-135)

- `src/supabase/config.ts` exports `PRACTICE_STORE` (`practiceStoreFor` in `catalog.ts`):
  `'device'` for the Shanks catalog, `'supabase'` otherwise. It is separate from `USE_SUPABASE`.
- New `src/practiceLog/`: a `PracticeLogStore` interface with `setPracticeLogStore`, and
  `router.ts`, now the only caller of the Supabase reflection and session functions.
  `firebase/reflections.ts`, `usePlayedLessonIds`, `useNextUnplayedMeditation`,
  `useRecentReflections` and `useSessionLifecycle` import from it. Device mode uses the store an
  app registers (Shanks) and rejects when none is; BecomingOne's Supabase calls are unchanged.
  Held to 100% coverage; a wiring test keeps every caller on the router.
- `accountLinkClient.ts`: `hasAnonymousData` is false in device mode without querying either
  table.
- No new dependency: fingerprints unchanged, iOS `9e091c7882d5ddefb96e0bb46838b422e43494d0`,
  Android `45d9bcc7d866be86b5f5f783c17bbfc3afb37037`.

## 2026-10-13 — Native audio cache keys a signed URL without its token (SAT-128)

- `packages/meditation-audio`: a new `AudioCacheKey` (Swift and Kotlin, same rule) names a cache
  entry by its URL. It drops the query string of a Supabase signed URL
  (`/storage/v1/object/sign/…`), so the six-hour re-signing reuses the entry instead of
  downloading again and leaving an orphaned encrypted file. Other hosts keep the full URL, because
  a Firebase download URL's token names the object. The chunk cache and the ambient cache use it
  on both platforms.
- iOS checks the HTTP status before caching. A 403 or 404 body is no longer encrypted into the
  chunk cache or saved as an ambient file. The error names the status, never the URL. A cached
  chunk that will not open as audio is deleted, so the next load downloads it again.
- Tests: `AudioCacheKeyTests.swift` (Tuist, 80 tests pass) and `AudioCacheKeyTest.kt` (JVM
  JUnit, 7 pass). Neither runs in CI.
- Existing cache entries for signed URLs are orphaned once. Their next play downloads again.
- Native change: the fingerprint moves, so it rides the next store build (BOI-41) with GOO-1080.
  iOS `26eb72f26b9979739a8994822eabfceaa90f16a8` → `9e091c7882d5ddefb96e0bb46838b422e43494d0`,
  Android `d0b4a6147e0f302859bacb5d0e363229877bf248` → `45d9bcc7d866be86b5f5f783c17bbfc3afb37037`.

## 2026-10-12 — @supabase/supabase-js 2.116.0 → 2.117.3 (GOO-1080)

- Exact pin and lockfile move to 2.117.3 with every other home (root changelog). The fingerprint
  moves, so it rides BecomingOne's next store build (BOI-41): iOS
  `cffdb7d266b3b2ebb4168efd9229c970fdafcdd5` → `26eb72f26b9979739a8994822eabfceaa90f16a8`, Android
  `2c95b623ad36e497de1c0c8ffd9dcb410b602d10` → `d0b4a6147e0f302859bacb5d0e363229877bf248`.

## 2026-10-11 — The sign-in line no longer asks for agreement to the Privacy Policy (BOI-39)

- The onboarding sign-in screen (`screens/onboarding/Auth.tsx`) now reads "By continuing you
  agree to our Terms. Our Privacy Policy explains how we use your data." Nick approved it
  verbatim. The old "agree to our Terms & Privacy Policy" contradicted the published policy,
  which says using the app is not consent (BOI-35).
- `Auth.test.tsx` pins the new line and fails if the old one returns. JS only, so it ships as an
  OTA.

## 2026-10-11 — No app-launch Sentry event (BOI-36, part 1)

- `app/_layout.tsx` no longer sends the one-shot `Sentry.captureMessage('app-launch')` wiring
  check on every launch. Sentry's default session tracking still sends one session record per
  launch, which the Becoming One privacy and consumer-health policies disclose (BOI-35).
- `sentryPrivacyContract.test.ts` fails on any `Sentry.capture*` call in the root layout.
  Removing the Health read permission and string (part 2) waits for the next store build.

## 2026-10-09 — The player honours a chosen session length (SAT-124)

- `PlayerRoute` reads an optional `minutes` route param (`playback/sessionLength.ts`, 1–180) and
  sets the native target to the chosen length, never below the recording. Without the param, as
  for every BecomingOne route, the session plays as recorded.

## 2026-10-09 — Signed catalog audio for Shanks (SAT-126 PR 2)

- `resolveChunkUrl` signs `storage://<bucket>/<key>` values through `supabase/catalogAudio.ts`
  (one batch per session, six-hour URLs reused while an hour is left). Only the Shanks catalog
  stores such values; BecomingOne's URLs resolve as before.
- A failed session of signed audio re-signs and prepares once more (`useResignOnFailure`) before
  the error shows. The screen state moved to `playback/playerStatus.ts`.
- The retry is once per opened lesson and resets when the lesson changes. A re-sign that resolves
  after the reader moved to another lesson is dropped (a generation guard), so it cannot replace
  that lesson's chunks. "Loading" holds until the new session leaves `failed`; only a rejected
  re-sign shows the error at once.

## 2026-10-09 — The Shanks catalog reads its draft status (SAT-126)

- `catalogColumns()` adds `status` to the meditation and course selects for the Shanks catalog
  only; the BecomingOne tables have no such column. The mappers set `isDraft: true` on a draft row
  and leave published rows unchanged. BecomingOne's own queries and models are unchanged.
- `content.ts` passes the row type to `select`, since the column list is no longer a literal.
- A Shanks read that asks for `status` from a database without the column yet (42703 naming it)
  retries once without it, so the app tolerates a server behind it (`selectWithStatusFallback`).

## 2026-10-08 — No account id reaches Sentry, and tests hold it (GOO-1016)

- BecomingOne already sent Sentry no Supabase uid: `sendDefaultPii` is false and nothing calls
  `Sentry.setUser` (Sentry's last 30 days held only installation-id-shaped user ids). This pins
  it: `sentryPrivacyContract.test.ts` fails if any non-test source file sets a Sentry user, and
  `beforeSendEvent` / `beforeSendTransactionEvent` now drop `user` from every JS event, including
  the native installation id `DeviceContext` copies onto one. Native crash reports and
  release-health sessions still carry Sentry's per-install installation id (random, this app
  only, shared by every account on the device); decision 015 lists exactly what reaches Sentry.
  Existing issues are not re-keyed. JS only (`src/`), so OTA-safe; Shanks Awareness runs the
  same `src/observability` hooks but does not initialise Sentry.

## 2026-10-08 — Sign-out refuses, not drops, an unnamed claim when no session is read (BOI-33)

- **No session proves nothing about whose claim it is.** `settlePendingClaimBeforeSignOut` used to
  treat a `null` session like an anonymous one and drop an unattributed claim, then let the sign-out
  go ahead. A switch whose attribution save failed and whose redeem deferred, followed by a cleared
  local session, lost the token and the anonymous history it covered. It now rejects with
  `ClaimSettlementError` (reported at stage `sessionUser`) and changes nothing, so "Sign-out paused"
  shows. It drops a claim only when that is shown to be safe: the live session is anonymous, or the
  live permanent account is the claim's own source.
- JS only, no `package.json`, `app.json` or native change.

## 2026-10-08 — The account screen's sign-in copy matches each backend (BOI-33)

- **No promise Firebase cannot keep.** The anonymous account screen's text now comes from
  `anonymousSignInPrompt(USE_SUPABASE)` (`src/account/signInPrompt.ts`). On Supabase it still says
  signing in keeps your reflections and progress: `linkOrSwitch` merges them into an existing
  account or refuses. On Firebase, where `linkOrSignIn` signs in to an existing account without
  transferring anything, it says a new Apple or Google account keeps them and an existing one
  leaves them behind. No help page quotes this copy; the screen and route tests assert it.

## 2026-10-08 — No render shows one account's reflections under the next (BOI-33)

- **Results carry their account key.** `usePlayedLessonIds` and `useRecentReflections` store each
  result with the account key their effect subscribed for (`useAccountKeyedResult`), and return
  `loading` synchronously on any render whose key differs. Before, the first render after a
  sign-in switch or a sign-out still returned the previous account's played set and private
  reflections, until the passive effect reset them. Subscription setup and cleanup are unchanged.

## 2026-10-08 — The account screen keeps a known account through failed reads and remounts (BOI-33)

- **A resolved read error is not a sign-out.** `useAccountState`'s `refresh` ignores a
  `getSession()` result that carries an `error`, as it already ignored a rejection. Before, auth-js
  resolving `{ session: null, error }` flipped a known account to loading ("Checking your account…").
- **A failed bootstrap belongs to the mount that started it.** The mounts share one anonymous
  bootstrap (`joinAccountBootstrap`), forgotten once it settles, so a rejected one is never handed
  on. A failure shows no-session only on a mount that started that attempt and is still mounted; a
  mount that merely joined an earlier mount's attempt (a quick unmount and remount) starts its own
  instead (Sentry 17627795).

## 2026-10-08 — A lesson finishing mid sign-out is not recorded under the next account (BOI-33)

- **Playback is held for the whole account change.** The account route now signs out through
  `signOutHoldingPlayback` (`src/account/playbackHold.ts`, under the 100% `src/account/` bar): it
  suspends completion handling, pauses audio that is playing, runs the sign-out, then stops and
  clears the old session before completion handling returns. `useSessionLifecycle` ignores a
  natural finish while completion is suspended: no `recordSession`, no `onFinished`, no reflection
  sheet. Before, a lesson finishing between `signOut` and the fresh anonymous session could be
  recorded with the new anonymous account's session.
- **A failed sign-out gives the session back.** Completion is restored and audio that was playing
  resumes; nothing is stopped or cleared.

## 2026-10-08 — Merge claims: refuse rather than strand, settle before sign-out, one queue (BOI-33)

- **An unreadable session no longer switches blind.** When `linkIdentity` finds the identity owns
  another account and the session user cannot be read, `prepareClaim` now refuses the switch with
  `AnonymousHistoryAtRiskError` (the calm "Sign-in paused" alert) unless `hasAnonymousData()`
  positively answers `false`. Before, it switched without a claim and could strand the history.
- **Sign-out settles durably or does not happen.** `settlePendingClaimBeforeSignOut` rejects with
  `ClaimSettlementError` (code `claim_settlement_failed`), changing nothing, when the claims or the
  session cannot be read or the settled list cannot be written. It no longer clears the store on a
  read failure (that lost recovery tokens) or drops claims it failed to name. `signOutSupabase`
  settles before the Google revoke, so a refusal signs nothing out; the account screen says
  "Sign-out paused" and the person stays signed in.
- **A claim with no `targetUid` is never redeemed.** Not at launch and not by a later sign-in:
  the live account cannot be proven to be its switch's. The next sign-out names it.
- **One queue for the claim list.** `ClaimStore.exclusive` runs every read-modify-write
  (`putClaim`, `removeClaim`, sign-out settlement) one at a time; `accountLinkClient.ts` holds the
  device's single `createSerialQueue()` (`serialQueue.ts`, held to 100%). A launch redemption still
  in flight can no longer write back a list older than a new sign-in's claim (interleaving test).

## 2026-10-08 — BecomingOne sessions bind to app=becomingone (BOI-24, BOI-33)

- **BecomingOne now binds, as Shanks does.** bind-session v4 (#931) accepts `app: 'becomingone'`,
  so the documented no-op is gone. Every Supabase session BecomingOne mints is bound: the
  anonymous session at first launch and after a sign-out (asserted, no token), the session an
  Apple or Google `linkIdentity` or its `signInWithIdToken` switch mints (with that sign-in's
  id_token, and an Apple sign-in's raw nonce), and, on launch, a live anonymous session with no
  `app` claim and no stored `becomingone:bound:<session_id>` marker. The launch guard is Shanks'
  own: once per session per launch, never while a sign-in runs, marker stored after 200 or 409
  only, refresh outside the auth listener, never blocking.
- **One binder for both apps.** `sessionBind.ts` takes the app and `Platform.OS`;
  `launchBind.ts` keys its marker by app (`shanks:bound:` is unchanged).
  `shanksSessionBind.ts` became `appSessionBind.ts` (`ensureAppSessionBound`, `bindAppSignIn`).
  `catalogBind.ts`'s `bindAppFor` picks the app from the build's catalog. Tests still assert
  `app=shanks` for the Shanks catalog.
- **Android Google is not posted.** bind-session's `verify.ts` maps only BecomingOne's iOS Google
  client (azp `…jivjkmb1…`); BecomingOne ships no Android client id, so an Android Google token
  could only come back 403 `token_wrong_azp`. The bind skips it with an info breadcrumb. Apple
  and iOS Google are posted. A 401, or a 403 `not_anonymous`, means the session ended or was
  upgraded since the mint: it resolves `skipped` with an info breadcrumb and no Sentry message.
  Any other 403 (`token_wrong_azp`, `app_mismatch`, `identity_mismatch`, `replayed`…) resolves
  `refused`: one warning-level Sentry message with fixed tags (flow, site, provider, status,
  code). Neither is retried or refreshed, neither stores a marker, and the sign-in still
  succeeds. 5xx and network
  failures get one retry within the 10 s bind deadline, as in Shanks.
- **One-line rollback.** `BECOMINGONE_BIND_ENABLED` in `src/supabase/catalogBind.ts` is `true`. If
  bind-session is rolled back to a version without `becomingone`, set it to `false`: BecomingOne
  then sends nothing, registers no mint listener, and its sessions carry no `app` claim (still
  admitted until GOO-857). Tests cover both values.
- The Firebase path (`USE_SUPABASE` off) binds nothing and never touches supabase-js.
- JS only, no `package.json`, `app.json` or native change. The coverage threshold that named
  `shanksSessionBind.ts` now names `appSessionBind.ts`.

## 2026-10-08 — A waiting merge claim is no longer overwritten by the next sign-in (BOI-33)

- **One slot meant a second claim destroyed the first.** A claim whose redeem failed after the
  switch waits for its own account (`targetUid`). If the user then signed out, got a fresh
  anonymous session and signed in to that same account again, `prepareClaim` minted a new claim
  and saved it over the waiting one, so the first anonymous account's history was never merged.
  Claims are now stored as a list keyed by token (`ClaimStore.load()` returns every claim, `save`
  replaces the list; same AsyncStorage key, now a JSON array). A new claim is added beside the
  others; if the list cannot be read, a sign-in with history at stake is refused rather than
  overwrite it.
- After a switch, `linkOrSwitch` settles the new claim and every older claim that belongs to the
  account it landed in (or names none); a claim for another account stays stored. Launch does the
  same for all stored claims. Several outcomes combine as merged, then deferred, then dropped.
- Sign-out attributes each unattributed claim to the account being left. It drops one whose
  source is that account (its switch failed, then a new identity linked that anonymous account in
  place) and keeps the claims that already name an account, even when a write fails.
- Tests: a claim stored for account A, then a conflicting sign-in from a new anonymous session to
  A, redeems both tokens. The whole path, from a failed redeem through sign-out and a fresh
  anonymous session to signing back in, merges both histories. A test now drives the "its own
  source" case at sign-out; removing that guard fails it.
- JS only, no `package.json`, `app.json` or native change.

## 2026-10-08 — Sign-in review fixes: claim target, realtime re-subscribe, no-session state (BOI-33)

- **A deferred merge claim could land in the wrong account.** The stored claim held only its
  source, and the launch retry redeemed it into whichever permanent account was live. After a
  sign-out and a sign-in to another identity within 24 hours, that was someone else's account.
  `linkOrSwitch` now records `targetUid` on the claim once the switch lands, and
  `redeemPendingClaim` redeems only into that account (otherwise it waits, and the TTL drops it).
  Sign-out first calls `settlePendingClaimBeforeSignOut`: a claim still missing its target is
  attributed to the account being left, or dropped if it cannot be.
- **Re-subscribing on an account switch could hang at loading.** `removeChannel` only starts the
  leave, and supabase-js hands back that leaving channel for the same topic, which never joins.
  `subscribePlayedLessons` and `subscribeRecentReflections` now use a fresh topic per
  subscription (`uniqueChannelTopic`). Shanks shares both.
- **Merged history appeared only after a relaunch.** The merge moves rows by UPDATE after the new
  account's lists have seeded, and the channels hear INSERTs only. A successful redeem bumps
  `src/account/accountDataVersion.ts`. `useAccountKey()` (uid plus that version) keys the played
  set (`AccountPlayedLessonIdsProvider` in the root layout) and the You tab's reflections, so both
  re-seed.
- **No session meant "Checking your account…" forever.** When starting an anonymous session fails
  (offline at launch, or after a sign-out), `useAccountState` reports `no-session`. The account
  screen then offers Try again and the sign-in buttons. A sign-out that returns `signed-out`
  retries once straight away.
- Tests: Home's buttons are pressed through the real `Home` and the Today route. New route tests
  check that the root layout wraps the Stack in the account-keyed provider and that the You tab
  passes the account key. A hook test covers a uid-to-uid switch. The claim tests cover deferred
  claim, then sign-out, then a different permanent account.
- JS only, no `package.json`, `app.json` or native change.

## 2026-10-08 — Sign in from anywhere: onboarding on first launch, account screen, merge claim (BOI-33, BOI-21)

- **Onboarding was skipped on every launch, not only after a reinstall.** `/` matches
  `app/(tabs)/index.tsx` (route groups add nothing to the URL), and
  `unstable_settings.initialRouteName = 'onboarding'` only places onboarding beneath the matched
  route in the Stack history. Nothing redirected to onboarding, and nothing recorded finishing it.
  No Keychain state was involved: the Supabase session lives in AsyncStorage, which uninstall
  deletes, and SecureStore is unused.
- `src/state/onboardingGate.ts` and `src/navigation/OnboardingGate.tsx`: the tabs layout asks the
  gate first and redirects a fresh install to `/onboarding`. Finishing onboarding (signing in or
  "explore first") writes `becomingone.onboarding-complete.v1` to AsyncStorage. A permanent account
  with no flag counts as onboarded, so a returning signed-in user is not sent through it. Build-30
  testers without the flag see onboarding once. The redirect sits in `(tabs)/_layout.tsx`,
  not a root `app/index.tsx`, which competes with `(tabs)/index` for `/`.
- **Account screen** (`app/account.tsx`, modal; `src/screens/Account.tsx`). Home's account button
  (now labelled "Account") and a new Settings "Account" row open it. Home's gear, also a no-op
  before, now opens Settings. Anonymous: Continue with Apple (iOS) / Continue with Google.
  Signed in: the provider, and Sign out behind a confirmation.
- **Sign-out** (`src/account/signOut.ts`, both backends): end the native Google session (best
  effort), sign out (Supabase `scope: 'local'`), then start a fresh anonymous session. Playback is
  stopped and cleared. Nothing local is wiped; the account's history stays on the server and
  returns with the next sign-in.
- **Merge claim (BOI-21).** Signing in with an identity that already owns an account used to drop
  the anonymous account's reflections and sessions. `src/supabase/accountLink.ts` follows
  GoodParts' pattern. `create_merge_claim()` runs while still anonymous, and the claim is stored
  in AsyncStorage before the switch. `signInWithIdToken` follows, then `claim_anonymous_data`
  with `x-goodparts-expected-uid`. With history at stake, a claim that cannot be minted or stored
  refuses the sign-in. With none, the sign-in is never blocked. `startLaunchAuth` retries an
  unredeemed claim. Firebase keeps its old behaviour.
- **One bind hook per catalog** (`src/supabase/catalogBind.ts`, `signInBind.ts`). Every Apple and
  Google sign-in calls it. Shanks binds to `app=shanks` as before (GOO-1009). BecomingOne's hook
  is a documented no-op that sends nothing until bind-session accepts `app=becomingone` (BOI-24).
- The played set and the You tab's reflections follow the signed-in uid. Before, they kept the
  previous account's data after an account switch or sign-out.
- Tests: Jest has a `components` project (jest-expo iOS preset) for `*.test.tsx`. It renders with
  react-test-renderer, already a devDependency, through `src/testing/render.testutil.tsx`.
  RNTL v14 is not used because its `test-renderer` peer is not in the lockfile. Route tests live
  in `src/routes/`, because a test under `app/` would become a route. Coverage now counts `.tsx`
  files with no test, at 0%, so the "All files" figure dropped from about 82% to about 52%. No
  covered code lost coverage, and every threshold passes.
- JS only. Fingerprints measured in place with the project-pinned @expo/fingerprint, base
  783a39dc and head equal: BecomingOne iOS `b04b3f10…`, Android `5b311643…`; Shanks iOS
  `76051d38…`, Android `9f52c2a2…`.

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
