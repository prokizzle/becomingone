/** SAT-143: the Shanks catalog shows and plays a chunk-built meditation at no less than 10:00. */
const row = (id: string, hasChunks: boolean, duration: number) => ({
  id, title: `Synthetic ${id}`, theme: null, has_chunks: hasChunks, duration, audio_url: hasChunks ? null : 'storage://w.mp3',
  cover_asset: null, mantra: null, author: null, ambient_url: null, ambient_label: null,
});
const baseRows = () => [row('short', true, 240), row('lone', true, 240), row('whole', false, 180)];
const mockRows = baseRows();
// meditation_id per chunk row: 'short' has three chunks, 'lone' one.
const mockChunkRows = ['short', 'short', 'short', 'lone'].map((meditation_id, i) => ({ meditation_id, id: `c${i}` }));
const mockChunkFilters: unknown[][] = [];
// PostgREST's max_rows: a response holds at most this many rows, whatever the query asked for.
const MOCK_MAX_ROWS = 1000;

jest.mock('./config', () => {
  const query = (rows: () => unknown[]) => {
    let filtered = rows();
    const q = {
      select: () => q,
      eq: (column: string, value: unknown) => {
        filtered = filtered.filter((r) => (r as Record<string, unknown>)[column] === value);
        return q;
      },
      in: (column: string, values: unknown[]) => {
        mockChunkFilters.push(values);
        filtered = filtered.filter((r) => values.includes((r as Record<string, unknown>)[column]));
        return q;
      },
      order: (column: string) => {
        const key = (r: unknown) => String((r as Record<string, unknown>)[column]);
        filtered = [...filtered].sort((a, b) => key(a).localeCompare(key(b)));
        return q;
      },
      range: (from: number, to: number) => {
        filtered = filtered.slice(from, to + 1);
        return q;
      },
      maybeSingle: async () => ({ data: filtered[0] ?? null, error: null }),
      // biome-ignore lint/suspicious/noThenProperty: the mock is awaited like supabase-js's query builder.
      then: (resolve: (v: unknown) => unknown) => resolve({ data: filtered.slice(0, MOCK_MAX_ROWS), error: null }),
    };
    return q;
  };
  return {
    COLUMNS: { meditations: 'id', chunks: 'id', courses: 'id' },
    TABLES: { meditations: 'shanks_meditations', chunks: 'shanks_chunks' },
    CHUNK_SESSION_FLOOR_MS: 600_000,
    ensureSupabaseAuth: async () => 'uid-a',
    supabase: {
      from: (table: string) => (table === 'shanks_chunks'
        ? query(() => mockChunkRows)
        : query(() => mockRows)),
    },
  };
});

import { getMeditation, listMeditations } from './content';

describe('content: the chunk-built floor (SAT-143)', () => {
  beforeEach(() => {
    mockChunkFilters.length = 0;
    mockRows.splice(0, mockRows.length, ...baseRows());
    mockChunkRows.splice(0, mockChunkRows.length,
      ...['short', 'short', 'short', 'lone'].map((meditation_id, i) => ({ meditation_id, id: `c${i}` })));
  });

  it('lists a multi-chunk meditation at 10 minutes, a lone chunk and whole audio as recorded', async () => {
    const list = await listMeditations();
    expect(list.map((m) => [m.id, m.duration])).toEqual([['short', 600], ['lone', 240], ['whole', 180]]);
  });

  it('counts chunks only for the chunk-built meditations, in one query', async () => {
    await listMeditations();
    expect(mockChunkFilters).toEqual([['short', 'lone']]);
  });

  it('counts every chunk past the server row cap, so the list floors as the detail screen does', async () => {
    // A long course: 2,500 chunk rows ahead of the others, more than two full responses.
    mockRows.unshift(row('big', true, 240));
    mockChunkRows.unshift(...Array.from({ length: 2500 }, (_, i) => ({ meditation_id: 'big', id: `b${String(i).padStart(4, '0')}` })));
    const list = await listMeditations();
    expect(list.map((m) => [m.id, m.duration])).toEqual([['big', 600], ['short', 600], ['lone', 240], ['whole', 180]]);
    expect(mockChunkFilters).toHaveLength(3); // 2,504 rows: two full pages and a short one
  });

  it('returns the floored meditation the player composes from', async () => {
    expect((await getMeditation('short'))?.duration).toBe(600);
    expect((await getMeditation('lone'))?.duration).toBe(240);
    expect((await getMeditation('whole'))?.duration).toBe(180);
  });

  it('returns null for a meditation that is not there', async () => {
    expect(await getMeditation('absent')).toBeNull();
  });
});
