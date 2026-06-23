# BecomingOne — Supabase Backend Adoption Spec

## 1. Objective

Move BecomingOne off the shared Firebase `goodparts-prod` project onto the shared **Supabase project `goodparts`** (ref `leedktubqleobkmejral`), using native Supabase anonymous auth so meditation activity becomes joinable with the goodparts journal under one cross-app identity.

**Context.** BecomingOne, goodparts, and simplerituals all currently call `signInAnonymously()` against the same Firebase project, producing three unrelated uids with no join key. goodparts has already built and deployed the Supabase backend (relational Postgres, RLS owner policies, column-locked billing, pgvector, pgmq queues, a `submit_entry` RPC, a Cloud Run worker, and Realtime). This spec describes how BecomingOne adopts that same backend. Reference FE implementation: `/home/prokizzle/repos/goodparts/src/supabase/config.ts` and `/home/prokizzle/repos/goodparts/src/supabase/journal.ts`.

---

## 2. Current State

### Framework
Expo 56.0.11, React Native 0.85.3, React 19.2.3, expo-router (file-based). State: Zustand 5 + XState 5. Audio via the local monorepo package `@feelingmindful/meditation-audio`. iOS HealthKit native module. Sentry 7. (`/home/prokizzle/repos/becomingone/package.json`)

### Auth (today: Firebase anonymous)
`ensureAnonymousAuth()` calls `auth().signInAnonymously()` on first launch, caches an in-flight promise to de-dupe concurrent callers, and persists the uid via the SDK's keychain-backed token storage. Apple/Google OAuth can `linkWithCredential` to upgrade the anonymous account in place, falling back to `signInWithCredential` on `auth/credential-already-in-use`. (`/home/prokizzle/repos/becomingone/src/firebase/auth.ts:23-45`, `:84-115`)

### Firestore data model (against shared `goodparts-prod`)

**Read-only shared content** (`/home/prokizzle/repos/becomingone/src/firebase/firestore.ts:12-62`):

- `meditations/{id}` — `{ title, theme, hasChunks, duration (raw audio seconds), audioUrl?, coverAsset?, mantra?, author?, ambientUrl?, ambientLabel? }`
- `chunks/{id}` — `{ meditationId|null, order, function: 'intro'|'body'|'rescue'|'closing', text, audioUrl, duration }`. Queried `where('meditationId','==',id).orderBy('order','asc')`.
- `courses/{id}` — `{ title, meditationIds[], description?, coverAsset?, order?, publishedAt? (Timestamp) }`

**User-scoped read-write** (`users/{uid}/**`):

- `users/{uid}/reflections/{auto-id}` — the ONLY thing BecomingOne writes. Shape (`/home/prokizzle/repos/becomingone/src/firebase/reflections.ts:11-18`, `:36-45`):
  ```
  { lessonId: string, body: string, moods: string[],
    createdAt: Timestamp (client), serverCreatedAt: serverTimestamp() }
  ```
  Written fire-and-forget after a session via `saveReflection()`. Read by two live `onSnapshot` listeners:
  - `usePlayedLessonIds()` → builds `Set<lessonId>` driving course completion/lock state, MiniPlayer visibility, Today/Continue card. (`/home/prokizzle/repos/becomingone/src/firebase/usePlayedLessonIds.ts:24-40`)
  - `useRecentReflections(limit)` → newest-first journal feed. (`/home/prokizzle/repos/becomingone/src/firebase/useRecentReflections.ts:25-39`)

**Storage.** Audio + cover assets in `goodparts-prod.firebasestorage.app`, resolved through `getDownloadURL()` (`/home/prokizzle/repos/becomingone/src/firebase/storage.ts:15`).

**Cloud Functions.** `functions.ts` is just a callable factory (`/home/prokizzle/repos/becomingone/src/firebase/functions.ts:8-11`); the client invokes none. The only relevant function lives in the backend repo: `generateCrossModalSummary` aggregates a weekly digest but hardcodes `meditationMinutes: 0` with `// TODO: query BecomingOne data` (`/home/prokizzle/repos/feeling-mindful-backend/functions/src/cross-modal-summary.ts:116`) — because there is no join key from goodparts' uid to BecomingOne's uid today.

### Key gap
BecomingOne stores **no explicit session duration** in Firestore. Completion is binary (presence of a reflection doc); resume position lives only in device-local AsyncStorage; HealthKit gets minutes via the native SDK but the app never reads them back. So "meditation minutes" as a cross-modal signal **does not exist as durable data yet** — this spec must introduce it.

---

## 3. Target Architecture

BecomingOne's backend needs are simple: read shared content, write per-user session/reflection rows, watch them live. **No LLM stages, no quota gate, no async pipeline.** Therefore: **no worker, no pgmq, no gating RPC.** Plain RLS-protected table writes + Realtime are sufficient. (Contrast with goodparts, which needs `submit_entry` + worker because it runs an LLM pipeline.)

### Tables (Postgres, schema `public`)

Content tables are **shared** with the other apps (read-only to clients via RLS). If goodparts/simplerituals have already created `meditations`/`chunks`/`courses`, reuse them; otherwise create here.

#### `meditations` (shared content, read-only to authenticated)
| column | type | notes |
|---|---|---|
| id | text PK | preserve existing Firestore ids |
| title | text not null | |
| theme | text | |
| has_chunks | boolean not null default false | |
| duration | int | raw audio seconds |
| audio_url | text | |
| cover_asset | text | |
| mantra | text | |
| author | text | |
| ambient_url | text | |
| ambient_label | text | |

RLS: `SELECT` to `authenticated`/`anon`. No client INSERT/UPDATE/DELETE (content seeded server-side).

#### `chunks` (shared content)
| column | type | notes |
|---|---|---|
| id | text PK | |
| meditation_id | text references meditations(id) | nullable (standalone rescues) |
| order_index | int not null | `order` is reserved; map in mapper |
| function | text not null | check in ('intro','body','rescue','closing') |
| text | text | |
| audio_url | text not null | |
| duration | int not null | |

Index: `(meditation_id, order_index)`. RLS SELECT-only.

#### `courses` (shared content)
| column | type | notes |
|---|---|---|
| id | text PK | |
| title | text not null | |
| meditation_ids | text[] not null default '{}' | |
| description | text | |
| cover_asset | text | |
| sort_order | int | |
| published_at | timestamptz | |

RLS SELECT-only.

#### `reflections` (per-user, read-write) — replaces `users/{uid}/reflections`
| column | type | client-writable? | notes |
|---|---|---|---|
| id | uuid PK default gen_random_uuid() | no | server-assigned |
| user_id | uuid not null default auth.uid() references auth.users(id) | no (defaulted) | RLS owner key |
| lesson_id | text not null | **yes** | the meditation/lesson id |
| body | text not null default '' | **yes** | optional reflection text |
| moods | text[] not null default '{}' | **yes** | mood tags |
| created_at | timestamptz not null default now() | no | replaces both `createdAt` + `serverCreatedAt` |

RLS owner policies (the standard backend pattern):
```sql
alter table reflections enable row level security;
create policy reflections_select on reflections for select using (user_id = auth.uid());
create policy reflections_insert on reflections for insert with check (user_id = auth.uid());
create policy reflections_update on reflections for update using (user_id = auth.uid());
```
Column lock: `REVOKE UPDATE (user_id, id, created_at) ON reflections FROM authenticated;` so clients can only mutate `lesson_id`/`body`/`moods`. INSERT relies on the `user_id` default = `auth.uid()` (don't let the client set it).

#### `meditation_sessions` (per-user, read-write) — NEW, the cross-modal signal
This is the durable record that does not exist today. Write one row on natural session finish (the `addFinishedListener` callback in `app/_layout.tsx:104-114`), separate from the optional reflection.

| column | type | client-writable? | notes |
|---|---|---|---|
| id | uuid PK default gen_random_uuid() | no | |
| user_id | uuid not null default auth.uid() references auth.users(id) | no | RLS owner key |
| lesson_id | text not null | **yes** | |
| duration_seconds | int not null | **yes** | actual played length the engine reports (`targetDurationMs`/1000); enables `meditationMinutes` |
| completed | boolean not null default true | **yes** | natural finish vs partial |
| client_session_id | text not null | **yes** | client-generated UUID for idempotency |
| created_at | timestamptz not null default now() | no | |

Idempotency: `UNIQUE (user_id, client_session_id)`; writes use upsert `ON CONFLICT (user_id, client_session_id) DO NOTHING` so a retried finish-callback can't double-count minutes. RLS owner policies as above; `REVOKE UPDATE (user_id, id, created_at)` from `authenticated`.

### RPC?
**Not required.** No trial/quota gate exists for meditations, and there's no atomic multi-row + enqueue step. Direct RLS-protected `insert`/`upsert` covers both `reflections` and `meditation_sessions`. (If a future free-tier session cap is added, introduce a `submit_session` SECURITY DEFINER RPC mirroring goodparts' `submit_entry` — but not now.)

### Worker / pgmq?
**Not required.** BecomingOne does no async or LLM compute. The cross-modal aggregation (`meditationMinutes`) runs in the shared backend as a scheduled job (pg_cron or the existing scheduled function) that now `SUM(duration_seconds)/60` from `meditation_sessions` — it does not need a BecomingOne worker.

### Realtime
**Yes**, to replace the two `onSnapshot` listeners. Publish `reflections` (and optionally `meditation_sessions`) and subscribe via `postgres_changes` filtered on the user's rows, exactly as goodparts does in `subscribeEntryStatus` (`/home/prokizzle/repos/goodparts/src/supabase/journal.ts` subscribe block). `usePlayedLessonIds` and `useRecentReflections` become Realtime channel subscriptions over `reflections`.

---

## 4. Identity + Cross-App Join

Adopt **Supabase native anonymous auth** (`supabase.auth.signInAnonymously()`), with `linkIdentity` for later Apple/Google upgrade — the direct analog of today's `linkWithCredential` flow in `auth.ts:84-115`. Persist the session in AsyncStorage (the goodparts client config already does this).

**The join key is `auth.users.id`.** All three apps sign into the **same** Supabase project, so an anonymous user has ONE `auth.uid()` across apps once linked to a shared identity (email/Apple/Google) via `linkIdentity`. Every per-user row (`reflections.user_id`, `meditation_sessions.user_id`, goodparts' `entries.user_id`) is `auth.uid()`. The cross-modal summary that today hardcodes `meditationMinutes: 0` becomes a real join:

```sql
-- per user, per week
select coalesce(sum(duration_seconds), 0) / 60 as meditation_minutes
from meditation_sessions
where user_id = $1 and created_at >= $week_start;
```

joined against goodparts' `entries`/`parts` and simplerituals' completions on the same `user_id`. This is impossible under Firebase because each app's `signInAnonymously()` mints an unrelated uid with no shared identity record. One shared `auth.users` is the entire point of the migration.

---

## 5. Data Migration

**None.** There are no production users (every install is a throwaway anonymous Firebase uid; reflections are device-tied with no recovery path), so there is nothing to preserve. Create greenfield Supabase tables and let the flag cutover route all new writes to Supabase.

Content (`meditations`/`chunks`/`courses`) is the only data worth moving, and it is authored/seeded content, not user data — port it via a one-off seed script (export Firestore docs → insert with preserved ids) or reuse whatever goodparts/simplerituals already loaded into the shared content tables. **The Firebase FDW (postgres foreign data wrapper over Firestore) is not warranted** for a one-time content seed of three small collections; a plain export/insert script is simpler.

---

## 6. Frontend Changes (mirror goodparts)

Add `src/supabase/`, structured exactly like `/home/prokizzle/repos/goodparts/src/supabase/`:

1. **`config.ts`** — copy goodparts verbatim: `@supabase/supabase-js` client with `AsyncStorage` session storage, `USE_SUPABASE = process.env.EXPO_PUBLIC_USE_SUPABASE === 'true'`, throw if URL/key missing when enabled, and `ensureSupabaseAuth()` with the in-flight-guard (`signInInFlight ??= ...`) to de-dupe anonymous sign-in. Env: `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_KEY` (publishable).

2. **`mappers.ts`** — pure `row -> model` functions, no network. `rowToMeditation`, `rowToChunk` (maps `order_index` → `order`), `rowToCourse`, `rowToReflection` (collapses `created_at` into the single timestamp the UI uses). Keeps the existing `Meditation`/`Chunk`/`Course`/`ReflectionRecord` interface shapes so call sites are untouched.

3. **`content.ts`** — network reads: `getMeditation`, `getChunksForMeditation` (`.eq('meditation_id', id).order('order_index')`), `getCourse`, `listCourses`, `listMeditations`.

4. **`reflections.ts`** — `saveReflection({ lessonId, body, moods })` → `supabase.from('reflections').insert(...)` after `ensureSupabaseAuth()`; `recordSession({ lessonId, durationSeconds, clientSessionId })` → upsert into `meditation_sessions` `ON CONFLICT DO NOTHING`. Realtime subscriptions `subscribePlayedLessons(onChange)` and `subscribeRecentReflections(limit, onChange)` replacing the `onSnapshot` hooks.

5. **Flag-gating.** Every existing `src/firebase/*` entry point gets a Supabase sibling; the hooks (`usePlayedLessonIds`, `useRecentReflections`, `useMeditations`, `useCourses`, etc.) and `auth` branch on `USE_SUPABASE` and call the Supabase path when true, else the current Firebase path. Firebase stays the default until the flag flips — same cutover discipline as goodparts.

6. **`auth`.** Add `ensureSupabaseAuth` usage and a Supabase `linkIdentity` path for the Apple/Google upgrade, gated by `USE_SUPABASE`.

---

## 7. Phased Plan (each phase = one shippable PR)

1. **Backend schema.** Migration creating `reflections` + `meditation_sessions` with RLS owner policies, column REVOKEs, idempotency UNIQUE, and Realtime publication. Reuse/confirm shared `meditations`/`chunks`/`courses`. (Backend repo.)
2. **Content seed.** One-off script porting Firestore `meditations`/`chunks`/`courses` (preserving ids) into Supabase, or verify shared content already loaded.
3. **FE supabase scaffold.** Add `src/supabase/{config,mappers}.ts` + env wiring (`EXPO_PUBLIC_SUPABASE_URL/KEY/USE_SUPABASE`), no call-site changes yet. Unit-test mappers + `ensureSupabaseAuth` to the 100%-coverage bar.
4. **FE content reads behind flag.** `content.ts` + flag-branch the content hooks (`useMeditations`, `useCourses`, `useMeditationDetail`, `useCourseDetail`). Audio URL resolution swaps `getDownloadURL` for Supabase Storage / stored URLs.
5. **FE writes + Realtime behind flag.** `reflections.ts` (`saveReflection`, `recordSession`) + Realtime `usePlayedLessonIds`/`useRecentReflections`. Wire `recordSession` into the finish listener in `app/_layout.tsx`.
6. **Native anon auth + linkIdentity behind flag.** Branch `ensureAnonymousAuth`/`useAuthUser`/`signInWithApple`/`signInWithGoogle` to Supabase when `USE_SUPABASE`.
7. **Cross-modal wiring (backend).** Replace `meditationMinutes: 0` with the `SUM(duration_seconds)/60` join on shared `auth.users.id`.
8. **Cutover.** Flip `EXPO_PUBLIC_USE_SUPABASE=true` in production; later delete the Firebase paths.

---

## 8. Risks / Open Questions

- **Shared content ownership.** Who owns the `meditations`/`chunks`/`courses` tables across the three apps? Need a single seed source of truth to avoid divergent ids. Confirm whether goodparts/simplerituals already created them.
- **`order` keyword.** Firestore field `order` and SQL `ORDER` collide; using `order_index` avoids quoting, but the mapper must translate so `Chunk.order` stays the FE contract.
- **Session-minutes accuracy.** The engine reports `targetDurationMs`, not necessarily real listened time; decide whether `duration_seconds` is target or actual elapsed, since it feeds cross-modal minutes. The finish listener fires only on natural completion — partial sessions need an explicit `completed=false` write if we want them counted.
- **Idempotent finish.** `addFinishedListener` can fire more than once across remounts; the `(user_id, client_session_id)` UNIQUE + `ON CONFLICT DO NOTHING` is load-bearing for not double-counting minutes.
- **Realtime vs. snapshot semantics.** Firestore `onSnapshot` delivers the full current set on subscribe; Supabase `postgres_changes` delivers deltas. The hooks must seed initial state with a one-shot `select` before subscribing (goodparts does this via `getEntryStatus` before `subscribeEntryStatus`).
- **OAuth linking divergence.** Supabase `linkIdentity` error semantics differ from Firebase's `auth/credential-already-in-use`; the upgrade flow's fallback branch needs re-testing against Supabase's identity-already-linked error.
- **Storage.** Decide whether audio moves to Supabase Storage or stays on GCS with stored absolute URLs; if it stays on Firebase Storage, the signed-URL TTL and auth-token resolution (`getDownloadURL`) need a non-Firebase equivalent.
- **100% coverage gate.** Each phase must keep `.ts` source at 100% coverage; the flag-branched hooks need both Firebase and Supabase paths exercised.
