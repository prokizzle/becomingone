import { BECOMINGONE_BIND_ENABLED, bindAppFor, catalogOf } from './catalogBind';

describe('bindAppFor (BOI-24, BOI-33)', () => {
  it('binds the Shanks catalog to app=shanks, whatever the BecomingOne switch says', () => {
    expect(bindAppFor('shanks', { useSupabase: true, becomingOneEnabled: true })).toBe('shanks');
    expect(bindAppFor('shanks', { useSupabase: true, becomingOneEnabled: false })).toBe('shanks');
  });

  it('binds the BecomingOne catalog to app=becomingone while the switch is on', () => {
    expect(bindAppFor('becomingone', { useSupabase: true, becomingOneEnabled: true })).toBe('becomingone');
  });

  it('binds nothing in the BecomingOne catalog with the switch off (a backend rollback)', () => {
    expect(bindAppFor('becomingone', { useSupabase: true, becomingOneEnabled: false })).toBeNull();
  });

  it('binds nothing on the Firebase path', () => {
    expect(bindAppFor('becomingone', { useSupabase: false, becomingOneEnabled: true })).toBeNull();
    expect(bindAppFor('shanks', { useSupabase: false, becomingOneEnabled: true })).toBeNull();
  });

  it('ships with the BecomingOne bind on', () => {
    expect(BECOMINGONE_BIND_ENABLED).toBe(true);
  });
});

describe('catalogOf', () => {
  it('names the catalog from the Shanks flag', () => {
    expect(catalogOf(true)).toBe('shanks');
    expect(catalogOf(false)).toBe('becomingone');
  });
});
