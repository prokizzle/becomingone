import { isIdentityAlreadyLinkedElsewhere } from './identityConflict';

describe('isIdentityAlreadyLinkedElsewhere', () => {
  it('is true for the auth API identity_already_exists code', () => {
    expect(isIdentityAlreadyLinkedElsewhere({ code: 'identity_already_exists', status: 422 })).toBe(true);
  });

  it.each([
    { code: 'invalid_credentials', status: 400 },
    { code: 'manual_linking_disabled', status: 404 },
    { code: undefined, status: 500 },
  ])('is false for other errors ($code)', (error) => {
    expect(isIdentityAlreadyLinkedElsewhere(error)).toBe(false);
  });

  it.each([null, undefined, 'identity_already_exists', new Error('identity_already_exists')])(
    'is false for values without a code field (%p)',
    (error) => {
      expect(isIdentityAlreadyLinkedElsewhere(error)).toBe(false);
    },
  );
});
