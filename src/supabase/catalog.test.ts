import {
  catalogColumns, catalogSourceFor, catalogTables, isMissingStatusColumnError, isMissingTableError, practiceStoreFor,
  selectWithStatusFallback, staticCatalogUrlFor,
} from './catalog';

test('catalog selection preserves legacy names and isolates every Shanks service', () => {
  expect(catalogTables(undefined)).toEqual(catalogTables('becomingone'));
  expect(catalogTables('shanks')).toEqual({
    meditations: 'shanks_meditations', chunks: 'shanks_chunks', courses: 'shanks_courses',
    reflections: 'shanks_reflections', sessions: 'shanks_meditation_sessions',
    talks: 'shanks_talks', courseSessions: 'shanks_course_sessions',
  });
  expect(() => catalogTables('typo')).toThrow('Unknown meditation catalog');
});

test('both apps keep practice data on the phone (SAT-135, BOI-42)', () => {
  expect(practiceStoreFor('shanks')).toBe('device');
  expect(practiceStoreFor('becomingone')).toBe('device');
  expect(practiceStoreFor(undefined)).toBe('device');
});

test('only the Shanks catalog reads the draft status its rows carry (SAT-126)', () => {
  // The BecomingOne tables have no status column: selecting it there would fail every read.
  for (const cols of Object.values(catalogColumns(undefined))) expect(cols ?? '').not.toMatch(/\bstatus\b/);
  const shanks = catalogColumns('shanks');
  expect(shanks.meditations.split(',')).toContain('status');
  expect(shanks.courses.split(',')).toContain('status');
  expect(shanks.chunks).toBe(catalogColumns('becomingone').chunks);
  expect(shanks.meditations).toBe(`${catalogColumns('becomingone').meditations},status`);
});

describe('a client ahead of the draft-stage migration still reads the catalog (SAT-126)', () => {
  const missingStatus = { code: '42703', message: 'column shanks_meditations.status does not exist' };

  it('retries once without status when the server has no such column yet', async () => {
    const asked: string[] = [];
    const result = await selectWithStatusFallback('id,title,status', async (columns) => {
      asked.push(columns);
      return columns.includes('status') ? { data: null, error: missingStatus } : { data: [{ id: 'm1' }], error: null };
    });
    expect(asked).toEqual(['id,title,status', 'id,title']);
    expect(result).toEqual({ data: [{ id: 'm1' }], error: null });
  });

  it('passes any other failure through, and never retries a read that asked for no status', async () => {
    const other = { code: '42501', message: 'permission denied for table shanks_meditations' };
    const asked: string[] = [];
    const run = async (columns: string) => {
      asked.push(columns);
      return { data: null, error: columns.includes('status') ? other : missingStatus };
    };
    expect(await selectWithStatusFallback('id,status', run)).toEqual({ data: null, error: other });
    expect(await selectWithStatusFallback('id,title', run)).toEqual({ data: null, error: missingStatus });
    expect(asked).toEqual(['id,status', 'id,title']);
  });

  it('recognises only a missing status column', () => {
    expect(isMissingStatusColumnError(missingStatus)).toBe(true);
    expect(isMissingStatusColumnError({ code: '42703', message: 'column shanks_meditations.mantra does not exist' })).toBe(false);
    expect(isMissingStatusColumnError({ code: '42501', message: 'status' })).toBe(false);
    expect(isMissingStatusColumnError(null)).toBe(false);
  });
});

test('only Shanks has course sessions and talks (SAT-130); BecomingOne never asks for them', () => {
  expect(catalogTables('becomingone').talks).toBeNull();
  expect(catalogTables(undefined).courseSessions).toBeNull();
  expect(catalogColumns('becomingone').talks).toBeNull();
  expect(catalogColumns('becomingone').courseSessions).toBeNull();
  const shanks = catalogColumns('shanks');
  expect(shanks.talks).toBe('id,title,author,duration,audio_url,cover_asset,status');
  expect(shanks.courseSessions).toBe(
    'id,course_id,order_index,title,description,talk_id,meditation_id,notice,cover_asset,status',
  );
});

test('a client ahead of the course-sessions migration reads the missing table as empty (SAT-130)', () => {
  expect(isMissingTableError({ code: 'PGRST205', message: "Could not find the table 'public.shanks_course_sessions' in the schema cache" })).toBe(true);
  expect(isMissingTableError({ code: '42P01', message: 'relation "public.shanks_talks" does not exist' })).toBe(true);
  expect(isMissingTableError({ code: '42501', message: 'permission denied for table shanks_talks' })).toBe(false);
  expect(isMissingTableError('PGRST205')).toBe(false);
  expect(isMissingTableError(null)).toBe(false);
});

describe('where each build reads its catalog (goodparts-dfkb)', () => {
  it('Shanks reads the static catalog, whatever the Supabase flag says', () => {
    expect(catalogSourceFor('shanks', false)).toBe('static');
    expect(catalogSourceFor('shanks', true)).toBe('static');
  });

  it('BecomingOne follows the Supabase flag, Firebase by default', () => {
    expect(catalogSourceFor('becomingone', false)).toBe('firebase');
    expect(catalogSourceFor(undefined, false)).toBe('firebase');
    expect(catalogSourceFor('becomingone', true)).toBe('supabase');
  });

  it('only the Shanks catalog has a static URL, overridable for a local check', () => {
    expect(staticCatalogUrlFor('shanks', undefined)).toBe('https://shanks-content.web.app/catalog.json');
    expect(staticCatalogUrlFor('shanks', 'http://127.0.0.1:5000/catalog.json')).toBe('http://127.0.0.1:5000/catalog.json');
    expect(staticCatalogUrlFor('shanks', '')).toBe('https://shanks-content.web.app/catalog.json');
    expect(staticCatalogUrlFor('becomingone', 'http://127.0.0.1:5000/catalog.json')).toBeNull();
    expect(staticCatalogUrlFor(undefined, undefined)).toBeNull();
  });
});
