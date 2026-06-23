# BecomingOne — Supabase Backend Adoption Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Move BecomingOne off shared Firebase `goodparts-prod` onto the shared Supabase project `goodparts` (ref `leedktubqleobkmejral`) with native anonymous auth, so meditation activity becomes joinable with the goodparts journal under one cross-app `auth.users.id`.

**Architecture:** Plain RLS-protected Postgres tables + Supabase Realtime — **no worker, no pgmq, no gating RPC** (BecomingOne does no LLM/async compute). The frontend gains a `src/supabase/` layer mirroring `/home/prokizzle/repos/goodparts/src/supabase/`, every data entry point gets a Supabase sibling, and the whole thing is dark-launched behind `EXPO_PUBLIC_USE_SUPABASE` so Firebase stays the default until the flag flips. A new `meditation_sessions` table introduces the durable "meditation minutes" signal that does not exist today.

**Tech Stack:** Expo SDK 56 / React Native 0.85 / expo-router; `@supabase/supabase-js` v2 + `react-native-url-polyfill` + AsyncStorage session storage; Postgres 15 + RLS (Supabase CLI migrations, pgTAP tests); Jest (jsdom) for FE unit tests.

**Two repos are touched:**
- **FE:** `/home/prokizzle/repos/becomingone` (this repo)
- **Backend:** `/home/prokizzle/repos/feeling-mindful-supabase` (Supabase CLI project: `supabase/migrations/`, `supabase/tests/`)
- **Cross-modal only (Phase 7):** `/home/prokizzle/repos/feeling-mindful-backend` (the existing Firebase functions repo)

**Reference implementation to copy:** `/home/prokizzle/repos/goodparts/src/supabase/{config,mappers,journal}.ts` and `/home/prokizzle/repos/feeling-mindful-supabase/supabase/migrations/20260621000001_init_schema.sql`.

---

## How to use this plan

- Each **Phase** = one shippable PR (matches spec §7). Ship and merge a phase before starting the next.
- Each **Task** is bite-sized (2–5 min). Steps inside a task are: write failing test → run it red → minimal implementation → run it green → commit.
- **TDD applies to pure code** (mappers, SQL invariants via pgTAP). Network-glue files (`config.ts`, `content.ts`, `reflections.ts`) are **excluded from JS coverage** exactly as goodparts excludes `config.ts`/`journal.ts` — they are integration-shaped (native client construction + module-load env throw), not pure units. Don't fight the coverage gate by writing brittle mock-the-whole-client tests; test the pure mappers fully and exclude the glue.
- Commit after every green step. Use `npm run typecheck && npm test` as the FE gate; `supabase test db` as the backend gate.

### Decision points flagged inline

Three genuine design choices appear as **DECISION** callouts inside tasks. Each has a recommended default so execution is never blocked — change only if you disagree with the rationale:
1. Reflection `createdAt` shape in the Supabase mapper (Timestamp-like shim vs. changing the consumer).
2. Where `client_session_id` is generated for `meditation_sessions` idempotency.
3. Whether `duration_seconds` is target length or actual elapsed.

---

# Phase 1 — Backend schema (repo: `feeling-mindful-supabase`)

**PR title:** `feat(db): becomingone reflections + meditation_sessions + content tables`

**Goal:** One migration creating `meditations` / `chunks` / `courses` (shared content, SELECT-only) and `reflections` / `meditation_sessions` (per-user, RLS owner + column lock + idempotency), plus the Realtime publication. pgTAP test proving the RLS + column-lock + idempotency invariants.

**Pre-flight (do this first — answers spec open question §8 "Shared content ownership"):**

```bash
cd /home/prokizzle/repos/feeling-mindful-supabase
# Confirm content tables do NOT already exist (as of writing they don't —
# init_schema.sql has no meditations/chunks/courses). If another app added them
# since, reuse theirs and SKIP the content-table CREATEs in Task 1.2.
grep -rn "create table public.meditations\|create table public.courses\|create table public.chunks" supabase/migrations/
```

Expected: no matches → create them here. If matches exist → reuse, and in Task 1.2 create only `reflections` + `meditation_sessions`.

---

### Task 1.1: Create the migration file skeleton

**Files:**
- Create: `/home/prokizzle/repos/feeling-mindful-supabase/supabase/migrations/20260622000001_becomingone_schema.sql`

**Step 1: Create the file with header + transaction wrapper**

```sql
-- BecomingOne — content tables (shared, read-only) + per-user reflections and
-- meditation_sessions (RLS owner policies, column locks, idempotency, Realtime).
-- BecomingOne does NO async/LLM compute: no worker, no pgmq, no gating RPC.
-- Mirrors the owner-RLS + column-lock pattern from 20260621000001_init_schema.sql.
```

**Step 2: Commit the skeleton**

```bash
cd /home/prokizzle/repos/feeling-mindful-supabase
git checkout -b feat/becomingone-schema
git add supabase/migrations/20260622000001_becomingone_schema.sql
git commit -m "chore(db): add becomingone schema migration skeleton"
```

---

### Task 1.2: Content tables (shared, SELECT-only)

**Files:**
- Modify: `supabase/migrations/20260622000001_becomingone_schema.sql`

**Step 1: Append the content tables**

```sql
-- ---------------------------------------------------------------------------
-- Shared content (read-only to clients). Ids preserved from Firestore.
-- ---------------------------------------------------------------------------
create table if not exists public.meditations (
  id           text primary key,
  title        text not null,
  theme        text,
  has_chunks   boolean not null default false,
  duration     integer,                       -- raw audio seconds
  audio_url    text,
  cover_asset  text,
  mantra       text,
  author       text,
  ambient_url  text,
  ambient_label text
);

create table if not exists public.chunks (
  id            text primary key,
  meditation_id text references public.meditations(id) on delete cascade,  -- nullable: standalone rescues
  order_index   integer not null,             -- `order` is a SQL keyword; mapper maps order_index -> order
  function      text not null check (function in ('intro','body','rescue','closing')),
  text          text,
  audio_url     text not null,
  duration      integer not null
);
create index if not exists chunks_meditation_order_idx on public.chunks (meditation_id, order_index);

create table if not exists public.courses (
  id             text primary key,
  title          text not null,
  meditation_ids text[] not null default '{}',
  description    text,
  cover_asset    text,
  sort_order     integer,
  published_at   timestamptz
);
```

**Step 2: Commit**

```bash
git add -A && git commit -m "feat(db): becomingone content tables (meditations/chunks/courses)"
```

---

### Task 1.3: Per-user tables (`reflections`, `meditation_sessions`)

**Files:**
- Modify: `supabase/migrations/20260622000001_becomingone_schema.sql`

**Step 1: Append the user-owned tables**

```sql
-- ---------------------------------------------------------------------------
-- reflections — replaces Firestore users/{uid}/reflections.
-- ---------------------------------------------------------------------------
create table public.reflections (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  lesson_id  text not null,
  body       text not null default '',
  moods      text[] not null default '{}',
  created_at timestamptz not null default now()
);
create index reflections_user_created_idx on public.reflections (user_id, created_at desc);
create index reflections_user_lesson_idx  on public.reflections (user_id, lesson_id);

-- ---------------------------------------------------------------------------
-- meditation_sessions — NEW durable cross-modal signal (meditation minutes).
-- Written once on natural session finish, idempotent on (user_id, client_session_id).
-- ---------------------------------------------------------------------------
create table public.meditation_sessions (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null default auth.uid() references auth.users(id) on delete cascade,
  lesson_id         text not null,
  duration_seconds  integer not null,
  completed         boolean not null default true,
  client_session_id text not null,                 -- client-generated, stable per session
  created_at        timestamptz not null default now(),
  unique (user_id, client_session_id)              -- idempotency key
);
create index meditation_sessions_user_created_idx on public.meditation_sessions (user_id, created_at desc);
```

**Step 2: Commit**

```bash
git add -A && git commit -m "feat(db): reflections + meditation_sessions tables"
```

---

### Task 1.4: RLS, grants, and column locks

**Files:**
- Modify: `supabase/migrations/20260622000001_becomingone_schema.sql`

**Step 1: Append RLS + grants. This is the security core — match `init_schema.sql` exactly.**

```sql
-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table public.meditations          enable row level security;
alter table public.chunks               enable row level security;
alter table public.courses              enable row level security;
alter table public.reflections          enable row level security;
alter table public.meditation_sessions  enable row level security;

-- Content: anyone signed in (incl. anon sign-ins, role=authenticated) may read.
create policy meditations_read on public.meditations for select to anon, authenticated using (true);
create policy chunks_read      on public.chunks      for select to anon, authenticated using (true);
create policy courses_read     on public.courses     for select to anon, authenticated using (true);

-- Owner read/write for the two per-user tables. auth.uid() wrapped in a
-- subselect so the planner caches it once per statement (Supabase RLS perf).
do $$
declare t text;
begin
  foreach t in array array['reflections','meditation_sessions'] loop
    execute format($f$
      create policy %1$I_owner_all on public.%1$I
        for all to authenticated
        using (user_id = (select auth.uid()))
        with check (user_id = (select auth.uid()));
    $f$, t);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- Base privileges. Content tables: SELECT only. Per-user tables: full DML,
-- narrowed by RLS above. anon gets SELECT on content only (app signs in for writes).
-- ---------------------------------------------------------------------------
grant usage on schema public to anon, authenticated;
grant select on public.meditations, public.chunks, public.courses to anon, authenticated;
grant select, insert, update, delete on public.reflections, public.meditation_sessions to authenticated;

-- ---------------------------------------------------------------------------
-- Column locks: clients may only mutate content columns, never identity/audit
-- columns. INSERT relies on the user_id DEFAULT auth.uid(), so the client never
-- sets user_id. Must come AFTER the base grant so it narrows UPDATE.
-- ---------------------------------------------------------------------------
revoke update on table public.reflections from authenticated;
grant  update (lesson_id, body, moods) on table public.reflections to authenticated;

revoke update on table public.meditation_sessions from authenticated;
grant  update (lesson_id, duration_seconds, completed, client_session_id)
  on table public.meditation_sessions to authenticated;
```

**Step 2: Commit**

```bash
git add -A && git commit -m "feat(db): RLS owner policies + grants + column locks for becomingone tables"
```

---

### Task 1.5: Realtime publication

**Files:**
- Modify: `supabase/migrations/20260622000001_becomingone_schema.sql`

**Step 1: Append the idempotent publication add (mirror `20260621000004_realtime.sql`)**

```sql
-- ---------------------------------------------------------------------------
-- Realtime: client watches its own reflections (replaces Firestore onSnapshot).
-- RLS still applies — a user only receives change events for their own rows.
-- meditation_sessions added too so future surfaces can watch minutes live.
-- ---------------------------------------------------------------------------
do $$
declare tbl text;
begin
  foreach tbl in array array['reflections','meditation_sessions'] loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = tbl
    ) then
      execute format('alter publication supabase_realtime add table public.%I', tbl);
    end if;
  end loop;
end $$;
```

**Step 2: Commit**

```bash
git add -A && git commit -m "feat(db): publish reflections + meditation_sessions to supabase_realtime"
```

---

### Task 1.6: pgTAP test — write it failing

**Files:**
- Create: `supabase/tests/becomingone_rls_test.sql`

**Step 1: Write the test (mirrors `supabase/tests/rls_test.sql` structure).**

```sql
-- BecomingOne RLS + column-lock + idempotency guarantees (pgTAP).
-- Run with: supabase test db
begin;
select plan(9);

-- Seed as the privileged migration role.
insert into auth.users (id, instance_id, aud, role, email, created_at, updated_at)
values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'alice@bo.dev', now(), now()),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'bob@bo.dev', now(), now());

insert into public.meditations (id, title) values ('m1', 'Meditation One');
insert into public.reflections (user_id, lesson_id, body) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'm1', 'alice reflection'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'm1', 'bob reflection');

-- Become Alice.
set local role authenticated;
set local "request.jwt.claims" = '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}';

select is(
  (select count(*)::int from public.reflections),
  1, 'alice sees only her own reflection (RLS isolation)');

select is(
  (select count(*)::int from public.reflections where body = 'bob reflection'),
  0, 'alice cannot see bob''s reflection');

select is(
  (select count(*)::int from public.meditations),
  1, 'alice can read shared content (meditations)');

select lives_ok(
  $$ insert into public.reflections (lesson_id, body, moods) values ('m1', 'new', '{calm}') $$,
  'alice can insert a reflection (user_id defaults to auth.uid())');

select throws_ok(
  $$ insert into public.reflections (user_id, lesson_id, body) values ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'm1', 'forged') $$,
  '42501', null,
  'alice CANNOT insert a reflection owned by bob (RLS WITH CHECK)');

select throws_ok(
  $$ insert into public.meditations (id, title) values ('m2', 'forged content') $$,
  '42501', null,
  'alice CANNOT write shared content (no INSERT grant)');

-- meditation_sessions idempotency: second upsert with same client_session_id is a no-op.
select lives_ok(
  $$ insert into public.meditation_sessions (lesson_id, duration_seconds, client_session_id)
     values ('m1', 600, 'cs-1') on conflict (user_id, client_session_id) do nothing $$,
  'first session insert succeeds');
select lives_ok(
  $$ insert into public.meditation_sessions (lesson_id, duration_seconds, client_session_id)
     values ('m1', 600, 'cs-1') on conflict (user_id, client_session_id) do nothing $$,
  'duplicate finish-callback is a no-op (ON CONFLICT DO NOTHING)');
select is(
  (select count(*)::int from public.meditation_sessions where client_session_id = 'cs-1'),
  1, 'minutes are not double-counted');

select * from finish();
rollback;
```

**Step 2: Run the test — expect it to fail until the migration is applied locally**

```bash
cd /home/prokizzle/repos/feeling-mindful-supabase
supabase start          # if not already running
supabase test db
```
Expected (before `db reset` picks up the new migration): failures / missing relation. If `supabase test db` auto-applies migrations to the shadow DB, it should instead go green immediately — in which case skip to Step 3.

**Step 3: Apply migration locally and re-run green**

```bash
supabase db reset       # replays all migrations incl. the new one
supabase test db
```
Expected: `All 9 tests passed`.

**Step 4: Commit**

```bash
git add supabase/tests/becomingone_rls_test.sql
git commit -m "test(db): RLS, column-lock, idempotency guarantees for becomingone tables"
```

---

### Task 1.7: Push to the shared project + open PR

**Step 1: Push the migration to the linked `goodparts` project**

```bash
cd /home/prokizzle/repos/feeling-mindful-supabase
supabase db push        # applies 20260622000001 to leedktubqleobkmejral
```
Expected: `Applying migration 20260622000001_becomingone_schema.sql... done`.

> **SECURITY / SHARED-RESOURCE NOTE:** This writes to the **shared production** Supabase project used by goodparts and simplerituals. Confirm with the backend owner before `db push`. The migration is additive (new tables only, `create table if not exists` for content) and touches no existing table, but pushing to shared prod is outward-facing — get a thumbs-up first.

**Step 2: Push branch, open PR, stop**

```bash
git push -u origin feat/becomingone-schema
gh pr create --fill --title "feat(db): becomingone reflections + meditation_sessions + content tables"
```

**Phase 1 done when:** PR merged, `supabase test db` green, tables visible in the `goodparts` project.

---

# Phase 2 — Content seed (repo: `feeling-mindful-supabase`)

**PR title:** `feat(seed): port BecomingOne Firestore content into Supabase`

**Goal:** Move `meditations` / `chunks` / `courses` from Firestore (`goodparts-prod`) into the new Supabase tables, **preserving ids** (spec §5: no user-data migration — only authored content). A plain export→insert script; the Firestore FDW is not warranted for three small collections.

**Pre-flight (answers spec §8 again):** If goodparts/simplerituals already seeded shared content with the same ids, **skip the writes** and just verify row counts (Task 2.4). Otherwise seed from BecomingOne's Firestore as the source of truth.

---

### Task 2.1: Seed-script scaffold + idempotent transform helper (TDD)

**Files:**
- Create: `scripts/seed-becomingone-content.mjs`
- Create: `scripts/seed-becomingone-content.test.mjs` (node:test)

**Step 1: Write the failing test for the pure transform**

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { medDocToRow, chunkDocToRow, courseDocToRow } from './seed-becomingone-content.mjs';

test('medDocToRow maps Firestore fields to snake_case row, preserving id', () => {
  const row = medDocToRow('med-1', {
    title: 'Calm', theme: 'rest', hasChunks: true, duration: 600,
    audioUrl: 'a.mp3', coverAsset: 'c.png', mantra: 'be', author: 'BO',
    ambientUrl: 'r.mp3', ambientLabel: 'Rain',
  });
  assert.deepEqual(row, {
    id: 'med-1', title: 'Calm', theme: 'rest', has_chunks: true, duration: 600,
    audio_url: 'a.mp3', cover_asset: 'c.png', mantra: 'be', author: 'BO',
    ambient_url: 'r.mp3', ambient_label: 'Rain',
  });
});

test('chunkDocToRow maps order -> order_index and defaults missing meditationId to null', () => {
  const row = chunkDocToRow('ch-1', { meditationId: 'med-1', order: 2, function: 'body', text: 't', audioUrl: 'a.mp3', duration: 30 });
  assert.equal(row.order_index, 2);
  assert.equal(row.meditation_id, 'med-1');
  const standalone = chunkDocToRow('ch-2', { order: 0, function: 'rescue', audioUrl: 'a.mp3', duration: 30 });
  assert.equal(standalone.meditation_id, null);
});

test('courseDocToRow maps order -> sort_order and Firestore Timestamp -> ISO', () => {
  const row = courseDocToRow('co-1', {
    title: 'Course', meditationIds: ['med-1'], description: 'd', coverAsset: 'c.png',
    order: 1, publishedAt: { toDate: () => new Date('2026-01-01T00:00:00Z') },
  });
  assert.equal(row.sort_order, 1);
  assert.deepEqual(row.meditation_ids, ['med-1']);
  assert.equal(row.published_at, '2026-01-01T00:00:00.000Z');
});
```

**Step 2: Run it red**

```bash
cd /home/prokizzle/repos/feeling-mindful-supabase
node --test scripts/seed-becomingone-content.test.mjs
```
Expected: FAIL — cannot find module / exports undefined.

**Step 3: Implement the pure transforms (export them; keep network out of this section)**

```js
// scripts/seed-becomingone-content.mjs
export function medDocToRow(id, d) {
  return {
    id, title: d.title, theme: d.theme ?? null, has_chunks: !!d.hasChunks,
    duration: d.duration ?? null, audio_url: d.audioUrl ?? null,
    cover_asset: d.coverAsset ?? null, mantra: d.mantra ?? null, author: d.author ?? null,
    ambient_url: d.ambientUrl ?? null, ambient_label: d.ambientLabel ?? null,
  };
}
export function chunkDocToRow(id, d) {
  return {
    id, meditation_id: d.meditationId ?? null, order_index: d.order ?? 0,
    function: d.function, text: d.text ?? null, audio_url: d.audioUrl, duration: d.duration,
  };
}
export function courseDocToRow(id, d) {
  return {
    id, title: d.title, meditation_ids: d.meditationIds ?? [], description: d.description ?? null,
    cover_asset: d.coverAsset ?? null, sort_order: d.order ?? null,
    published_at: d.publishedAt?.toDate ? d.publishedAt.toDate().toISOString() : null,
  };
}
```

**Step 4: Run it green**

```bash
node --test scripts/seed-becomingone-content.test.mjs
```
Expected: PASS (3 tests).

**Step 5: Commit**

```bash
git add scripts/seed-becomingone-content.mjs scripts/seed-becomingone-content.test.mjs
git commit -m "feat(seed): pure Firestore->Supabase content row transforms (tested)"
```

---

### Task 2.2: Wire the export + upsert (network glue, run-once)

**Files:**
- Modify: `scripts/seed-becomingone-content.mjs`

**Step 1: Append the runnable `main()` (guarded so it doesn't run on import, keeping the test pure)**

```js
import { readFileSync } from 'node:fs';

async function main() {
  const admin = (await import('firebase-admin')).default;
  const { createClient } = await import('@supabase/supabase-js');

  // Firebase Admin: GOOGLE_APPLICATION_CREDENTIALS points at a goodparts-prod
  // service-account JSON with Firestore read access.
  admin.initializeApp({ credential: admin.credential.applicationDefault() });
  const fs = admin.firestore();

  // Service-role key required: bypasses RLS to seed content (clients can't INSERT).
  const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);

  const dry = process.argv.includes('--dry-run');
  for (const [coll, fn, table] of [
    ['meditations', medDocToRow, 'meditations'],
    ['chunks', chunkDocToRow, 'chunks'],
    ['courses', courseDocToRow, 'courses'],
  ]) {
    const snap = await fs.collection(coll).get();
    const rows = snap.docs.map((doc) => fn(doc.id, doc.data()));
    console.log(`${coll}: ${rows.length} docs`);
    if (dry) continue;
    // Upsert in id order so chunks' FK to meditations resolves (meditations first).
    const { error } = await supabase.from(table).upsert(rows, { onConflict: 'id' });
    if (error) throw error;
    console.log(`  -> upserted into ${table}`);
  }
  console.log('done');
}

// Only run when invoked directly, never on import (keeps unit tests pure).
if (process.argv[1] && process.argv[1].endsWith('seed-becomingone-content.mjs')) {
  main().catch((e) => { console.error(e); process.exit(1); });
}
```

**Step 2: Add a minimal `package.json` for the script deps (if the repo root lacks one)**

```bash
cd /home/prokizzle/repos/feeling-mindful-supabase
# If no top-level package.json, create one for the seed deps:
npm init -y
npm install firebase-admin @supabase/supabase-js
```

**Step 3: Commit (do NOT run the live seed yet)**

```bash
git add scripts/seed-becomingone-content.mjs package.json package-lock.json
git commit -m "feat(seed): runnable Firestore->Supabase content seed (run-once, guarded)"
```

---

### Task 2.3: Dry-run the seed

**Step 1: Export Firestore counts without writing**

```bash
cd /home/prokizzle/repos/feeling-mindful-supabase
export GOOGLE_APPLICATION_CREDENTIALS=/path/to/goodparts-prod-sa.json
node scripts/seed-becomingone-content.mjs --dry-run
```
Expected: prints `meditations: N docs`, `chunks: M docs`, `courses: K docs`, no writes.

---

### Task 2.4: Live seed + verify

> **SECURITY NOTE:** uses the Supabase **service-role key** (RLS bypass). Keep it out of git/shell history — pass via env from a secret store, not inline. This writes to shared prod content — coordinate with the backend owner (spec §8 ownership question).

**Step 1: Seed**

```bash
export SUPABASE_URL=https://leedktubqleobkmejral.supabase.co
export SUPABASE_SERVICE_ROLE_KEY="$(read-from-secret-store)"   # never echo this
node scripts/seed-becomingone-content.mjs
```
Expected: `-> upserted into meditations/chunks/courses`, `done`.

**Step 2: Verify row counts match the dry-run**

```bash
psql "$SUPABASE_DB_URL" -c "select 'meditations' t, count(*) from public.meditations union all select 'chunks', count(*) from public.chunks union all select 'courses', count(*) from public.courses;"
```
Expected: counts equal the dry-run numbers. Spot-check one id is preserved:
```bash
psql "$SUPABASE_DB_URL" -c "select id,title from public.meditations limit 3;"
```

**Phase 2 done when:** content row counts match Firestore and a few ids verified identical.

---

# Phase 3 — FE Supabase scaffold (repo: `becomingone`)

**PR title:** `feat(supabase): client config + content mappers behind USE_SUPABASE flag`

**Goal:** Add `src/supabase/{config,mappers}.ts` + deps + env wiring + jest coverage exclusion for the glue. **No call-site changes** — pure additive scaffold. Mappers are fully unit-tested; `config.ts` is excluded from coverage (mirrors goodparts).

---

### Task 3.1: Add dependencies

**Files:**
- Modify: `/home/prokizzle/repos/becomingone/package.json`

**Step 1: Install (versions matching goodparts)**

```bash
cd /home/prokizzle/repos/becomingone
git checkout -b feat/supabase-scaffold
npm install @supabase/supabase-js@^2.108.2 react-native-url-polyfill@^3.0.0
```
`@react-native-async-storage/async-storage` is already a dependency — do not re-add.

**Step 2: Verify typecheck still passes**

```bash
npm run typecheck
```
Expected: no errors.

**Step 3: Commit**

```bash
git add package.json package-lock.json
git commit -m "chore(deps): add @supabase/supabase-js + react-native-url-polyfill"
```

---

### Task 3.2: `config.ts` — copy goodparts verbatim

**Files:**
- Create: `/home/prokizzle/repos/becomingone/src/supabase/config.ts`

**Step 1: Copy `/home/prokizzle/repos/goodparts/src/supabase/config.ts` exactly.** It already supports `EXPO_PUBLIC_SUPABASE_KEY` (the publishable name BecomingOne's spec uses) as a fallback for `EXPO_PUBLIC_SUPABASE_ANON_KEY`, the `USE_SUPABASE` flag, the throw-if-missing guard, and the `signInInFlight ??=` de-dupe. No edits needed.

```ts
import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL;
// Accept either name for the anon (publishable) key.
const SUPABASE_ANON_KEY =
  process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || process.env.EXPO_PUBLIC_SUPABASE_KEY;

/** Flag-gated cutover: the app stays on Firebase until this is "true". */
export const USE_SUPABASE = process.env.EXPO_PUBLIC_USE_SUPABASE === 'true';

if (USE_SUPABASE && (!SUPABASE_URL || !SUPABASE_ANON_KEY)) {
  throw new Error(
    'EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY (or EXPO_PUBLIC_SUPABASE_KEY) are required when EXPO_PUBLIC_USE_SUPABASE=true',
  );
}

export const supabase = createClient(SUPABASE_URL ?? '', SUPABASE_ANON_KEY ?? '', {
  auth: {
    storage: AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});

let signInInFlight: Promise<string> | null = null;

/** Reuse the persisted anonymous session, or create one. Returns the user id. */
export async function ensureSupabaseAuth(): Promise<string> {
  if (!USE_SUPABASE) {
    throw new Error('ensureSupabaseAuth called while EXPO_PUBLIC_USE_SUPABASE is not enabled');
  }
  const {
    data: { session },
    error: sessionError,
  } = await supabase.auth.getSession();
  if (sessionError) throw sessionError;
  if (session?.user) return session.user.id;

  signInInFlight ??= (async () => {
    try {
      const { data, error } = await supabase.auth.signInAnonymously();
      if (error || !data.user) throw error ?? new Error('Supabase anonymous sign-in failed');
      return data.user.id;
    } finally {
      signInInFlight = null;
    }
  })();
  return signInInFlight;
}
```

**Step 2: Exclude it from coverage (mirrors goodparts `!src/supabase/config.ts`)** — see Task 3.4. Commit after the mappers so the gate stays green.

```bash
git add src/supabase/config.ts
git commit -m "feat(supabase): client config + ensureSupabaseAuth (verbatim from goodparts)"
```

---

### Task 3.3: `mappers.ts` — content row → model (TDD, full coverage)

These are the pure, fully-tested heart of the layer. They must keep the **existing** `Meditation` / `Chunk` / `Course` interface shapes (`src/firebase/firestore.ts`) so downstream call sites are untouched.

**Files:**
- Create: `/home/prokizzle/repos/becomingone/src/supabase/mappers.test.ts`
- Create: `/home/prokizzle/repos/becomingone/src/supabase/mappers.ts`

**Step 1: Write the failing test**

```ts
import {
  rowToMeditation, rowToChunk, rowToCourse,
  type MeditationRow, type ChunkRow, type CourseRow,
} from './mappers';

describe('rowToMeditation', () => {
  const base: MeditationRow = {
    id: 'm1', title: 'Calm', theme: 'rest', has_chunks: true, duration: 600,
    audio_url: 'a.mp3', cover_asset: 'c.png', mantra: 'be', author: 'BO',
    ambient_url: 'r.mp3', ambient_label: 'Rain',
  };
  it('maps snake_case to the Meditation model', () => {
    expect(rowToMeditation(base)).toEqual({
      id: 'm1', title: 'Calm', theme: 'rest', hasChunks: true, duration: 600,
      audioUrl: 'a.mp3', coverAsset: 'c.png', mantra: 'be', author: 'BO',
      ambientUrl: 'r.mp3', ambientLabel: 'Rain',
    });
  });
  it('defaults nullable content fields and theme/duration', () => {
    const m = rowToMeditation({
      ...base, theme: null, duration: null, audio_url: null, cover_asset: null,
      mantra: null, author: null, ambient_url: null, ambient_label: null, has_chunks: false,
    });
    expect(m.theme).toBe('');
    expect(m.duration).toBe(0);
    expect(m.hasChunks).toBe(false);
    expect(m.audioUrl).toBeUndefined();
    expect(m.ambientLabel).toBeUndefined();
  });
});

describe('rowToChunk', () => {
  it('maps order_index -> order and keeps function/duration', () => {
    const r: ChunkRow = { id: 'c1', meditation_id: 'm1', order_index: 2, function: 'body', text: 't', audio_url: 'a.mp3', duration: 30 };
    expect(rowToChunk(r)).toEqual({ id: 'c1', meditationId: 'm1', order: 2, function: 'body', text: 't', audioUrl: 'a.mp3', duration: 30 });
  });
  it('keeps a null meditation_id (standalone rescue) and defaults text', () => {
    const r: ChunkRow = { id: 'c2', meditation_id: null, order_index: 0, function: 'rescue', text: null, audio_url: 'a.mp3', duration: 30 };
    const c = rowToChunk(r);
    expect(c.meditationId).toBeNull();
    expect(c.text).toBe('');
  });
});

describe('rowToCourse', () => {
  const base: CourseRow = {
    id: 'co1', title: 'Course', meditation_ids: ['m1', 'm2'], description: 'd',
    cover_asset: 'c.png', sort_order: 1, published_at: '2026-01-01T00:00:00.000Z',
  };
  it('maps sort_order -> order and published_at -> a .toDate()-capable value', () => {
    const c = rowToCourse(base);
    expect(c.meditationIds).toEqual(['m1', 'm2']);
    expect(c.order).toBe(1);
    expect(c.publishedAt?.toDate()).toEqual(new Date('2026-01-01T00:00:00.000Z'));
  });
  it('defaults nullable fields and omits publishedAt when null', () => {
    const c = rowToCourse({ ...base, description: null, cover_asset: null, sort_order: null, published_at: null });
    expect(c.description).toBeUndefined();
    expect(c.order).toBeUndefined();
    expect(c.publishedAt).toBeUndefined();
  });
});
```

**Step 2: Run it red**

```bash
npm test -- src/supabase/mappers.test.ts
```
Expected: FAIL — module not found.

> **DECISION 1 — `publishedAt` / reflection `createdAt` shape.** The UI reads timestamps via a Firestore-Timestamp interface: `app/(tabs)/you.tsx:9` does `record.createdAt?.toDate?.() ?? new Date()`, and `Course.publishedAt` is typed `FirebaseFirestoreTypes.Timestamp`. To keep call sites untouched (spec §6.2), the Supabase mappers emit a **Timestamp-like shim** `{ toDate: () => Date }` rather than a bare `Date` (a bare `Date` would hit the `?? new Date()` fallback in `you.tsx` and silently show "now"). **Recommended default: the shim.** Alternative: change the two consumers to accept `Date`/ISO — cleaner long-term but widens this PR's blast radius. Use the shim now; clean up consumers in the Phase 8 Firebase-deletion pass.

**Step 3: Implement the mappers**

```ts
// Pure mappers: Supabase (snake_case) content rows → the app's existing models.
// Kept network-free so they're unit-tested to full coverage. Shapes match
// src/firebase/firestore.ts exactly so downstream call sites are untouched.
import type { Meditation, Chunk, Course, ChunkFunction } from '../firebase/firestore';

export interface MeditationRow {
  id: string;
  title: string;
  theme: string | null;
  has_chunks: boolean;
  duration: number | null;
  audio_url: string | null;
  cover_asset: string | null;
  mantra: string | null;
  author: string | null;
  ambient_url: string | null;
  ambient_label: string | null;
}

export interface ChunkRow {
  id: string;
  meditation_id: string | null;
  order_index: number;
  function: string;
  text: string | null;
  audio_url: string;
  duration: number;
}

export interface CourseRow {
  id: string;
  title: string;
  meditation_ids: string[];
  description: string | null;
  cover_asset: string | null;
  sort_order: number | null;
  published_at: string | null;
}

/** Firestore-Timestamp-compatible shim so UI sites using `.toDate()` are untouched. */
interface TimestampLike { toDate(): Date; }
function timestampLike(iso: string | null): TimestampLike | undefined {
  return iso ? { toDate: () => new Date(iso) } : undefined;
}

export function rowToMeditation(r: MeditationRow): Meditation {
  return {
    id: r.id,
    title: r.title,
    theme: r.theme ?? '',
    hasChunks: r.has_chunks,
    duration: r.duration ?? 0,
    audioUrl: r.audio_url ?? undefined,
    coverAsset: r.cover_asset ?? undefined,
    mantra: r.mantra ?? undefined,
    author: r.author ?? undefined,
    ambientUrl: r.ambient_url ?? undefined,
    ambientLabel: r.ambient_label ?? undefined,
  };
}

export function rowToChunk(r: ChunkRow): Chunk {
  return {
    id: r.id,
    meditationId: r.meditation_id,
    order: r.order_index,
    function: r.function as ChunkFunction,
    text: r.text ?? '',
    audioUrl: r.audio_url,
    duration: r.duration,
  };
}

export function rowToCourse(r: CourseRow): Course {
  return {
    id: r.id,
    title: r.title,
    meditationIds: r.meditation_ids,
    description: r.description ?? undefined,
    coverAsset: r.cover_asset ?? undefined,
    order: r.sort_order ?? undefined,
    // Timestamp-like shim (see DECISION 1) — keeps `Course.publishedAt` shape.
    publishedAt: timestampLike(r.published_at) as Course['publishedAt'],
  };
}
```

**Step 4: Run it green**

```bash
npm test -- src/supabase/mappers.test.ts
```
Expected: PASS (all describe blocks).

**Step 5: Commit**

```bash
git add src/supabase/mappers.ts src/supabase/mappers.test.ts
git commit -m "feat(supabase): content row->model mappers (fully tested)"
```

---

### Task 3.4: Exclude network glue from coverage

**Files:**
- Modify: `/home/prokizzle/repos/becomingone/jest.config.js`

**Step 1: Add negations to `collectCoverageFrom` (mirrors goodparts excluding `config.ts`/`journal.ts`). Pre-add `content.ts`/`reflections.ts` now so Phases 4–5 don't trip the gate.**

```js
  collectCoverageFrom: [
    'src/**/*.{ts,tsx}',
    '!src/**/*.test.*',
    // Supabase network glue is integration-shaped (native client construction +
    // module-load env throw), not pure units — tested via the typed mappers and
    // manual smoke. Mirrors goodparts excluding src/supabase/config.ts.
    '!src/supabase/config.ts',
    '!src/supabase/content.ts',
    '!src/supabase/reflections.ts',
    '!src/supabase/auth.ts',
  ],
```

**Step 2: Run the full coverage gate**

```bash
npm run test:coverage
```
Expected: PASS, thresholds (statements 14 / branches 12 / functions 11 / lines 13) still met.

**Step 3: Commit**

```bash
git add jest.config.js
git commit -m "test(config): exclude supabase network glue from coverage"
```

---

### Task 3.5: Env wiring + `.env.example`

**Files:**
- Create: `/home/prokizzle/repos/becomingone/.env.example`
- Modify: `/home/prokizzle/repos/becomingone/eas.json`

**Step 1: Document the env vars**

```bash
# .env.example — Expo inlines EXPO_PUBLIC_* at build time.
# Copy to .env for local dev; never commit real keys.
EXPO_PUBLIC_SUPABASE_URL=https://leedktubqleobkmejral.supabase.co
EXPO_PUBLIC_SUPABASE_KEY=        # publishable (anon) key from the goodparts project
EXPO_PUBLIC_USE_SUPABASE=false   # stays false until Phase 8 cutover
```

**Step 2: Add the vars to EAS build profiles, default `USE_SUPABASE=false`.** In `eas.json`, add an `env` block to `development` and `preview` (production gets it at cutover, Phase 8):

```json
    "development": {
      "developmentClient": true,
      "distribution": "internal",
      "android": { "buildType": "apk" },
      "ios": { "resourceClass": "m-medium" },
      "channel": "development",
      "env": {
        "EXPO_PUBLIC_SUPABASE_URL": "https://leedktubqleobkmejral.supabase.co",
        "EXPO_PUBLIC_SUPABASE_KEY": "REPLACE_WITH_PUBLISHABLE_KEY",
        "EXPO_PUBLIC_USE_SUPABASE": "false"
      }
    },
```
(Repeat the `env` block in `preview`. The publishable/anon key is safe to ship in the client bundle — it is not a secret; RLS is the security boundary.)

**Step 3: Ensure `.env` is gitignored**

```bash
grep -q '^\.env$' .gitignore || printf '\n.env\n' >> .gitignore
```

**Step 4: Typecheck + commit**

```bash
npm run typecheck
git add .env.example eas.json .gitignore
git commit -m "chore(env): wire EXPO_PUBLIC_SUPABASE_* (USE_SUPABASE defaults false)"
```

**Step 5: Push + PR**

```bash
git push -u origin feat/supabase-scaffold
gh pr create --fill --title "feat(supabase): client config + content mappers behind USE_SUPABASE flag"
```

**Phase 3 done when:** PR merged, `npm run typecheck && npm run test:coverage` green, no behavior change (flag off).

---

# Phase 4 — Content reads behind the flag (repo: `becomingone`)

**PR title:** `feat(supabase): flag-branch content reads to Supabase`

**Goal:** Add `src/supabase/content.ts` and branch the four content hooks on `USE_SUPABASE`. Firebase stays the path when the flag is off. Audio-URL resolution: Supabase rows store absolute/stored URLs, so the Supabase path skips `getDownloadURL`.

> **DECISION (storage) — spec §8 "Storage".** Two options: (a) keep audio on Firebase/GCS and store the **already-resolved absolute download URL** in `meditations.audio_url`/`chunks.audio_url` (seeded in Phase 2), or (b) move audio to Supabase Storage. **Recommended default: (a)** — the seed already carries URLs and avoids re-uploading large audio. The Supabase content path therefore treats `audio_url` as a ready-to-play URL and does **not** call `getDownloadURL`. If a row ever holds a bare Storage path instead of a URL, that is a Phase 2 seed bug, not a runtime branch.

---

### Task 4.1: `content.ts` — typed network reads

**Files:**
- Create: `/home/prokizzle/repos/becomingone/src/supabase/content.ts`

**Step 1: Implement the reads (network glue — excluded from coverage in Task 3.4). Mirrors goodparts `journal.ts` load functions.**

```ts
import { supabase, ensureSupabaseAuth } from './config';
import {
  rowToMeditation, rowToChunk, rowToCourse,
  type MeditationRow, type ChunkRow, type CourseRow,
} from './mappers';
import type { Meditation, Chunk, Course } from '../firebase/firestore';

const MED_COLS = 'id,title,theme,has_chunks,duration,audio_url,cover_asset,mantra,author,ambient_url,ambient_label';
const CHUNK_COLS = 'id,meditation_id,order_index,function,text,audio_url,duration';
const COURSE_COLS = 'id,title,meditation_ids,description,cover_asset,sort_order,published_at';

export async function listMeditations(): Promise<Meditation[]> {
  await ensureSupabaseAuth();
  const { data, error } = await supabase.from('meditations').select(MED_COLS);
  if (error) throw error;
  return (data as MeditationRow[]).map(rowToMeditation);
}

export async function getMeditation(id: string): Promise<Meditation | null> {
  await ensureSupabaseAuth();
  const { data, error } = await supabase.from('meditations').select(MED_COLS).eq('id', id).maybeSingle();
  if (error) throw error;
  return data ? rowToMeditation(data as MeditationRow) : null;
}

export async function getChunksForMeditation(meditationId: string): Promise<Chunk[]> {
  await ensureSupabaseAuth();
  const { data, error } = await supabase
    .from('chunks').select(CHUNK_COLS)
    .eq('meditation_id', meditationId)
    .order('order_index', { ascending: true });
  if (error) throw error;
  return (data as ChunkRow[]).map(rowToChunk);
}

export async function listCourses(): Promise<Course[]> {
  await ensureSupabaseAuth();
  const { data, error } = await supabase.from('courses').select(COURSE_COLS);
  if (error) throw error;
  return (data as CourseRow[]).map(rowToCourse);
}

export async function getCourse(id: string): Promise<Course | null> {
  await ensureSupabaseAuth();
  const { data, error } = await supabase.from('courses').select(COURSE_COLS).eq('id', id).maybeSingle();
  if (error) throw error;
  return data ? rowToCourse(data as CourseRow) : null;
}
```

**Step 2: Typecheck + commit**

```bash
cd /home/prokizzle/repos/becomingone
git checkout -b feat/supabase-content-reads
npm run typecheck
git add src/supabase/content.ts
git commit -m "feat(supabase): content read functions (getMeditation/chunks/course/lists)"
```

---

### Task 4.2: Flag-branch `useMeditations`

**Files:**
- Modify: `/home/prokizzle/repos/becomingone/src/firebase/useMeditations.ts`

**Step 1: Branch on `USE_SUPABASE` at the top of the effect.** Add imports and an early Supabase path; the existing Firebase body is the `else`.

```ts
import { USE_SUPABASE } from '../supabase/config';
import { listMeditations } from '../supabase/content';
```
Inside the async IIFE, before the Firebase block:
```ts
        if (USE_SUPABASE) {
          const meditations = await listMeditations();
          if (cancelled) return;
          setResult(ready(meditations));
          return;
        }
```

**Step 2: Typecheck**

```bash
npm run typecheck
```
Expected: clean.

**Step 3: Run existing Firebase hook tests (flag off → unchanged behavior)**

```bash
npm test -- src/firebase/hooks.test.ts
```
Expected: PASS (no regression).

**Step 4: Commit**

```bash
git add src/firebase/useMeditations.ts
git commit -m "feat(supabase): flag-branch useMeditations to Supabase"
```

---

### Task 4.3: Flag-branch `useCourses`

**Files:**
- Modify: `/home/prokizzle/repos/becomingone/src/firebase/useCourses.ts`

**Step 1:** Same pattern — import `USE_SUPABASE` + `listCourses`, add the early Supabase branch returning `ready(await listCourses())` (Supabase already returns validated `Course[]`, so skip `courseFromDoc`).

**Step 2:** `npm run typecheck` → clean.

**Step 3: Commit**

```bash
git add src/firebase/useCourses.ts
git commit -m "feat(supabase): flag-branch useCourses to Supabase"
```

---

### Task 4.4: Flag-branch `useMeditationDetail`

**Files:**
- Modify: `/home/prokizzle/repos/becomingone/src/firebase/useMeditationDetail.ts`

**Step 1:** Import the Supabase `getMeditation`/`getChunksForMeditation` **aliased** (they share names with the Firebase ones):
```ts
import { USE_SUPABASE } from '../supabase/config';
import { getMeditation as sbGetMeditation, getChunksForMeditation as sbGetChunks } from '../supabase/content';
```
Add an early branch that does the same `Promise.all` against the `sb*` functions and the same not-found handling.

**Step 2:** `npm run typecheck` → clean.

**Step 3: Commit**

```bash
git add src/firebase/useMeditationDetail.ts
git commit -m "feat(supabase): flag-branch useMeditationDetail to Supabase"
```

---

### Task 4.5: Flag-branch `useCourseDetail`

**Files:**
- Modify: `/home/prokizzle/repos/becomingone/src/firebase/useCourseDetail.ts`

**Step 1:** Import `USE_SUPABASE`, `sbGetCourse`, and `listMeditations`. In the Supabase branch: fetch the course, then resolve its `meditationIds` by filtering a one-shot `listMeditations()` into a `Map` (avoids N round-trips and mirrors the existing ordered-by-`meditationIds`, missing-omitted behavior).

```ts
        if (USE_SUPABASE) {
          const course = await sbGetCourse(courseId);
          if (cancelled) return;
          if (!course) { setResult(failed(new Error(`Course not found: ${courseId}`))); return; }
          const all = await listMeditations();
          if (cancelled) return;
          const byId = new Map(all.map((m) => [m.id, m]));
          const meditations = course.meditationIds
            .map((id) => byId.get(id))
            .filter((m): m is Meditation => m != null);
          setResult(ready({ course, meditations }));
          return;
        }
```

**Step 2:** `npm run typecheck` → clean.

**Step 3: Commit**

```bash
git add src/firebase/useCourseDetail.ts
git commit -m "feat(supabase): flag-branch useCourseDetail to Supabase"
```

---

### Task 4.6: Manual smoke + PR

**Step 1: Run the app with the flag ON against a dev build to verify content loads from Supabase.**

```bash
EXPO_PUBLIC_USE_SUPABASE=true EXPO_PUBLIC_SUPABASE_URL=https://leedktubqleobkmejral.supabase.co EXPO_PUBLIC_SUPABASE_KEY=<publishable> npx expo start
```
Expected: Library shows meditations/courses; opening a meditation loads chunks; audio plays from the stored URL. Then verify the flag OFF still uses Firebase.

**Step 2: Full gate + PR**

```bash
npm run typecheck && npm run test:coverage
git push -u origin feat/supabase-content-reads
gh pr create --fill --title "feat(supabase): flag-branch content reads to Supabase"
```

**Phase 4 done when:** with the flag on, all content surfaces render from Supabase; with it off, Firebase unchanged; gate green.

---

# Phase 5 — Writes + Realtime behind the flag (repo: `becomingone`)

**PR title:** `feat(supabase): reflections write, session recording, realtime feeds`

**Goal:** `src/supabase/reflections.ts` with `saveReflection`, `recordSession`, and two Realtime subscriptions; flag-branch `usePlayedLessonIds` / `useRecentReflections`; wire `recordSession` into the finish listener so `meditation_sessions` (the cross-modal signal) starts accumulating.

---

### Task 5.1: Generate a stable `client_session_id` per session (idempotency)

> **DECISION 2 — where the idempotency key lives.** `meditation_sessions` dedupes on `(user_id, client_session_id)`. `addFinishedListener` can fire more than once across remounts (spec §8 "Idempotent finish"), and `nowPlaying` is the only session-scoped state that **persists** (AsyncStorage, via the playback store). So generate the id **once when the session is loaded** and stash it on the persisted `nowPlaying` snapshot — every finish-callback fire then reuses the same id and the DB upsert collapses duplicates. **Recommended default: add `clientSessionId` to `NowPlayingSnapshot`.** Alternative (rejected): generate in the finish callback → a fresh UUID per fire → duplicate rows, defeating the unique key.

**Files:**
- Modify: `/home/prokizzle/repos/becomingone/src/playback/store.ts` (add field to `NowPlayingSnapshot`)
- Modify: `/home/prokizzle/repos/becomingone/src/playback/manager.ts` (set it at `loadSession`)

**Step 1: Add the field to the snapshot type** (`store.ts`, the `NowPlayingSnapshot` interface):
```ts
  totalSeconds: number;
  /** Client-generated, stable for the lifetime of one session. Idempotency key
   *  for meditation_sessions so a re-fired finish callback can't double-count. */
  clientSessionId: string;
```

**Step 2: Populate it where the snapshot is built in `manager.ts`.** Find where `args.snapshot` / `nowPlaying` is assembled at session load (around `manager.ts:142`/`:165`) and include `clientSessionId: Crypto.randomUUID()` using `expo-crypto` (already a dep):
```ts
import * as Crypto from 'expo-crypto';
// ...when constructing the snapshot:
clientSessionId: Crypto.randomUUID(),
```

**Step 3: Update the store unit tests for the new required field.** Run them and fix any snapshot fixtures:
```bash
npm test -- src/playback/store.test.ts
```
Expected: update fixtures to include `clientSessionId: 'test-session'`, then PASS.

**Step 4: Typecheck + commit**

```bash
cd /home/prokizzle/repos/becomingone
git checkout -b feat/supabase-writes-realtime
npm run typecheck
git add src/playback/store.ts src/playback/manager.ts src/playback/store.test.ts
git commit -m "feat(playback): stable clientSessionId on nowPlaying for session idempotency"
```

---

### Task 5.2: `reflections.ts` — write + record + subscribe

**Files:**
- Create: `/home/prokizzle/repos/becomingone/src/supabase/reflections.ts`

> **DECISION 3 — `duration_seconds` semantics.** The cross-modal "meditation minutes" sums this column. The session length the engine exposes at finish is `nowPlaying.totalSeconds` (the user's chosen target length). The finish listener fires only on **natural completion**, so target ≈ actual for these rows. **Recommended default: record `nowPlaying.totalSeconds` with `completed = true`.** Partial sessions are out of scope for this PR; if we later want them counted, add an explicit `completed = false` write from the stop path (spec §8) — not now.

**Step 1: Implement (network glue — excluded from coverage). Models the goodparts subscribe/seed pattern.**

```ts
import { supabase, ensureSupabaseAuth } from './config';
import type { ReflectionRecord } from '../firebase/reflections';

interface SaveReflectionInput { lessonId: string; body: string; moods: readonly string[]; }
interface RecordSessionInput { lessonId: string; durationSeconds: number; clientSessionId: string; completed?: boolean; }

/** Insert a reflection. user_id is defaulted server-side to auth.uid(). */
export async function saveReflection(input: SaveReflectionInput): Promise<string> {
  await ensureSupabaseAuth();
  const { data, error } = await supabase
    .from('reflections')
    .insert({ lesson_id: input.lessonId, body: input.body, moods: [...input.moods] })
    .select('id')
    .single();
  if (error) throw error;
  return data.id as string;
}

/** Idempotent session record — re-fired finish callbacks collapse on the unique key. */
export async function recordSession(input: RecordSessionInput): Promise<void> {
  await ensureSupabaseAuth();
  const { error } = await supabase
    .from('meditation_sessions')
    .upsert(
      {
        lesson_id: input.lessonId,
        duration_seconds: input.durationSeconds,
        completed: input.completed ?? true,
        client_session_id: input.clientSessionId,
      },
      { onConflict: 'user_id,client_session_id', ignoreDuplicates: true },
    );
  if (error) throw error;
}

// Row shape for the reflections table (snake_case).
interface ReflectionRow { id: string; lesson_id: string; body: string; moods: string[]; created_at: string | null; }

function rowToReflectionRecord(r: ReflectionRow): ReflectionRecord {
  return {
    id: r.id,
    lessonId: r.lesson_id,
    body: r.body,
    moods: r.moods,
    // Timestamp-like shim (DECISION 1) — keeps the you.tsx `.toDate()` call working.
    createdAt: { toDate: () => new Date(r.created_at ?? 0) } as ReflectionRecord['createdAt'],
  };
}

/**
 * Live set of lessonIds the user has reflected on. Seeds with a one-shot select
 * (Firestore onSnapshot delivers the full set on subscribe; postgres_changes
 * delivers deltas — so we must seed first, spec §8).
 */
export async function subscribePlayedLessons(
  onChange: (lessonIds: ReadonlySet<string>) => void,
): Promise<() => void> {
  await ensureSupabaseAuth();
  const played = new Set<string>();
  const { data, error } = await supabase.from('reflections').select('lesson_id');
  if (error) throw error;
  for (const row of data as { lesson_id: string }[]) played.add(row.lesson_id);
  onChange(new Set(played));

  const channel = supabase
    .channel('reflections:played')
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'reflections' }, (payload) => {
      const lessonId = (payload.new as { lesson_id?: string }).lesson_id;
      if (lessonId) { played.add(lessonId); onChange(new Set(played)); }
    })
    .subscribe();
  return () => { void supabase.removeChannel(channel); };
}

/** Live newest-first reflection feed. Seeds with a one-shot select, then prepends INSERTs. */
export async function subscribeRecentReflections(
  limit: number,
  onChange: (records: readonly ReflectionRecord[]) => void,
): Promise<() => void> {
  await ensureSupabaseAuth();
  let records: ReflectionRecord[] = [];
  const { data, error } = await supabase
    .from('reflections').select('id,lesson_id,body,moods,created_at')
    .order('created_at', { ascending: false }).limit(limit);
  if (error) throw error;
  records = (data as ReflectionRow[]).map(rowToReflectionRecord);
  onChange(records);

  const channel = supabase
    .channel('reflections:recent')
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'reflections' }, (payload) => {
      records = [rowToReflectionRecord(payload.new as ReflectionRow), ...records].slice(0, limit);
      onChange(records);
    })
    .subscribe();
  return () => { void supabase.removeChannel(channel); };
}
```

**Step 2: Typecheck + commit**

```bash
npm run typecheck
git add src/supabase/reflections.ts
git commit -m "feat(supabase): saveReflection, recordSession, realtime subscriptions"
```

---

### Task 5.3: Flag-branch `saveReflection` at the call site

**Files:**
- Modify: `/home/prokizzle/repos/becomingone/src/firebase/reflections.ts`

**Step 1:** At the top of the existing `saveReflection`, branch:
```ts
import { USE_SUPABASE } from '../supabase/config';
import { saveReflection as sbSaveReflection } from '../supabase/reflections';
// ...
export async function saveReflection(input: SaveReflectionInput): Promise<string> {
  if (USE_SUPABASE) return sbSaveReflection(input);
  // ...existing Firebase body unchanged...
}
```

**Step 2:** `npm run typecheck` → clean. Commit.

```bash
git add src/firebase/reflections.ts
git commit -m "feat(supabase): flag-branch saveReflection"
```

---

### Task 5.4: Flag-branch `usePlayedLessonIds`

**Files:**
- Modify: `/home/prokizzle/repos/becomingone/src/firebase/usePlayedLessonIds.ts`

**Step 1:** Add an early Supabase branch in the effect that uses `subscribePlayedLessons`. The function returns a Promise of an unsubscribe; manage the same `cancelled` + late-unsubscribe pattern the Firebase path uses:
```ts
import { USE_SUPABASE } from '../supabase/config';
import { subscribePlayedLessons } from '../supabase/reflections';
// inside the IIFE:
        if (USE_SUPABASE) {
          const unsub = await subscribePlayedLessons((played) => {
            if (!cancelled) setResult(ready(played));
          });
          if (cancelled) { unsub(); return; }
          unsubscribe = unsub;
          return;
        }
```

**Step 2:** `npm run typecheck` → clean. Run `npm test -- src/firebase/hooks.test.ts` (flag off → unchanged). Commit.

```bash
git add src/firebase/usePlayedLessonIds.ts
git commit -m "feat(supabase): flag-branch usePlayedLessonIds to Realtime"
```

---

### Task 5.5: Flag-branch `useRecentReflections`

**Files:**
- Modify: `/home/prokizzle/repos/becomingone/src/firebase/useRecentReflections.ts`

**Step 1:** Same pattern with `subscribeRecentReflections(limit, ...)`. Keep `limit` in the dependency array as today.

**Step 2:** `npm run typecheck` → clean. Commit.

```bash
git add src/firebase/useRecentReflections.ts
git commit -m "feat(supabase): flag-branch useRecentReflections to Realtime"
```

---

### Task 5.6: Wire `recordSession` into the finish listener

**Files:**
- Modify: `/home/prokizzle/repos/becomingone/app/_layout.tsx` (the `addFinishedListener` effect, lines ~104–114)

**Step 1:** In the finish callback, after the navigation claim, fire-and-forget a session record using the persisted snapshot for duration + idempotency key. Read the snapshot from the store so it reflects the just-finished session:

```ts
import { USE_SUPABASE } from '../src/supabase/config';
import { recordSession } from '../src/supabase/reflections';
import { usePlaybackStore } from '../src/playback/store';
// ...inside the finished listener callback:
      if (USE_SUPABASE && lessonId) {
        const snap = usePlaybackStore.getState().nowPlaying;
        if (snap && snap.lessonId === lessonId) {
          // Fire-and-forget; idempotent on (user_id, client_session_id) so a
          // re-fired finish callback can't double-count minutes.
          void recordSession({
            lessonId,
            durationSeconds: snap.totalSeconds,
            clientSessionId: snap.clientSessionId,
          }).catch(() => {});
        }
      }
```
Place this so it runs whether or not the reflection navigation claim succeeds (the session record is independent of the reflection UI).

**Step 2:** `npm run typecheck` → clean.

**Step 3: Manual smoke — flag on, finish a session, confirm a row lands and is not duplicated.**

```bash
# After completing a session in a flag-on dev build:
psql "$SUPABASE_DB_URL" -c "select lesson_id,duration_seconds,client_session_id,completed from public.meditation_sessions order by created_at desc limit 5;"
```
Expected: exactly one row per finished session; re-triggering finish does not add a second row with the same `client_session_id`.

**Step 4: Commit**

```bash
git add app/_layout.tsx
git commit -m "feat(supabase): record meditation_sessions on natural finish (idempotent)"
```

---

### Task 5.7: Full gate + PR

```bash
npm run typecheck && npm run test:coverage
git push -u origin feat/supabase-writes-realtime
gh pr create --fill --title "feat(supabase): reflections write, session recording, realtime feeds"
```

**Phase 5 done when:** flag on → reflections write + journal feed + played-set update live via Realtime; finished sessions create exactly one `meditation_sessions` row each; flag off → Firebase unchanged; gate green.

---

# Phase 6 — Native anonymous auth + linkIdentity behind the flag (repo: `becomingone`)

**PR title:** `feat(supabase): anonymous auth + Apple/Google linkIdentity behind flag`

**Goal:** Branch `ensureAnonymousAuth` / `useAuthUser` / `signInWithApple` / `signInWithGoogle` to Supabase when `USE_SUPABASE`. This is what makes the cross-app join real — one `auth.users.id` across apps once linked.

> **NOTE (spec §8 "OAuth linking divergence"):** Supabase `linkIdentity` error semantics differ from Firebase's `auth/credential-already-in-use`. The fallback branch must be re-tested against Supabase's "identity already linked" error. Treat the exact error code/message as something to confirm empirically during Task 6.3 (log the real error first, then branch on it) rather than guessing.

---

### Task 6.1: `src/supabase/auth.ts` — anonymous + native sign-in

**Files:**
- Create: `/home/prokizzle/repos/becomingone/src/supabase/auth.ts`

**Step 1:** Implement (network glue — already excluded from coverage in Task 3.4). Re-export `ensureSupabaseAuth` for the anonymous path and add Apple/Google using `supabase.auth.signInWithIdToken` + `linkIdentity`. Keep the lazy native-module imports the Firebase file uses (so Jest doesn't load native modules):

```ts
import { supabase, ensureSupabaseAuth } from './config';

export { ensureSupabaseAuth };

/** Apple sign-in → Supabase, linking to the current anonymous user when possible. */
export async function signInWithAppleSupabase(): Promise<void> {
  const AppleAuthentication = await import('expo-apple-authentication');
  const Crypto = await import('expo-crypto');
  const rawNonceBytes = await Crypto.getRandomBytesAsync(32);
  const rawNonce = Array.from(rawNonceBytes).map((b) => b.toString(16).padStart(2, '0')).join('');
  const hashedNonce = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, rawNonce);
  const appleResult = await AppleAuthentication.signInAsync({
    requestedScopes: [
      AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
      AppleAuthentication.AppleAuthenticationScope.EMAIL,
    ],
    nonce: hashedNonce,
  });
  const idToken = appleResult.identityToken;
  if (!idToken) throw new Error('Apple sign-in returned no identity token');
  await linkOrSignInIdToken('apple', idToken, rawNonce);
}

/** Google sign-in → Supabase, linking to the current anonymous user when possible. */
export async function signInWithGoogleSupabase(): Promise<void> {
  const { GoogleSignin } = await import('@react-native-google-signin/google-signin');
  const Constants = (await import('expo-constants')).default;
  const webClientId = (Constants.expoConfig?.extra as { googleWebClientId?: string } | undefined)?.googleWebClientId;
  if (!webClientId) throw new Error('Google sign-in is not configured: set expo.extra.googleWebClientId');
  GoogleSignin.configure({ webClientId });
  await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
  const response = await GoogleSignin.signIn();
  if ((response as { type?: string }).type === 'cancelled') {
    throw Object.assign(new Error('Google sign-in cancelled'), { code: 'SIGN_IN_CANCELLED' });
  }
  const idToken =
    (response as { data?: { idToken?: string | null } }).data?.idToken ??
    (response as { idToken?: string | null }).idToken;
  if (!idToken) throw new Error('Google sign-in returned no idToken');
  await linkOrSignInIdToken('google', idToken);
}

async function linkOrSignInIdToken(provider: 'apple' | 'google', token: string, nonce?: string): Promise<void> {
  // Ensure the anonymous session exists first, so linkIdentity upgrades it
  // in place (preserving reflections/sessions) instead of orphaning the data.
  await ensureSupabaseAuth();
  const { error: linkError } = await supabase.auth.linkIdentity({
    provider,
    options: { /* token-based link path */ },
  } as Parameters<typeof supabase.auth.linkIdentity>[0]);
  // DECISION/TODO (Task 6.3): confirm the real "identity already linked" error
  // shape, then fall back to a fresh sign-in with the same id token:
  if (linkError) {
    const { error: signInError } = await supabase.auth.signInWithIdToken({ provider, token, nonce });
    if (signInError) throw signInError;
  }
}
```

> Implementation note: `supabase.auth.linkIdentity` in supabase-js v2 is primarily OAuth-redirect-based. If the installed version does not support id-token linking directly, the working pattern is: (1) `signInAnonymously` already done; (2) `signInWithIdToken({ provider, token, nonce })` to authenticate the identity; Supabase automatically links an id-token sign-in to the current anonymous user when the email is new, and returns an "identity already exists" error when it is not — in which case the same call has effectively signed the user into the existing account. Verify the exact behavior in Task 6.3 against the linked project and keep whichever branch the SDK actually requires. Do not ship a guessed branch.

**Step 2:** Typecheck + commit.

```bash
cd /home/prokizzle/repos/becomingone
git checkout -b feat/supabase-auth
npm run typecheck
git add src/supabase/auth.ts
git commit -m "feat(supabase): anonymous + Apple/Google id-token auth scaffold"
```

---

### Task 6.2: Flag-branch the auth entry points

**Files:**
- Modify: `/home/prokizzle/repos/becomingone/src/firebase/auth.ts`
- Modify: `/home/prokizzle/repos/becomingone/app/_layout.tsx` (root bootstrap call)

**Step 1:** In `src/firebase/auth.ts`, branch the four exported entry points on `USE_SUPABASE`:
- `ensureAnonymousAuth()` → when on, call `ensureSupabaseAuth()` and return a `{ uid }`-compatible shape (callers use `user.uid` — return `{ uid }` from the Supabase id so call sites are untouched), else the Firebase path.
- `useAuthUser()` → when on, subscribe via `supabase.auth.onAuthStateChange` and expose a minimal `{ uid }`/null.
- `signInWithApple` / `signInWithGoogle` → delegate to the Phase 6.1 Supabase functions when on.

> Keep the return contract callers depend on. Audit usages first:
```bash
grep -rn "ensureAnonymousAuth\|useAuthUser\|\.uid\b\|signInWithApple\|signInWithGoogle" src app | grep -v '/supabase/'
```
Make the Supabase branch return the same shape every listed call site reads (chiefly `.uid`).

**Step 2:** `npm run typecheck` → clean. Run the existing auth-related tests:
```bash
npm test
```
Expected: PASS (flag off → Firebase path unchanged).

**Step 3: Commit**

```bash
git add src/firebase/auth.ts app/_layout.tsx
git commit -m "feat(supabase): flag-branch ensureAnonymousAuth/useAuthUser/native sign-in"
```

---

### Task 6.3: Empirically confirm the linkIdentity fallback, then PR

**Step 1:** Build a flag-on dev client and run the upgrade flow end to end:
1. Launch fresh → anonymous Supabase user created; note its `auth.uid()`.
2. Sign in with Apple (new identity) → confirm the **same** uid now has an email identity (data preserved). Verify:
   ```bash
   psql "$SUPABASE_DB_URL" -c "select id, email, is_anonymous from auth.users order by created_at desc limit 3;"
   ```
3. Sign in with the **same** Apple identity from a second fresh anonymous user → confirm the SDK returns the "already linked" path and the user lands on the existing account. **Capture the exact error code/message** and pin the fallback branch in `src/supabase/auth.ts` to it (remove the guessed branch).

**Step 2:** `npm run typecheck && npm run test:coverage`, then PR.

```bash
git add src/supabase/auth.ts
git commit -m "fix(supabase): pin linkIdentity fallback to the real already-linked error"
git push -u origin feat/supabase-auth
gh pr create --fill --title "feat(supabase): anonymous auth + Apple/Google linkIdentity behind flag"
```

**Phase 6 done when:** flag on → anonymous sign-in + Apple/Google upgrade preserve the uid and its rows; flag off → Firebase unchanged; gate green.

---

# Phase 7 — Cross-modal wiring (repo: `feeling-mindful-backend` / shared backend)

**PR title:** `feat(cross-modal): real meditationMinutes from meditation_sessions`

**Goal:** Replace the hardcoded `meditationMinutes: 0` (`/home/prokizzle/repos/feeling-mindful-backend/functions/src/cross-modal-summary.ts:116`) with a real `SUM(duration_seconds)/60` over `meditation_sessions` joined on the shared `auth.users.id`. This is only unblocked once Phases 1 & 5 are live (the table exists and is being written).

> **CROSS-TEAM:** This file lives in the goodparts/shared backend, not BecomingOne. Coordinate with that repo's owner. The exact host (the existing Firebase function vs. a pg_cron job in Supabase, spec §3) depends on where the weekly digest now runs after the goodparts Supabase migration. The query is the deliverable; the host is the backend team's call.

---

### Task 7.1: Add the minutes query

**Files:**
- Modify: `/home/prokizzle/repos/feeling-mindful-backend/functions/src/cross-modal-summary.ts` (around line 116)

**Step 1:** Replace the `meditationMinutes: 0` / `// TODO` with a real read. If the digest runs against Supabase, query with the service-role client:
```ts
const { data, error } = await supabaseAdmin
  .from('meditation_sessions')
  .select('duration_seconds')
  .eq('user_id', userId)
  .gte('created_at', weekStartIso);
if (error) throw error;
const meditationMinutes = Math.round(
  (data ?? []).reduce((sum, r) => sum + (r.duration_seconds ?? 0), 0) / 60,
);
```
Or, if it runs in Postgres (pg_cron), the SQL from spec §4:
```sql
select coalesce(sum(duration_seconds), 0) / 60 as meditation_minutes
from public.meditation_sessions
where user_id = $1 and created_at >= $week_start;
```

**Step 2:** Add/extend a unit test for the aggregation (sum→minutes rounding, empty→0) following that repo's test conventions. Run its test suite green.

**Step 3: Commit + PR** in that repo per its workflow.

**Phase 7 done when:** the weekly digest reports real meditation minutes for a user who has `meditation_sessions` rows, joined on the shared uid.

---

# Phase 8 — Cutover (repo: `becomingone`)

**PR title:** `chore(cutover): enable Supabase in production`

**Goal:** Flip the flag in production, then (later, separate PR) delete the Firebase paths.

---

### Task 8.1: Flip the production flag

**Files:**
- Modify: `/home/prokizzle/repos/becomingone/eas.json` (production `env`)

**Step 1:** Add the Supabase env to the `production` build profile with `EXPO_PUBLIC_USE_SUPABASE` set to `"true"`:
```json
      "env": {
        "SENTRY_DISABLE_AUTO_UPLOAD": "true",
        "EXPO_PUBLIC_SUPABASE_URL": "https://leedktubqleobkmejral.supabase.co",
        "EXPO_PUBLIC_SUPABASE_KEY": "REPLACE_WITH_PUBLISHABLE_KEY",
        "EXPO_PUBLIC_USE_SUPABASE": "true"
      }
```

> **IRREVERSIBLE-ISH / OUTWARD-FACING:** This changes what shipped users hit. Verify Phases 1–6 are merged and the staging/preview build has been exercised against Supabase before flipping production. Roll out via a normal release; keep the Firebase paths in the binary as a fallback for one release cycle (flip back to `false` to revert without a code change).

**Step 2:** `npm run typecheck`, commit, PR.

```bash
git checkout -b chore/supabase-cutover
git add eas.json
git commit -m "chore(cutover): enable EXPO_PUBLIC_USE_SUPABASE in production"
gh pr create --fill --title "chore(cutover): enable Supabase in production"
```

---

### Task 8.2: (Follow-up, after a stable release) delete Firebase paths

**Goal (separate PR, do not bundle with the flip):** once Supabase is proven in production for a release, remove the dead Firebase branches and the `@react-native-firebase/*` deps. At that point, also resolve **DECISION 1** properly: drop the Timestamp-like shims and change `app/(tabs)/you.tsx` + `Course.publishedAt` to consume a plain `Date`/ISO, since the Firestore `Timestamp` type no longer needs to be the shared contract.

This is intentionally deferred and out of scope for the cutover PR — track it as a follow-up issue.

**Phase 8 done when:** production runs on Supabase; a revert path (flag → false) exists; Firebase-deletion tracked as a follow-up.

---

## Appendix — invariants to keep green throughout

- **Flag discipline:** every Supabase path is reachable only when `USE_SUPABASE === true`; Firebase remains the default until Phase 8. No phase changes behavior with the flag off.
- **Call-site shapes unchanged:** mappers emit the existing `Meditation` / `Chunk` / `Course` / `ReflectionRecord` shapes (incl. the `.toDate()` Timestamp-like shim) so screens and hooks are untouched.
- **Idempotency is load-bearing:** `meditation_sessions` dedupes on `(user_id, client_session_id)`; the id is generated once per session and persists on `nowPlaying`. Never generate it inside the finish callback.
- **RLS is the security boundary:** the publishable/anon key is safe in the client bundle; `user_id` is always defaulted server-side to `auth.uid()`, never client-set; column locks prevent clients from touching identity/audit columns.
- **Realtime seeds before subscribing:** every Realtime hook does a one-shot `select` to seed initial state, then applies deltas (Postgres delivers changes, not full snapshots).
- **Coverage gate:** pure mappers fully tested; network glue (`config.ts`, `content.ts`, `reflections.ts`, `auth.ts`) excluded from coverage, matching goodparts.
