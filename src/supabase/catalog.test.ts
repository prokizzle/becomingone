import { catalogTables } from './catalog';

test('catalog selection preserves legacy names and isolates every Shanks service', () => {
  expect(catalogTables(undefined)).toEqual(catalogTables('becomingone'));
  expect(catalogTables('shanks')).toEqual({
    meditations: 'shanks_meditations', chunks: 'shanks_chunks', courses: 'shanks_courses',
    reflections: 'shanks_reflections', sessions: 'shanks_meditation_sessions',
  });
  expect(() => catalogTables('typo')).toThrow('Unknown meditation catalog');
});
