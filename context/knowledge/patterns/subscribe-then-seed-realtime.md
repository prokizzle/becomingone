# Pattern: Subscribe-Then-Seed Realtime Feed

## Description

A Supabase Realtime subscription delivers only changes, while the Firestore listener it
replaces delivered the full set on subscribe. The feed therefore joins the Realtime channel
first, waits until the server confirms the join, and only then runs a one-shot `select` to
seed the current rows. Both the change handler and the seed go through the same idempotent
merge, so a row that arrives both ways appears once.

## When to Use

- Replacing a Firestore `onSnapshot` with a Supabase feed.
- Any live list where losing a row inserted between the seed query and the subscription
  would be visible (a reflection that marks a lesson complete).

## Pattern

1. Build the channel with its `postgres_changes` handler before any query. Name it after the
   table (`` `${TABLES.reflections}:played` ``) so catalogs never share a channel.
2. `await subscribeAndWait(channel)`, which resolves on `SUBSCRIBED` and rejects on
   `CHANNEL_ERROR`, `TIMED_OUT` or `CLOSED`.
3. Run the seed `select`; row-level security limits it and the channel to the user's rows.
4. Merge seed rows and change rows with the same function: a set union for ids, or
   `mergeRecentReflections` (dedupe by id, sort newest first, cap at the limit) for records.
5. Remove the channel on any failure after it was created, and return an unsubscribe
   function that removes it.
6. The calling hook tears down a subscription that finished after its effect was cleaned up
   ([Pattern: Async Result Hook](async-result-hook.md)).

## Example

From `src/supabase/channelReady.ts`:

```ts
/**
 * Starts the channel's subscription and resolves only once the server confirms SUBSCRIBED.
 *
 * `channel.subscribe()` merely begins the asynchronous join. A seed query issued straight after it
 * can run while the join is still in flight, and a row inserted in that window reaches neither the
 * query nor the channel. Awaiting this before seeding closes that gap.
 */
export function subscribeAndWait(channel: SubscribableChannel): Promise<void> {
  return new Promise((resolve, reject) => {
    let settled = false;
    channel.subscribe((status, err) => {
      if (settled) return;
      if (status === 'SUBSCRIBED') {
        settled = true;
        resolve();
      } else if (FAILURE_STATUSES.has(status)) {
        settled = true;
        reject(err ?? new Error(`Realtime channel ${status}`));
      }
    });
  });
}
```

From `src/supabase/reflections.ts`:

```ts
export async function subscribePlayedLessons(
  onChange: (lessonIds: ReadonlySet<string>) => void,
): Promise<() => void> {
  await ensureSupabaseAuth();
  const played = new Set<string>();
  // Subscribe FIRST so no INSERT is lost in the seed window.
  const channel = supabase
    .channel(`${TABLES.reflections}:played`)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: TABLES.reflections }, (payload) => {
      const lessonId = (payload.new as { lesson_id?: string }).lesson_id;
      if (lessonId) { played.add(lessonId); onChange(new Set(played)); }
    });
  // Wait for the join to complete; subscribe() alone returns before it does.
  try { await subscribeAndWait(channel); } catch (e) { void supabase.removeChannel(channel); throw e; }
  const { data, error } = await supabase.from(TABLES.reflections).select('lesson_id');
  if (error) { void supabase.removeChannel(channel); throw error; }
  for (const row of data as { lesson_id: string }[]) played.add(row.lesson_id);
  onChange(new Set(played));
  return () => { void supabase.removeChannel(channel); };
}
```

## Files Using This Pattern

- `src/supabase/channelReady.ts` and `channelReady.test.ts` — `subscribeAndWait`.
- `src/supabase/reflections.ts` — `subscribePlayedLessons` and `subscribeRecentReflections`,
  with `mergeRecentReflections`.
- `src/supabase/reflections.merge.test.ts` — tests the merge.
- `src/firebase/usePlayedLessonIds.ts`, `src/firebase/useRecentReflections.ts` — the hooks
  that call the feeds in Supabase mode.

## Related

- [Decision: Firebase by Default, Supabase Behind a Flag](../../decisions/002-firebase-default-supabase-flag.md)
- [Decision: Reflections as the Completion Signal](../../decisions/009-reflection-as-completion.md)
- [Feature: Reflection History](../../intent/feature-reflection-history.md)
- [Pattern: Shape-Preserving Row Mapper](shape-preserving-row-mapper.md)
- [Pattern: Async Result Hook](async-result-hook.md)

## Status

- **Created**: 2026-09-23 (Phase: Intent)
- **Status**: Active
- **Note**: Documented from existing implementation
