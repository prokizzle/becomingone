# Decision: Playback Manager Singleton and Persisted Resume State

## Context

A meditation has to keep playing while the person closes the player, browses the Library or
pauses from the mini player, and it has to offer a resume point after the app is closed.
React components mount and unmount with navigation, so anything that owns the audio engine
inside a route dies with that route.

## Decision

One module-level `PlaybackManager` instance, `playbackManager`, owns the native audio
lifecycle outside the React tree. It writes state into a Zustand store that every surface
reads; routes call its methods and never call the native module themselves.

- The manager attaches the native `state`, `progress` and `finished` listeners once, and
  offers `loadSession`, `toggle`, `seek`, `stop`, the ambient controls,
  `requestHealthKitAuthorization` and `addFinishedListener`.
- `loadSession` waits for the store to rehydrate, rebinds without re-preparing when the same
  lesson is already loaded and still playable (`isLoadedSessionReusable`), and otherwise
  stops the outgoing session and prepares the new one. A finished or failed session is
  prepared again.
- `usePlaybackStore` persists only the resume metadata (`nowPlaying`, `lastProgress`,
  `lastProgressByLesson`) under the AsyncStorage key `bo-playback-store`, version 5; live
  state stays in memory. The `persist` config is quoted in
  [Pattern: Versioned Persisted Store Slice](../knowledge/patterns/versioned-persisted-slice.md).

- Progress is written to the persisted slice at most every 5 seconds, and on every seek, per
  lesson in `lastProgressByLesson`. A natural finish or `stop()` deletes only that lesson's
  entry; `nowPlaying` stays so the Continue card and mini player keep a way back in.
- `useSessionLifecycle` (root layout) subscribes to `addFinishedListener` and opens the
  reflection sheet; `PlayerRoute` binds the route to the manager and has no cleanup that
  stops audio.
- Surfaces read the store through named selectors in `src/playback/selectors.ts`, except
  `PlayerRoute`'s `playbackState` read, which is an inline selector although
  `selectPlaybackState` exists.

## Rationale

The header of `src/playback/manager.ts` records the reason: when the Player route owned
`prepare()` and the subscriptions, "the route's cleanup tore down the SDK on dismiss. Audio
died when the user closed the player." Lifting the SDK out of the React tree means "audio
survives navigation", the mini player can pause without reopening the player, and the Home
Continue row "is a re-bind point, not a re-mount".

The `store.ts` header records why the live fields are not persisted: "a returning user
shouldn't see a stale 'is playing' pill or a frozen live progress bar before the SDK is
loaded." The `loadSession` comment records why it waits for hydration: without it, "a
cold-launch tap on the Continue row reads the default `lastProgress: 0`" and the session
starts from the first chunk. `.claude/agents/playback-invariants-reviewer.md` lists these as
invariants to check on every change to the playback path.

## Alternatives Considered

The route-owned lifecycle that the manager replaced is the only alternative on record
([Anti-pattern: Route-Owned Audio Lifecycle](../knowledge/anti-patterns/route-owned-audio-lifecycle.md)).

## Outcomes

The persisted slice is at version 5 with a migrator that normalises older shapes. Shanks
Awareness Training imports the same `playbackManager` and store, so the invariants hold for
both apps.

## Related

- [Project Intent](../intent/project-intent.md)
- [Feature: Guided Session Playback](../intent/feature-guided-session-playback.md)
- [Feature: Ambient Soundscape](../intent/feature-ambient-soundscape.md)
- [Feature: Persistent Mini Player](../intent/feature-mini-player.md)
- [Feature: Today's Practice](../intent/feature-todays-practice.md)
- [Decision: Composed Chunk Playback in the Native Engine](006-composed-chunk-playback.md)
- [Decision: Idempotent Session Records](010-idempotent-session-records.md)
- [Pattern: Playback Manager Outside the React Tree](../knowledge/patterns/out-of-tree-playback-manager.md)
- [Pattern: Versioned Persisted Store Slice](../knowledge/patterns/versioned-persisted-slice.md)
- [Pattern: Named Store Selectors](../knowledge/patterns/named-store-selectors.md)
- [Pattern: Generation Counter for Superseded Async Work](../knowledge/patterns/generation-counter.md)
- [Pattern: Claim and Release Navigation Guard](../knowledge/patterns/claim-release-navigation-guard.md)
- [Anti-pattern: Route-Owned Audio Lifecycle](../knowledge/anti-patterns/route-owned-audio-lifecycle.md)
- [Feature: Guided Meditation Playback](../../../shanks-awareness/context/intent/feature-guided-meditation-playback.md)
  — Shanks mesh

## Status

- **Created**: 2026-09-23 (Phase: Intent)
- **Status**: Accepted
- **Note**: Documented from existing implementation
