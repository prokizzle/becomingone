# Decision: Firebase by Default, Supabase Behind a Flag

## Context

BecomingOne was built against the shared Firebase project `goodparts-prod`: anonymous
auth, Firestore collections `meditations`, `chunks` and `courses`, per-user
`users/{uid}/reflections`, and Firebase Storage for audio (`src/firebase/`). GoodParts and
Simple Rituals signed into the same Firebase project anonymously, which produced three
unrelated user ids with no way to join a person's activity across apps
(`docs/supabase-backend-spec.md` §1).

The spec and the phased plan in `docs/plans/2026-06-22-supabase-backend-adoption.md` move
BecomingOne to the shared Supabase project that GoodParts already uses, one phase per PR,
with Firebase kept as the default until a production cutover (plan Phase 8).

## Decision

Every data and auth entry point keeps its Firebase implementation and gains a Supabase
sibling, selected at module load by one flag:

From `src/supabase/config.ts`:

```ts
/** Flag-gated cutover: the app stays on Firebase until this is "true". */
const catalog = Constants.expoConfig?.extra?.meditationCatalog;
export const TABLES = catalogTables(catalog);
export const USE_SUPABASE = catalog === 'shanks' || process.env.EXPO_PUBLIC_USE_SUPABASE === 'true';

if (USE_SUPABASE && (!SUPABASE_URL || !SUPABASE_ANON_KEY)) {
  throw new Error(
    'EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY (or EXPO_PUBLIC_SUPABASE_KEY) are required when EXPO_PUBLIC_USE_SUPABASE=true',
  );
}
```

- `src/supabase/` holds the Supabase side: `config.ts` (client with AsyncStorage session
  storage, `ensureSupabaseAuth`), `content.ts` (catalog reads), `reflections.ts`
  (reflection writes, session records, Realtime feeds), `auth.ts` (Apple and Google
  identity linking), `mappers.ts` (row to app model).
- Each hook in `src/firebase/` (`useMeditations`, `useCourses`, `useCourseDetail`,
  `useMeditationDetail`, `useSingleMeditations`, `usePlayedLessonIds`,
  `useRecentReflections`, and `useNextUnplayedMeditation`, which is exported but no
  screen calls) and each function (`saveReflection`, `ensureAnonymousAuth`,
  `useAuthUser`, `signInWithApple`, `signInWithGoogle`) branches on `USE_SUPABASE` first
  and returns the same shape either way.
- Supabase rows are mapped to the existing Firestore model types, including a
  Timestamp-like shim, so screens and routes never know which backend served them.
- In Supabase mode, content rows hold ready-to-play audio URLs; raw GCS URLs copied from
  Firestore by the seed are still signed through Firebase Storage
  (`src/playback/chunkUrl.ts`).
- `eas.json` sets `EXPO_PUBLIC_USE_SUPABASE: "false"` in the `development`,
  `development-testflight` and `preview` profiles and leaves it unset in `production`, so
  every BecomingOne build profile runs on Firebase. The Shanks catalog forces Supabase on.
- The Supabase client is always constructed, with placeholder URL and key when the env is
  absent, because `src/firebase/*` imports `config.ts` unconditionally; the missing-config
  guard still throws when the flag is on.
- The Supabase catalog is filled by `backend/scripts/seed-becomingone-content.mjs` (repo-root
  path), which copies meditations, chunks and courses from Firestore through Firebase Admin
  with a `goodparts-prod` service account. It is a dry run by default and writes only with
  `--live` (`backend/CLAUDE.md`), and `seed-becomingone-content.test.mjs` covers its row
  mappers (`medDocToRow`, `chunkDocToRow`, `courseDocToRow`).

## Rationale

Recorded in `docs/supabase-backend-spec.md` and the adoption plan:

- The point of the move is one `auth.users.id` across apps, so meditation minutes can be
  joined with the GoodParts journal (spec §4).
- BecomingOne needs no worker, queue or gating RPC: plain RLS-protected table writes plus
  Realtime are enough (spec §3).
- The flag gives a dark launch with no behaviour change while it is off, and a revert path
  by flipping it back without a code change (plan "Flag discipline" and Task 8.1).
- Mappers keep the existing model shapes so call sites stay untouched (spec §6, plan
  DECISION 1).
- The config comment records why the client is built even with the flag off: the Firebase
  modules import it, and an empty URL would crash Firebase-only builds at startup.

## Alternatives Considered

The plan records these choices:

- Timestamp shim versus changing the two consumers to accept a `Date`: the shim was chosen
  to keep the PR small, with consumer clean-up deferred to the Firebase deletion (plan
  DECISION 1).
- Audio stays on Firebase/GCS with absolute URLs stored in the rows, instead of moving to
  Supabase Storage (plan Phase 4 storage decision).
- A Firestore foreign data wrapper was rejected for the content seed in favour of a
  one-off export script (spec §5).

## Outcomes

Phases 3 to 6 of the plan exist in the code: config, mappers, content reads, reflection
writes, session records, Realtime feeds and identity linking, all behind the flag. The
content seed the plan creates is `backend/scripts/seed-becomingone-content.mjs`. The
production cutover (plan Phase 8) has not happened: no `eas.json` profile turns the flag
on. The only build that turns the Supabase path on is Shanks Awareness Training, through
its `meditationCatalog: "shanks"` manifest value.
The comments in `src/supabase/auth.ts` still ask for an on-device check of the
`identity_already_exists` fallback before the flag flips.

## Related

- [Project Intent](../intent/project-intent.md)
- [Feature: Account Sign-In](../intent/feature-account-sign-in.md)
- [Feature: Meditation Library](../intent/feature-meditation-library.md)
- [Feature: Post-Session Reflection](../intent/feature-session-reflection.md)
- [Feature: Reflection History](../intent/feature-reflection-history.md)
- [Decision: Technology Stack](001-tech-stack.md)
- [Decision: Catalog Selection by Explicit Table Map](003-catalog-table-map.md)
- [Decision: Anonymous-First Auth with Apple and Google Linking](004-anonymous-first-auth.md)
- [Decision: Reflections as the Completion Signal](009-reflection-as-completion.md)
- [Decision: Idempotent Session Records](010-idempotent-session-records.md)
- [Decision: BecomingOne Source as the Shared Engine for Shanks](018-shared-engine-for-shanks.md)
- [Pattern: Flag-Branched Backend Entry Point](../knowledge/patterns/flag-branched-entry-point.md)
- [Pattern: Shape-Preserving Row Mapper](../knowledge/patterns/shape-preserving-row-mapper.md)
- [Pattern: Subscribe-Then-Seed Realtime Feed](../knowledge/patterns/subscribe-then-seed-realtime.md)
- [Pattern: Async Result Hook](../knowledge/patterns/async-result-hook.md)
- [Decision: Supabase as the primary backend, Firebase as a flag-gated fallback](../../../goodparts/context/decisions/004-backend-supabase-over-firebase.md)
  — GoodParts mesh: the same flag approach, where Supabase is already the default.
- [Decision: Database as the System of Record](../../../../backend/context/decisions/002-database-as-authority.md)
  — backend mesh: RLS and grants behind the tables this app reads and writes.

## Status

- **Created**: 2026-09-23 (Phase: Intent)
- **Status**: Accepted
- **Note**: Documented from existing implementation
