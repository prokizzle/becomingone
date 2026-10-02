import { ANONYMOUS_RETENTION_NOTE, anonymousRetentionNote } from './anonymousRetention';

// BOI-32: anonymous accounts in the shared Feeling Mindful Supabase project are deleted after 12
// months without use (GOO-898's sweep), so an app that signs users in anonymously there tells them.
describe('anonymous account retention notice', () => {
  it('states the 12-month rule, that it deletes like account deletion, and how to keep the account', () => {
    expect(ANONYMOUS_RETENTION_NOTE).toContain('12 months without use');
    expect(ANONYMOUS_RETENTION_NOTE).toContain('same way as deleting your account');
    expect(ANONYMOUS_RETENTION_NOTE).toContain('service providers');
    expect(ANONYMOUS_RETENTION_NOTE).toMatch(/Opening the app, or signing in, keeps it/);
  });

  it('is shown only when the app signs in anonymously to Supabase, which the sweep covers', () => {
    expect(anonymousRetentionNote(true)).toBe(ANONYMOUS_RETENTION_NOTE);
    // Firebase anonymous accounts (BecomingOne without EXPO_PUBLIC_USE_SUPABASE) are outside it.
    expect(anonymousRetentionNote(false)).toBeNull();
  });
});
