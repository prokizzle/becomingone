# Pattern: Shape-Preserving Row Mapper

## Description

Supabase returns snake_case rows with `null` for missing values. Pure mapper functions
convert each row into the exact model type the Firebase path already returns (`Meditation`,
`Chunk`, `Course`, `ReflectionRecord`), including a small object that imitates the parts of a
Firestore `Timestamp` the app calls. Hooks, routes and helpers then work unchanged against
either backend.

## When to Use

- Adding a column or table read on the Supabase side of an entry point that already has a
  Firebase model.
- Any value the app reads through a Firestore-specific API (`toDate`, `toMillis`, `seconds`).

## Pattern

1. Declare the row type with the selected columns and their nullability (`MeditationRow`).
2. Map each field to the model: `snake_case` to `camelCase`, `null` to `undefined` or the
   model's default, and renamed columns back to the model name (`order_index` to `order`,
   `sort_order` to `order`).
3. Convert ISO timestamps with `timestampLike()`, which returns `undefined` for a missing or
   unparseable value so sorting treats it as "no timestamp".
4. Keep mappers network-free, and test them fully (`mappers.test.ts`); the network files that
   call them are excluded from coverage.
5. Select exactly the mapped columns in the query (`MED_COLS`, `CHUNK_COLS`, `COURSE_COLS`).

## Example

From `src/supabase/mappers.ts`:

```ts
/** Firestore-Timestamp-compatible shim. The codebase reads these values three
 *  ways: course sorting via `publishedMillis` uses `.toMillis()` / `.seconds`
 *  (src/firebase/nextLesson/publishedMillis.ts), and the journal feed uses
 *  `.toDate()` (app/(tabs)/you.tsx). Provide all three so every consumer works. */
export interface TimestampLike {
  toMillis(): number;
  seconds: number;
  toDate(): Date;
}
export function timestampLike(iso: string | null): TimestampLike | undefined {
  if (!iso) return undefined;
  const ms = Date.parse(iso);
  // Guard against an unparseable timestamp: a NaN would poison publishedMillis
  // and reflection sorting. Treat invalid as "no timestamp" (sorts to the end).
  if (Number.isNaN(ms)) return undefined;
  const date = new Date(ms);
  return { toMillis: () => ms, seconds: Math.floor(ms / 1000), toDate: () => new Date(date) };
}
```

From `src/supabase/mappers.ts`:

```ts
export function rowToChunk(r: ChunkRow): Chunk {
  return {
    id: r.id,
    meditationId: r.meditation_id,
    order: r.order_index,
    // The DB CHECK (function in ('intro','body','rescue','closing')) constrains
    // this at the source, so the cast to the union is safe.
    function: r.function as ChunkFunction,
    text: r.text ?? '',
    audioUrl: r.audio_url,
    duration: r.duration,
  };
}
```

## Files Using This Pattern

- `src/supabase/mappers.ts` — `rowToMeditation`, `rowToChunk`, `rowToCourse`,
  `timestampLike`.
- `src/supabase/reflections.ts` — `rowToReflectionRecord`, which reuses `timestampLike`.
- `src/supabase/content.ts` — the reads that select the mapped columns and call the mappers.
- `src/supabase/mappers.test.ts` — full tests for the mappers.
- `src/firebase/nextLesson/publishedMillis.ts` and `app/(tabs)/you.tsx` — consumers of the
  timestamp shape that work with both backends.

## Related

- [Decision: Firebase by Default, Supabase Behind a Flag](../../decisions/002-firebase-default-supabase-flag.md)
- [Feature: Reflection History](../../intent/feature-reflection-history.md)
- [Pattern: Flag-Branched Backend Entry Point](flag-branched-entry-point.md)
- [Pattern: Subscribe-Then-Seed Realtime Feed](subscribe-then-seed-realtime.md)

## Status

- **Created**: 2026-09-23 (Phase: Intent)
- **Status**: Active
- **Note**: Documented from existing implementation
