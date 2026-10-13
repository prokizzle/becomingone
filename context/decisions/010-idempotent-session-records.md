# Decision: Idempotent Session Records

> **Amended by [decision 020](020-anonymous-only-practice-on-device.md) (BOI-42, 2026-10-13).**
> Session records are still written once per clientSessionId, now to the practice log on the phone on
> either backend, not to `meditation_sessions`.

## Context

The shared Supabase backend wants a durable record of meditation time that can be joined
with the other apps' data under one user id. The Supabase spec (§2 "Key gap") notes that
BecomingOne stored no session duration anywhere: completion was only the presence of a
reflection, resume position lived only on the device, and health minutes were never read
back. The native `finished` event can fire more than once across remounts.

## Decision

In Supabase mode, every natural finish upserts one row into `meditation_sessions`
(`shanks_meditation_sessions` for the Shanks catalog), keyed by a client-generated id that
is stable for the whole session.

- `PlaybackManager.loadSession` mints `clientSessionId` with `Crypto.randomUUID()` for a new
  session and stores it on the persisted `nowPlaying` snapshot. A same-lesson rebind of a
  session that is still playable keeps the existing id; a replay after a finish or failure
  gets a fresh one:

From `src/playback/manager.ts`:

```ts
    const sameLessonActive = isLoadedSessionReusable(
      this.currentLessonId,
      args.lessonId,
      store.playbackState,
      this.inFlightLessonId,
    );
    const existingId = sameLessonActive ? store.nowPlaying?.clientSessionId : undefined;
    const clientSessionId = existingId && existingId.length > 0 ? existingId : Crypto.randomUUID();
    usePlaybackStore.setState({
      nowPlaying: { ...args.snapshot, clientSessionId },
    });
```

- `useSessionLifecycle` records the session on finish, independent of whether the reflection
  sheet opens, and skips a snapshot whose id is empty (a session rehydrated from before
  store version 5):

From `src/navigation/useSessionLifecycle.ts`:

```ts
      if (USE_SUPABASE && lessonId) {
        const snap = usePlaybackStore.getState().nowPlaying;
        // Skip a pre-v5 rehydrated session (clientSessionId backfilled to '')—
        // sending '' would collide distinct sessions on (user_id, '') and is
        // worse than dropping the at-most-one in-flight session per upgrade.
        if (snap && snap.lessonId === lessonId && snap.clientSessionId) {
          // Fire-and-forget; idempotent on (user_id, client_session_id).
          void recordSession({
            lessonId,
            durationSeconds: snap.totalSeconds,
            clientSessionId: snap.clientSessionId,
          }).catch((err) => {
            // Durable cross-modal signal — surface failures (repo convention:
            // no silent catches on durable writes, cf. manager.ts Sentry usage).
            Sentry.captureException(err, { tags: { area: 'supabase', stage: 'recordSession' } });
          });
        }
```

- `recordSession` upserts with `onConflict: 'user_id,client_session_id'` and
  `ignoreDuplicates: true`. `duration_seconds` is `nowPlaying.totalSeconds`, the session's
  target length; `completed` defaults to `true`. `user_id` is defaulted server-side.
- The Firebase path writes no session record.

## Rationale

Recorded in `docs/plans/2026-06-22-supabase-backend-adoption.md`:

- DECISION 2: `nowPlaying` "is the only session-scoped state that persists", so the id is
  generated once at load and stashed there; "every finish-callback fire then reuses the same
  id and the DB upsert collapses duplicates".
- DECISION 3: the finish listener fires only on natural completion, so target length is
  close to actual listened time; record `totalSeconds` with `completed = true`, and leave
  partial sessions for later.
- The appendix: "Idempotency is load-bearing … Never generate it inside the finish callback."

The `manager.ts` comment records the later fix for replays: `currentLessonId` is not cleared
on finish, so without the terminal-state check "a replay of the just-finished lesson would
reuse the old id and recordSession's upsert would drop it as a duplicate (losing a real
session)".

## Alternatives Considered

The plan records one rejected alternative: generating the id in the finish callback, which
gives "a fresh UUID per fire → duplicate rows, defeating the unique key". The spec's open
question on whether `duration_seconds` should be target or actual elapsed time was settled on
target (plan DECISION 3).

## Outcomes

No `eas.json` profile turns Supabase mode on for BecomingOne, so today only Shanks
Awareness Training writes these rows. Partial sessions and early stops write nothing.

## Related

- [Project Intent](../intent/project-intent.md)
- [Feature: Guided Session Playback](../intent/feature-guided-session-playback.md)
- [Decision: Firebase by Default, Supabase Behind a Flag](002-firebase-default-supabase-flag.md)
- [Decision: Playback Manager Singleton and Persisted Resume State](007-playback-manager-singleton.md)
- [Decision: Mindful Minutes Written by the Native Engine](008-mindful-minutes-health-write.md)
- [Decision: Reflections as the Completion Signal](009-reflection-as-completion.md)
- [Pattern: Versioned Persisted Store Slice](../knowledge/patterns/versioned-persisted-slice.md)
- [Pattern: Flag-Branched Backend Entry Point](../knowledge/patterns/flag-branched-entry-point.md)
- [Feature: Guided Meditations](../../../../backend/context/intent/feature-guided-meditations.md)
  — backend mesh: the session history tables and their owner-only access.
- [Feature: Guided Meditation Playback](../../../shanks-awareness/context/intent/feature-guided-meditation-playback.md)
  — Shanks mesh

## Status

- **Created**: 2026-09-23 (Phase: Intent)
- **Status**: Accepted
- **Note**: Documented from existing implementation
