import { describeFirebaseUser, describeSupabaseUser, providerLabel } from './accountState';

describe('describeSupabaseUser (BOI-33)', () => {
  it('is loading with no user yet', () => {
    expect(describeSupabaseUser(null)).toEqual({ kind: 'loading' });
    expect(describeSupabaseUser(undefined)).toEqual({ kind: 'loading' });
  });

  it('is anonymous for an anonymous user', () => {
    expect(describeSupabaseUser({ is_anonymous: true, identities: [] })).toEqual({ kind: 'anonymous' });
  });

  it('names the linked provider from the identities, skipping any anonymous one', () => {
    expect(
      describeSupabaseUser({ is_anonymous: false, identities: [{ provider: 'anonymous' }, { provider: 'google' }] }),
    ).toEqual({ kind: 'linked', provider: 'google' });
  });

  it('falls back to app_metadata when identities are absent', () => {
    expect(describeSupabaseUser({ is_anonymous: false, app_metadata: { providers: ['apple'] } })).toEqual({
      kind: 'linked',
      provider: 'apple',
    });
    expect(describeSupabaseUser({ is_anonymous: false, app_metadata: { provider: 'google' } })).toEqual({
      kind: 'linked',
      provider: 'google',
    });
  });

  it('reports another provider as other', () => {
    expect(describeSupabaseUser({ is_anonymous: false, identities: [{ provider: 'email' }] })).toEqual({
      kind: 'linked',
      provider: 'other',
    });
    expect(describeSupabaseUser({ is_anonymous: false })).toEqual({ kind: 'linked', provider: 'other' });
  });
});

describe('describeFirebaseUser (BOI-33)', () => {
  it('is loading with no user, anonymous for an anonymous one', () => {
    expect(describeFirebaseUser(null)).toEqual({ kind: 'loading' });
    expect(describeFirebaseUser({ isAnonymous: true, providerData: [] })).toEqual({ kind: 'anonymous' });
  });

  it('names Apple and Google from providerData', () => {
    expect(describeFirebaseUser({ isAnonymous: false, providerData: [{ providerId: 'apple.com' }] })).toEqual({
      kind: 'linked',
      provider: 'apple',
    });
    expect(describeFirebaseUser({ isAnonymous: false, providerData: [{ providerId: 'google.com' }] })).toEqual({
      kind: 'linked',
      provider: 'google',
    });
    expect(describeFirebaseUser({ isAnonymous: false, providerData: [{ providerId: 'password' }] })).toEqual({
      kind: 'linked',
      provider: 'other',
    });
  });
});

describe('providerLabel', () => {
  it('names each provider for the account screen', () => {
    expect(providerLabel('apple')).toBe('Apple');
    expect(providerLabel('google')).toBe('Google');
    expect(providerLabel('other')).toBe('your account');
  });
});
