import { catalogColumns, catalogTables, isMissingStatusColumnError, practiceStoreFor, selectWithStatusFallback } from './catalog';

test('catalog selection preserves legacy names and isolates every Shanks service', () => {
  expect(catalogTables(undefined)).toEqual(catalogTables('becomingone'));
  expect(catalogTables('shanks')).toEqual({
    meditations: 'shanks_meditations', chunks: 'shanks_chunks', courses: 'shanks_courses',
    reflections: 'shanks_reflections', sessions: 'shanks_meditation_sessions',
  });
  expect(() => catalogTables('typo')).toThrow('Unknown meditation catalog');
});

test('only Shanks keeps practice data on the device; BecomingOne stays on Supabase (SAT-135)', () => {
  expect(practiceStoreFor('shanks')).toBe('device');
  expect(practiceStoreFor('becomingone')).toBe('supabase');
  expect(practiceStoreFor(undefined)).toBe('supabase');
});

test('only the Shanks catalog reads the draft status its rows carry (SAT-126)', () => {
  // The BecomingOne tables have no status column: selecting it there would fail every read.
  for (const cols of Object.values(catalogColumns(undefined))) expect(cols).not.toMatch(/\bstatus\b/);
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
