import { anonymousSignInPrompt } from './signInPrompt';

describe('anonymousSignInPrompt (BOI-33)', () => {
  it('promises the history moves on Supabase, where a sign-in to an existing account merges it', () => {
    const prompt = anonymousSignInPrompt(true);
    expect(prompt).toContain('without signing in');
    expect(prompt).toContain('keep your reflections and progress');
    expect(prompt).not.toContain('stays behind');
  });

  it('says on Firebase that an existing account does not receive this device’s history', () => {
    const prompt = anonymousSignInPrompt(false);
    expect(prompt).toContain('without signing in');
    expect(prompt).not.toContain('keep your reflections and progress with you');
    expect(prompt).toContain('already have');
    expect(prompt).toContain('won’t come with you');
    // Firebase signs in over the anonymous user: its history is not kept on, or recoverable from, the device.
    expect(prompt).not.toContain('stays behind');
    expect(prompt).not.toContain('on this device');
  });
});
