import { ANONYMOUS_RETENTION_NOTE, anonymousRetentionNote } from './anonymousRetention';

// BOI-32: anonymous accounts in the shared Feeling Mindful Supabase project are deleted after 12
// months without use (GOO-898's sweep), so an app with anonymous accounts there tells them (BOI-42:
// both meditation apps are anonymous-only).
describe('anonymous account retention notice', () => {
  it('states the 12-month rule, that it deletes like account deletion, and how to keep the account', () => {
    expect(ANONYMOUS_RETENTION_NOTE).toContain('12 months without use');
    expect(ANONYMOUS_RETENTION_NOTE).toContain('same way as deleting it yourself with Delete my data');
    expect(ANONYMOUS_RETENTION_NOTE).toContain('service providers');
    expect(ANONYMOUS_RETENTION_NOTE).toMatch(/Opening the app keeps it\.$/);
    expect(ANONYMOUS_RETENTION_NOTE).not.toMatch(/sign/i);
  });

  it('is shown only when the app signs in anonymously to Supabase, which the sweep covers', () => {
    expect(anonymousRetentionNote(true)).toBe(ANONYMOUS_RETENTION_NOTE);
    // Firebase anonymous accounts (BecomingOne without EXPO_PUBLIC_USE_SUPABASE) are outside it.
    expect(anonymousRetentionNote(false)).toBeNull();
  });
});
