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

  // BOI-46, as GOO-1117 for Shanks: providers are asked only where they hold something, and the
  // note names what keeps an account longer. BecomingOne sells no subscription and has no sign-in,
  // so of the sweep's exclusions only an open request or appeal and a retention hold can apply.
  it('names what keeps an account longer and asks providers only where they hold any (BOI-46)', () => {
    expect(ANONYMOUS_RETENTION_NOTE).toBe(
      'Your account is anonymous. We delete an anonymous account and everything saved to it after 12 months without use, the same way as deleting it yourself with Delete my data, including asking our service providers to delete their copies, where they hold any. We keep it longer only while a privacy request or appeal of yours is still open, or while we have set it aside on purpose. Opening the app keeps it.',
    );
  });

  it('is shown only when the app signs in anonymously to Supabase, which the sweep covers', () => {
    expect(anonymousRetentionNote(true)).toBe(ANONYMOUS_RETENTION_NOTE);
    // Firebase anonymous accounts (BecomingOne without EXPO_PUBLIC_USE_SUPABASE) are outside it.
    expect(anonymousRetentionNote(false)).toBeNull();
  });
});
