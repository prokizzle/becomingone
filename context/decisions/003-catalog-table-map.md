# Decision: Catalog Selection by Explicit Table Map

## Context

Shanks Awareness Training needed its own meditation catalog and private practice history
while reusing BecomingOne's client services. BecomingOne's Supabase code path, reachable
when the flag is on, queries the unprefixed Supabase tables (`meditations`, `chunks`,
`courses`, `reflections`, `meditation_sessions`). Backend decision 014 treats those clients
as shipped ("Shipped BecomingOne clients query unfiltered table names"), so the catalog
could not be told apart by a new column without exposing Shanks rows to them. The backend answered this with separate `shanks_`
tables; the client needed a way to pick a table set.

## Decision

Every Supabase query in `src/supabase/` names its table through `TABLES`, which comes from
one pure function keyed by the Expo manifest value `extra.meditationCatalog`:

From `src/supabase/catalog.ts`:

```ts
/** Explicit table mapping also keeps older BecomingOne clients on their original catalog. */
export function catalogTables(catalog: unknown) {
  if (catalog !== undefined && catalog !== 'becomingone' && catalog !== 'shanks') {
    throw new Error('Unknown meditation catalog');
  }
  const prefix = catalog === 'shanks' ? 'shanks_' : '';
  return {
    meditations: `${prefix}meditations`,
    chunks: `${prefix}chunks`,
    courses: `${prefix}courses`,
    reflections: `${prefix}reflections`,
    sessions: `${prefix}meditation_sessions`,
  };
}
```

- BecomingOne's `app.json` sets no `meditationCatalog`, so it uses the unprefixed tables.
- Shanks sets `"meditationCatalog": "shanks"` in its `app.json`, which selects the
  `shanks_` tables and also forces `USE_SUPABASE` on (`src/supabase/config.ts`).
- An unknown value throws at module load rather than silently reading the wrong catalog.
- Realtime channel names are derived from the table name
  (`` `${TABLES.reflections}:played` ``), so the two apps never share a channel.
- `jest.setup.ts` mocks `expo-constants` with an empty `expoConfig`, so tests run as the
  default BecomingOne catalog.

## Rationale

Recorded in the backend decision and in the code comment above: an explicit map "also
keeps older BecomingOne clients on their original catalog". A catalog column would have
needed old clients changed or header-sensitive RLS, which Realtime does not reliably
support (backend mesh decision 014). `jest.setup.ts` notes that "catalog identity comes
from the native Expo manifest in an installed app", so the choice follows the installed
app rather than a build-time environment variable.

## Alternatives Considered

The backend mesh records the alternatives: a catalog column on shared tables, and separate
Supabase projects that would duplicate services. See
[Decision: Separate meditation catalogs with shared client services](../../../../backend/context/decisions/014-separate-meditation-catalogs.md).

## Outcomes

Outcomes to be documented as project evolves.

## Related

- [Project Intent](../intent/project-intent.md)
- [Feature: Meditation Library](../intent/feature-meditation-library.md)
- [Decision: Firebase by Default, Supabase Behind a Flag](002-firebase-default-supabase-flag.md)
- [Decision: BecomingOne Source as the Shared Engine for Shanks](018-shared-engine-for-shanks.md)
- [Decision: Separate meditation catalogs with shared client services](../../../../backend/context/decisions/014-separate-meditation-catalogs.md)
  — backend mesh: the `shanks_` tables and why they are separate.
- [Decision: Shanks Catalog Selection](../../../shanks-awareness/context/decisions/003-shanks-catalog-selection.md)
  — the app that sets meditationCatalog to "shanks" (Shanks mesh).
- [Pattern: Catalog Table Map](../../../shanks-awareness/context/knowledge/patterns/catalog-table-map.md)
  — the same map in the Shanks app and publisher (Shanks mesh).

## Status

- **Created**: 2026-09-23 (Phase: Intent)
- **Status**: Accepted
- **Note**: Documented from existing implementation
